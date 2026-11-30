import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { createAuditLog } from "@/lib/audit";
import { serializeRecord } from "@/lib/bigint";
import { addMissedMark } from "@/lib/attendance/corrections";

const manualMarkSchema = z.object({
  employeeId: z.string().regex(/^\d+$/),
  branchId: z.string().regex(/^\d+$/),
  type: z.enum(["CHECK_IN", "CHECK_OUT"]),
  recordedAt: z.string().datetime(),
  reason: z.string(),
});

/** Adds a forgotten mark with a past time. The reason is mandatory. */
export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = manualMarkSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const result = await addMissedMark(prisma, session, {
      ...parsed.data,
      recordedAt: new Date(parsed.data.recordedAt),
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await createAuditLog({
      request,
      session,
      action: "CREATE",
      entity: "ATTENDANCE",
      entityId: result.record.id,
      companyId: result.record.companyId,
      newValues: { ...parsed.data, isManual: true, source: "manual-correction" },
    });

    return NextResponse.json(serializeRecord(result.record), { status: 201 });
  } catch (err) {
    console.error("POST /api/attendance/manual error:", err);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
