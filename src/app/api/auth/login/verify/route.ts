import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isRateLimited, rateLimit } from "@/lib/rate-limit";
import { verifyVerificationCode } from "@/lib/verification-code";
import { createAuthenticatedLoginResponse } from "@/lib/login-session";
import { normalizeToE164 } from "@/lib/phone/e164";

/** Per account, whatever the address: the code is the only key to the account. */
const CODE_FAILURES = { limit: 10, windowMs: 15 * 60_000 };

const verifyLoginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    phoneE164: z.string().optional(),
    code: z.coerce
      .string()
      .trim()
      .regex(/^\d{6}$/, "El código debe tener 6 dígitos"),
  })
  .refine((data) => Boolean(data.email) || Boolean(normalizeToE164(data.phoneE164)), {
    message: "Correo o celular requerido",
  });

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  const rl = rateLimit(`login-verify:${ip}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos. Intenta de nuevo más tarde." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo de solicitud inválido" }, { status: 400 });
  }

  const parsed = verifyLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const phoneE164 = normalizeToE164(parsed.data.phoneE164);
  const { email, code } = parsed.data;

  try {
    const user = phoneE164
      ? await prisma.user.findUnique({
          where: { phoneE164 },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            companyId: true,
            avatar: true,
            status: true,
            bypassGeofence: true,
            canManageIntegrations: true,
            createdAt: true,
            emailVerifiedAt: true,
            loginOtpHash: true,
            loginOtpExpiresAt: true,
          },
        })
      : await prisma.user.findUnique({
          where: { email: email ?? "" },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            companyId: true,
            avatar: true,
            status: true,
            bypassGeofence: true,
            canManageIntegrations: true,
            createdAt: true,
            emailVerifiedAt: true,
            loginOtpHash: true,
            loginOtpExpiresAt: true,
          },
        });

    if (!user) {
      return NextResponse.json(
        {
          error: phoneE164
            ? "El celular no está registrado"
            : "El correo no está registrado",
        },
        { status: 404 }
      );
    }

    if (user.status === "INACTIVE") {
      return NextResponse.json(
        { error: "Esta cuenta está inactiva", code: "ACCOUNT_INACTIVE" },
        { status: 403 }
      );
    }

    if (
      !user.loginOtpHash ||
      !user.loginOtpExpiresAt ||
      user.loginOtpExpiresAt.getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: "El código venció. Solicita uno nuevo." },
        { status: 400 }
      );
    }

    const failuresKey = `login-verify-user:${user.id}`;
    if (isRateLimited(failuresKey, CODE_FAILURES)) {
      return NextResponse.json(
        { error: "Demasiados códigos incorrectos. Intenta de nuevo en 15 minutos." },
        { status: 429 }
      );
    }
    const valid = await verifyVerificationCode(code, user.loginOtpHash);
    if (!valid) {
      rateLimit(failuresKey, CODE_FAILURES);
      return NextResponse.json({ error: "Código incorrecto" }, { status: 400 });
    }

    // Un OTP de login por correo prueba posesión del inbox: marcar verificado si faltaba.
    // (Antes se bloqueaba con "Código inválido o vencido" aunque el código fuera correcto.)
    if (!phoneE164 && !user.emailVerifiedAt) {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
    }

    return createAuthenticatedLoginResponse(user);
  } catch (error) {
    console.error("Login verify error:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
