import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  DEFAULT_TIMEZONE,
  parseDateParam,
  zonedDateRange,
} from "@/lib/timezone";
import { checkCapture } from "@/lib/attendance/capture-rules";
import { ACTIVE_MARKS, loadMarksAround, lockEmployeeMarks } from "@/lib/attendance/mark-queries";
import { recordedAtByBranch } from "@/lib/branch-day-filter";
import { prisma } from "@/lib/prisma";
import { requireSession, userBypassesGeofence } from "@/lib/server-auth";
import { createAuditLog } from "@/lib/audit";
import { distanceInMeters } from "@/lib/geo";
import { isMobileUserAgent } from "@/lib/device";
import { scheduleWebhookEvent } from "@/lib/webhooks/dispatch";
import { stringToBigint } from "@/lib/bigint";
import { FACE_EMBEDDING_DIMENSIONS } from "@/lib/ai/pgvector";
import { verifyEmployeePin } from "@/lib/employee-pin";
import { describeLunchMark } from "@/lib/attendance/lunch-mark";
import { PIN_PATTERN } from "@/lib/pin-rules";

const createAttendanceSchema = z.object({
  employeeId: z.coerce.bigint().positive(),
  branchId: z.coerce.bigint().positive(),
  type: z.enum(["CHECK_IN", "CHECK_OUT"]),
  confidenceScore: z.number().min(0).max(1).optional(),
  livenessScore: z.number().min(0).max(1).optional(),
  validationStatus: z
    .enum([
      "SUCCESS",
      "FAILED",
      "LOW_CONFIDENCE",
      "LIVENESS_FAILED",
      "SPOOFING_DETECTED",
      "FACE_NOT_FOUND",
      "MULTIPLE_FACES",
    ])
    .default("SUCCESS"),
  deviceInfo: z.string().max(200).optional(),
  /** Si es desktop, no se exige GPS (poco fiable fuera de móvil). */
  deviceClass: z.enum(["mobile", "desktop"]).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  isManual: z.boolean().default(false),
  /** Doubtful face confirmed with a PIN; both are checked again here. */
  pinConfirmation: z
    .object({
      pin: z.string().regex(PIN_PATTERN),
      descriptor: z.array(z.number()).length(FACE_EMBEDDING_DIMENSIONS),
      photo: z
        .string()
        .max(200_000)
        .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  }

  const parsed = createAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { employeeId, branchId, type, deviceClass: bodyDeviceClass, pinConfirmation, ...rest } =
    parsed.data;

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, companyId: true, branchId: true, status: true, fullName: true },
  });

  if (!employee) {
    return NextResponse.json({ error: "Empleado no encontrado" }, { status: 404 });
  }

  if (
    session.role !== "SAAS_SUPER_ADMIN" &&
    employee.companyId.toString() !== session.companyId
  ) {
    return NextResponse.json({ error: "Empleado no encontrado" }, { status: 404 });
  }

  if (employee.status === "INACTIVE") {
    return NextResponse.json(
      { error: "El empleado está inactivo y no puede marcar asistencia" },
      { status: 422 }
    );
  }

  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: {
      companyId: true,
      duplicateWindowMinutes: true,
      latitude: true,
      longitude: true,
      radiusMeters: true,
    },
  });

  if (!branch || branch.companyId !== employee.companyId) {
    return NextResponse.json({ error: "Sucursal no válida" }, { status: 422 });
  }

  let pinDistance: number | null = null;
  if (pinConfirmation) {
    const verification = await verifyEmployeePin({
      companyId: employee.companyId,
      userId: session.userId,
      pin: pinConfirmation.pin,
      descriptor: pinConfirmation.descriptor,
    });
    if (
      verification.status !== "ok" ||
      verification.employee.employeeId !== employeeId.toString()
    ) {
      return NextResponse.json({ error: "El PIN y el rostro no coinciden" }, { status: 422 });
    }
    pinDistance = verification.employee.distance;
  }

  const windowMinutes = branch.duplicateWindowMinutes;
  const branchHasGeofence = branch.latitude !== null && branch.longitude !== null;
  const skipGeofence = await userBypassesGeofence(session.userId);
  const deviceClass =
    bodyDeviceClass ??
    (isMobileUserAgent(request.headers.get("user-agent")) ? "mobile" : "desktop");
  const enforceGeofence = branchHasGeofence && !skipGeofence && deviceClass === "mobile";
  let distanceFromBranch: number | null = null;

  if (enforceGeofence) {
    if (rest.latitude === undefined || rest.longitude === undefined) {
      return NextResponse.json(
        { error: "No se recibió ubicación GPS para validar la sucursal" },
        { status: 422 }
      );
    }

    distanceFromBranch = Math.round(distanceInMeters(
      { latitude: rest.latitude, longitude: rest.longitude },
      { latitude: branch.latitude as number, longitude: branch.longitude as number }
    ));

    if (distanceFromBranch > branch.radiusMeters) {
      return NextResponse.json(
        { error: `La ubicación está fuera del radio permitido (${distanceFromBranch} m de ${branch.radiusMeters} m)` },
        { status: 422 }
      );
    }
  } else if (
    branchHasGeofence &&
    !skipGeofence &&
    rest.latitude !== undefined &&
    rest.longitude !== undefined
  ) {
    // Si llega GPS en desktop, se guarda distancia informativa pero no se bloquea.
    distanceFromBranch = Math.round(distanceInMeters(
      { latitude: rest.latitude, longitude: rest.longitude },
      { latitude: branch.latitude as number, longitude: branch.longitude as number }
    ));
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockEmployeeMarks(tx, employeeId);
      // Taken after the lock: a request that waited must not look older.
      const now = new Date();
      const marks = await loadMarksAround(
        tx,
        { companyId: employee.companyId, employeeId },
        now
      );
      const rejection = checkCapture({
        marks,
        candidate: { type, recordedAt: now },
        windowMinutes,
        now,
      });
      if (rejection?.code === "DUPLICATE") {
        throw new DuplicateRecordError(
          type === "CHECK_IN"
            ? `Ya existe una entrada reciente de ${employee.fullName}. Debe esperar ${windowMinutes} minutos para marcar otra entrada.`
            : `Ya existe una salida reciente de ${employee.fullName}. Debe esperar ${windowMinutes} minutos para marcar otra salida.`
        );
      }
      if (rejection) {
        throw new DuplicateRecordError(
          rejection.code === "CONFLICT"
            ? rejection.reason
            : `El empleado ${employee.fullName} no tiene una entrada abierta en las últimas 16 horas. Primero debe registrar una entrada.`
        );
      }

      const record = await tx.attendanceRecord.create({
        data: {
          companyId: employee.companyId,
          branchId,
          employeeId,
          type,
          ...rest,
          // The database default is the start of the transaction, before the wait.
          recordedAt: now,
          ...(pinConfirmation && pinDistance !== null
            ? {
                confidenceScore: Math.min(1, Math.max(0, 1 - pinDistance)),
                pinEvidence: { create: { photo: pinConfirmation.photo, distance: pinDistance } },
              }
            : {}),
          distanceFromBranch,
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
            request.headers.get("x-real-ip") ??
            null,
        },
        include: {
          employee: { select: { fullName: true, photo: true, documentNumber: true, position: { select: { name: true } } } },
          branch: { select: { name: true } },
        },
      });

      return record;
    });

    scheduleWebhookEvent({
      companyId: result.companyId,
      event:
        type === "CHECK_IN" ? "attendance.checked_in" : "attendance.checked_out",
      data: {
        id: result.id,
        employeeId: result.employeeId,
        branchId: result.branchId,
        type: result.type,
        recordedAt: result.recordedAt.toISOString(),
        employeeName: result.employee.fullName,
        branchName: result.branch.name,
        source: "dashboard",
      },
    });

    const lunch = await describeLunchMark(session, result);
    return NextResponse.json({ ...result, lunch }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateRecordError) {
      await createAuditLog({
        request,
        session,
        action: "DUPLICATE_ATTENDANCE",
        entity: "ATTENDANCE",
        entityId: employeeId,
        newValues: { employeeId, branchId, type, reason: err.message },
      });
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("Attendance error:", err);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}

class DuplicateRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicateRecordError";
  }
}

export async function GET(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1"));
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") ?? "20")));
  const employeeId = searchParams.get("employeeId") ?? undefined;
  const employeeIdBigInt = employeeId ? stringToBigint(employeeId) : undefined;
  const branchId = searchParams.get("branchId") ?? undefined;
  const branchIdBigInt = branchId ? stringToBigint(branchId) : undefined;
  const date = searchParams.get("date");

  const companyId =
    session.role === "SAAS_SUPER_ADMIN" ? undefined : session.companyId ? BigInt(session.companyId) : undefined;

  const day = date ? parseDateParam(date, DEFAULT_TIMEZONE) : undefined;
  if (day === null) {
    return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
  }
  const dayClauses = day
    ? recordedAtByBranch(
        await prisma.branch.findMany({
          where: {
            ...(companyId ? { companyId } : {}),
            ...(branchId ? { id: branchIdBigInt } : {}),
          },
          select: { id: true, timezone: true },
        }),
        (zone) => zonedDateRange(day, day, zone)
      )
    : undefined;

  const [records, total] = await prisma.$transaction([
    prisma.attendanceRecord.findMany({
      where: {
        ...ACTIVE_MARKS,
        ...(companyId ? { companyId } : {}),
        ...(employeeId ? { employeeId: employeeIdBigInt } : {}),
        ...(branchId ? { branchId: branchIdBigInt } : {}),
        ...(dayClauses ? { OR: dayClauses } : {}),
      },
      orderBy: { recordedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        employee: { select: { fullName: true, photo: true, documentNumber: true, position: { select: { name: true } } } },
        branch: { select: { name: true } },
      },
    }),
    prisma.attendanceRecord.count({
      where: {
        ...ACTIVE_MARKS,
        ...(companyId ? { companyId } : {}),
        ...(employeeId ? { employeeId: employeeIdBigInt } : {}),
        ...(branchId ? { branchId: branchIdBigInt } : {}),
        ...(dayClauses ? { OR: dayClauses } : {}),
      },
    }),
  ]);

  return NextResponse.json({
    data: records,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}
