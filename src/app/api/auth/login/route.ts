import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { checkTurnstile } from "@/lib/turnstile";
import { issueLoginOtp } from "@/lib/login-otp";
import { normalizeToE164 } from "@/lib/phone/e164";

const loginSchema = z
  .object({
    method: z.enum(["email_code", "whatsapp"]).default("email_code"),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    phoneE164: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.method === "whatsapp") {
      if (!normalizeToE164(data.phoneE164)) {
        ctx.addIssue({
          code: "custom",
          path: ["phoneE164"],
          message: "Ingresa un celular válido",
        });
      }
      return;
    }
    if (!data.email) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "El correo es requerido",
      });
    }
  });

/** Their first login code already proves they own the inbox. */
const UNVERIFIED_EMAIL_ALLOWED_ROLES = new Set(["FACE_REGISTRAR"]);

const userSelect = {
  id: true,
  name: true,
  email: true,
  phoneE164: true,
  status: true,
  emailVerifiedAt: true,
  role: true,
} as const;

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  const rl = rateLimit(`login:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos. Intenta de nuevo en 1 minuto." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      }
    );
  }

  const refusal = await checkTurnstile(request, "login_code");
  if (refusal) {
    return NextResponse.json(
      { error: refusal.error, code: refusal.code },
      { status: refusal.status }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo de solicitud inválido" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { email, method } = parsed.data;
  const phoneE164 = normalizeToE164(parsed.data.phoneE164);

  try {
    const user =
      method === "whatsapp"
        ? await prisma.user.findUnique({
            where: { phoneE164: phoneE164 ?? "__none__" },
            select: userSelect,
          })
        : await prisma.user.findUnique({
            where: { email: email ?? "" },
            select: userSelect,
          });

    if (method === "whatsapp") {
      if (!user) {
        return NextResponse.json(
          { error: "El celular no está registrado", code: "PHONE_NOT_FOUND" },
          { status: 404 }
        );
      }
      if (user.status === "INACTIVE") {
        return NextResponse.json(
          { error: "Esta cuenta está inactiva", code: "ACCOUNT_INACTIVE" },
          { status: 403 }
        );
      }

      const payload = await issueLoginOtp({ user, channel: "whatsapp" });
      if (!payload.ok) {
        return NextResponse.json({ error: payload.error }, { status: payload.status });
      }
      return NextResponse.json(payload);
    }

    if (!user) {
      return NextResponse.json(
        { error: "El correo no está registrado", code: "EMAIL_NOT_FOUND" },
        { status: 404 }
      );
    }
    if (user.status === "INACTIVE") {
      return NextResponse.json(
        { error: "Esta cuenta está inactiva", code: "ACCOUNT_INACTIVE" },
        { status: 403 }
      );
    }

    if (!user.emailVerifiedAt && !UNVERIFIED_EMAIL_ALLOWED_ROLES.has(user.role)) {
      return NextResponse.json(
        {
          error: "Debes verificar tu correo antes de iniciar sesión",
          code: "EMAIL_NOT_VERIFIED",
          email: user.email,
        },
        { status: 403 }
      );
    }

    const payload = await issueLoginOtp({ user, channel: "email" });
    if (!payload.ok) {
      return NextResponse.json({ error: payload.error }, { status: payload.status });
    }
    return NextResponse.json(payload);
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
