import { NextRequest, NextResponse } from "next/server";
import {
  isApiTokenContext,
  requireApiToken,
} from "@/lib/api-token-auth";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_TIMEZONE,
  calendarDateKey,
  calendarQueryRange,
  parseDateParam,
  resolveTimeZone,
} from "@/lib/timezone";
import { stringToBigint } from "@/lib/bigint";

/** Assignments whose calendar dates cover `day` in the employee's branch zone. */
async function assignmentIdsOnDay(
  where: Prisma.EmployeeShiftWhereInput,
  day: string
): Promise<bigint[]> {
  const range = calendarQueryRange(day, day);
  const rows = await prisma.employeeShift.findMany({
    where: {
      ...where,
      startDate: { lte: range.lte },
      OR: [{ endDate: null }, { endDate: { gte: range.gte } }],
    },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      employee: { select: { branch: { select: { timezone: true } } } },
    },
  });
  return rows
    .filter((row) => {
      const zone = resolveTimeZone(row.employee.branch.timezone);
      return (
        calendarDateKey(row.startDate, zone) <= day &&
        (!row.endDate || calendarDateKey(row.endDate, zone) >= day)
      );
    })
    .map((row) => row.id);
}

export async function GET(request: NextRequest) {
  const auth = await requireApiToken(request, "read");
  if (!isApiTokenContext(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const employeeId = searchParams.get("employeeId") ?? undefined;
  const employeeIdBigInt = employeeId ? stringToBigint(employeeId) : undefined;
  const shiftId = searchParams.get("shiftId") ?? undefined;
  const shiftIdBigInt = shiftId ? stringToBigint(shiftId) : undefined;
  const onDate = searchParams.get("date");

  if (employeeId) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeIdBigInt, companyId: stringToBigint(auth.companyId) },
      select: { id: true },
    });
    if (!employee) {
      return NextResponse.json({ error: "Empleado no encontrado" }, { status: 404 });
    }
  }

  if (shiftId) {
    const shift = await prisma.shift.findFirst({
      where: { id: shiftIdBigInt, companyId: stringToBigint(auth.companyId) },
      select: { id: true },
    });
    if (!shift) {
      return NextResponse.json({ error: "Turno no encontrado" }, { status: 404 });
    }
  }

  const day = onDate ? parseDateParam(onDate, DEFAULT_TIMEZONE) : undefined;
  if (day === null) {
    return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
  }

  // Aislamiento: solo asignaciones de empleados de la empresa del token.
  const where = {
    employee: { companyId: stringToBigint(auth.companyId) },
    ...(employeeId ? { employeeId: employeeIdBigInt } : {}),
    ...(shiftId ? { shiftId: stringToBigint(shiftId) } : {}),
  };
  const dayIds = day ? await assignmentIdsOnDay(where, day) : undefined;

  const assignments = await prisma.employeeShift.findMany({
    where: { ...where, ...(dayIds ? { id: { in: dayIds } } : {}) },
    include: {
      employee: { select: { id: true, fullName: true } },
      shift: { select: { id: true, name: true } },
    },
    orderBy: { startDate: "desc" },
    take: 500,
  });

  return NextResponse.json({ data: assignments });
}
