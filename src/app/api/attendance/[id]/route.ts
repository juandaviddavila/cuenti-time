import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { createAuditLog } from "@/lib/audit";
import { serializeRecord } from "@/lib/bigint";
import { annulMark, editMark } from "@/lib/attendance/corrections";

type RouteParams = { params: { id: string } };

const updateAttendanceSchema = z.object({
  recordedAt: z.string().datetime(),
  notes: z.string().max(500).optional().nullable(),
  reason: z.string({ error: "El motivo es obligatorio" }),
  /** Explicit acceptance of a mark that failed validation. Never implied. */
  countTowardHours: z.boolean().optional(),
});

const annulAttendanceSchema = z.object({
  reason: z.string({ error: "El motivo es obligatorio" }),
});

export async function PUT(request: NextRequest, { params }: RouteParams) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = updateAttendanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos: el motivo es obligatorio", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const result = await editMark(prisma, session, params.id, {
      recordedAt: new Date(parsed.data.recordedAt),
      notes: parsed.data.notes,
      reason: parsed.data.reason,
      countTowardHours: parsed.data.countTowardHours,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const { record, previous } = result;

    await createAuditLog({
      request,
      session,
      action: "UPDATE",
      entity: "ATTENDANCE",
      entityId: record.id,
      companyId: record.companyId,
      oldValues: {
        recordedAt: previous?.recordedAt,
        type: previous?.type,
        isManual: previous?.isManual,
        notes: previous?.notes,
        validationStatus: previous?.validationStatus,
        validatedAt: previous?.validatedAt,
      },
      newValues: {
        recordedAt: record.recordedAt,
        type: record.type,
        isManual: record.isManual,
        notes: record.notes,
        manualBy: record.manualBy,
        validationStatus: record.validationStatus,
        validatedAt: record.validatedAt,
        acceptedToCount: !previous?.validatedAt && Boolean(record.validatedAt),
        reason: parsed.data.reason,
      },
    });

    const updated = await prisma.attendanceRecord.findFirst({
      where: { id: record.id, companyId: record.companyId },
      include: {
        employee: { select: { fullName: true, photo: true, position: { select: { name: true } } } },
        branch: { select: { name: true } },
      },
    });

    return NextResponse.json(serializeRecord(updated));
  } catch (err) {
    console.error("PUT /api/attendance/[id] error:", err);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}

/** Annuls the mark: it stops computing but is never deleted. */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = annulAttendanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "El motivo es obligatorio" }, { status: 400 });
  }

  try {
    const result = await annulMark(prisma, session, params.id, parsed.data.reason);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const { record, previous } = result;

    await createAuditLog({
      request,
      session,
      action: "ANNUL",
      entity: "ATTENDANCE",
      entityId: record.id,
      companyId: record.companyId,
      oldValues: {
        employeeId: previous?.employeeId,
        branchId: previous?.branchId,
        type: previous?.type,
        recordedAt: previous?.recordedAt,
      },
      newValues: { annulledAt: record.annulledAt, reason: record.annulmentReason },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/attendance/[id] error:", err);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
