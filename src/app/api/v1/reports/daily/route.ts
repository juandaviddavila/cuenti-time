import { NextRequest, NextResponse } from "next/server";
import {
  isApiTokenContext,
  requireApiToken,
} from "@/lib/api-token-auth";
import { prisma } from "@/lib/prisma";
import { ACTIVE_MARKS } from "@/lib/attendance/mark-queries";
import {
  DEFAULT_TIMEZONE,
  parseDateParam,
  todayDateKey,
  zonedDateRange,
} from "@/lib/timezone";
import { recordedAtByBranch, referenceTimeZone } from "@/lib/branch-day-filter";
import { stringToBigint } from "@/lib/bigint";

export async function GET(request: NextRequest) {
  const auth = await requireApiToken(request, "read");
  if (!isApiTokenContext(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date");
  const requestedDay = dateParam
    ? parseDateParam(dateParam, DEFAULT_TIMEZONE)
    : null;
  if (dateParam && !requestedDay) {
    return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
  }
  const now = new Date();

  const branches = await prisma.branch.findMany({
    where: { companyId: stringToBigint(auth.companyId) },
    select: { id: true, timezone: true },
  });

  const [employees, records] = await Promise.all([
    prisma.employee.findMany({
      where: { companyId: stringToBigint(auth.companyId), status: "ACTIVE" },
      select: { id: true, fullName: true, branchId: true },
    }),
    prisma.attendanceRecord.findMany({
      where: { companyId: stringToBigint(auth.companyId),
        ...ACTIVE_MARKS,
        // Sin `date`, "hoy" se resuelve en la zona de cada sucursal.
        OR: recordedAtByBranch(branches, (zone) => {
          const day = requestedDay ?? todayDateKey(zone, now);
          return zonedDateRange(day, day, zone);
        }),
      },
      orderBy: { recordedAt: "asc" },
      select: {
        employeeId: true,
        branchId: true,
        type: true,
        recordedAt: true,
      },
    }),
  ]);

  const presentIds = new Set(records.map((r) => r.employeeId));
  const absent = employees.filter((e) => !presentIds.has(e.id));

  const entries = records.filter((r) => r.type === "CHECK_IN").length;
  const exits = records.filter((r) => r.type === "CHECK_OUT").length;

  return NextResponse.json({
    date:
      dateParam ??
      todayDateKey(referenceTimeZone(branches.map((b) => b.timezone)), now),
    companyId: auth.companyId,
    summary: {
      totalEmployees: employees.length,
      entries,
      exits,
      absentCount: absent.length,
    },
    records,
    absent,
  });
}
