import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, type ServerSession } from "@/lib/server-auth";
import { createAuditLog } from "@/lib/audit";
import { hashEmployeePin, randomPin } from "@/lib/employee-pin";
import { isWeakPin, PIN_PATTERN } from "@/lib/pin-rules";
import { stringToBigint } from "@/lib/bigint";

type RouteParams = { params: { id: string } };

const CAN_MANAGE = new Set(["SAAS_SUPER_ADMIN", "COMPANY_ADMIN", "FACE_REGISTRAR"]);
/** Marking with the PIN alone weakens the face check, so only administrators decide it. */
const CAN_ALLOW_PIN_ONLY = new Set(["SAAS_SUPER_ADMIN", "COMPANY_ADMIN"]);

const pinOnlySchema = z.object({ pinOnly: z.boolean() });

/** Without `pin`, the server picks a free one. */
const setPinSchema = z.object({
  pin: z
    .string()
    .regex(PIN_PATTERN, "El PIN debe tener 4 números")
    .refine((pin) => !isWeakPin(pin), "Ese PIN es muy fácil de adivinar. Elija otro")
    .optional(),
});

async function authorize(
  params: RouteParams["params"]
): Promise<{ session: ServerSession; employee: { id: bigint; companyId: bigint } } | NextResponse> {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!CAN_MANAGE.has(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const employee = /^\d+$/.test(params.id)
    ? await prisma.employee.findUnique({
        where: { id: stringToBigint(params.id) },
        select: { id: true, companyId: true },
      })
    : null;
  if (
    !employee ||
    (session.role !== "SAAS_SUPER_ADMIN" && employee.companyId.toString() !== session.companyId)
  ) {
    return NextResponse.json({ error: "Empleado no encontrado" }, { status: 404 });
  }
  return { session, employee };
}

const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const access = await authorize(params);
  if (access instanceof NextResponse) return access;
  const { session, employee } = access;

  const parsed = setPinSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }

  const chosen = parsed.data.pin;
  for (let attempt = 0; attempt < 20; attempt++) {
    const pin = chosen ?? randomPin();
    const pinHash = hashEmployeePin(employee.companyId, pin);
    try {
      await prisma.employeePin.upsert({
        where: { employeeId: employee.id },
        create: { companyId: employee.companyId, employeeId: employee.id, pinHash },
        // Whoever learns a new PIN must not inherit marking with the PIN alone
        // unless an administrator set it.
        update: CAN_ALLOW_PIN_ONLY.has(session.role) ? { pinHash } : { pinHash, pinOnly: false },
      });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      if (!chosen) continue;
      return NextResponse.json(
        { error: "Ese PIN no está disponible. Elija otro" },
        { status: 409 }
      );
    }
    await createAuditLog({
      request,
      session,
      action: "UPDATE",
      entity: "EMPLOYEE",
      entityId: employee.id,
      companyId: employee.companyId,
      newValues: { pin: "assigned" },
    });
    // The only moment the PIN is readable: afterwards only its hash exists.
    return NextResponse.json({ pin }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ error: "No quedan PIN disponibles" }, { status: 409 });
}

/** Allows or forbids marking with the PIN when the camera does not recognize the face. */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const access = await authorize(params);
  if (access instanceof NextResponse) return access;
  const { session, employee } = access;
  if (!CAN_ALLOW_PIN_ONLY.has(session.role)) {
    return NextResponse.json(
      { error: "Solo un administrador puede permitir marcar solo con PIN" },
      { status: 403 }
    );
  }

  const parsed = pinOnlySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { pinOnly } = parsed.data;
  // The PIN alone still needs a registered face to compare with the camera.
  if (pinOnly && (await prisma.faceTemplate.count({ where: { employeeId: employee.id } })) === 0) {
    return NextResponse.json({ error: "Primero registre su rostro" }, { status: 409 });
  }
  const { count } = await prisma.employeePin.updateMany({
    where: { employeeId: employee.id },
    data: { pinOnly },
  });
  if (count === 0) {
    return NextResponse.json({ error: "Primero asigne un PIN" }, { status: 409 });
  }
  await createAuditLog({
    request,
    session,
    action: "UPDATE",
    entity: "EMPLOYEE",
    entityId: employee.id,
    companyId: employee.companyId,
    newValues: { pinOnly },
  });
  return NextResponse.json({ pinOnly });
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const access = await authorize(params);
  if (access instanceof NextResponse) return access;
  const { session, employee } = access;

  const { count } = await prisma.employeePin.deleteMany({ where: { employeeId: employee.id } });
  if (count > 0) {
    await createAuditLog({
      request,
      session,
      action: "UPDATE",
      entity: "EMPLOYEE",
      entityId: employee.id,
      companyId: employee.companyId,
      newValues: { pin: "removed" },
    });
  }
  return NextResponse.json({ success: true });
}
