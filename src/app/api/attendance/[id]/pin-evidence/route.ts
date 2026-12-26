import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, type ServerSession } from "@/lib/server-auth";
import { createAuditLog } from "@/lib/audit";
import { canReviewPinMarks } from "@/lib/pin-review";
import { stringToBigint } from "@/lib/bigint";

type RouteParams = { params: { id: string } };

const reviewSchema = z.object({ samePerson: z.boolean() });

async function loadEvidence(params: RouteParams["params"]) {
  let session: ServerSession;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canReviewPinMarks(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const evidence = /^\d+$/.test(params.id)
    ? await prisma.attendancePinEvidence.findUnique({
        where: { attendanceId: stringToBigint(params.id) },
        select: {
          attendanceId: true,
          photo: true,
          distance: true,
          samePerson: true,
          attendance: { select: { companyId: true } },
        },
      })
    : null;
  if (
    !evidence ||
    (session.role !== "SAAS_SUPER_ADMIN" &&
      evidence.attendance.companyId.toString() !== session.companyId)
  ) {
    return NextResponse.json({ error: "Foto no encontrada" }, { status: 404 });
  }
  return { session, evidence };
}

/** Photo taken when a mark was confirmed with a PIN. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const loaded = await loadEvidence(params);
  if (loaded instanceof NextResponse) return loaded;
  const { photo, distance, samePerson } = loaded.evidence;
  return NextResponse.json(
    { photo, distance, samePerson },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** Stores whether the photo shows the employee. The mark itself is not changed. */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const loaded = await loadEvidence(params);
  if (loaded instanceof NextResponse) return loaded;
  const { session, evidence } = loaded;

  const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { samePerson } = parsed.data;
  await prisma.attendancePinEvidence.update({
    where: { attendanceId: evidence.attendanceId },
    data: { samePerson },
  });
  await createAuditLog({
    request,
    session,
    action: "UPDATE",
    entity: "ATTENDANCE",
    entityId: evidence.attendanceId,
    companyId: evidence.attendance.companyId,
    oldValues: { samePerson: evidence.samePerson },
    newValues: { samePerson },
  });
  return NextResponse.json({ samePerson });
}
