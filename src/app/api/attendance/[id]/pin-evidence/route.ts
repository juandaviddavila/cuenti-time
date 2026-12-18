import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { stringToBigint } from "@/lib/bigint";

const CAN_REVIEW = new Set(["SAAS_SUPER_ADMIN", "COMPANY_ADMIN", "BRANCH_SUPERVISOR"]);

/** Photo taken when a mark was confirmed with a PIN. */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!CAN_REVIEW.has(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const evidence = /^\d+$/.test(params.id)
    ? await prisma.attendancePinEvidence.findUnique({
        where: { attendanceId: stringToBigint(params.id) },
        select: { photo: true, distance: true, attendance: { select: { companyId: true } } },
      })
    : null;
  if (
    !evidence ||
    (session.role !== "SAAS_SUPER_ADMIN" &&
      evidence.attendance.companyId.toString() !== session.companyId)
  ) {
    return NextResponse.json({ error: "Foto no encontrada" }, { status: 404 });
  }
  return NextResponse.json(
    { photo: evidence.photo, distance: evidence.distance },
    { headers: { "Cache-Control": "no-store" } }
  );
}
