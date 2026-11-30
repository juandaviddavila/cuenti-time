import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/server-auth";
import { loadWeeklyReport } from "@/lib/attendance/load-weekly-report";

export async function GET(request: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  try {
    const result = await loadWeeklyReport(prisma, session, {
      week: searchParams.get("week"),
      branchId: searchParams.get("branchId"),
      employeeId: searchParams.get("employeeId"),
      status: searchParams.get("status"),
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result.data);
  } catch (err) {
    console.error("GET /api/reports/weekly-hours error:", err);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
