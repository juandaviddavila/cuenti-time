import { NextRequest, NextResponse } from "next/server";
import {
  isApiTokenContext,
  requireApiToken,
} from "@/lib/api-token-auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_TIMEZONE, parseDateParam } from "@/lib/timezone";
import { incidentIdsOnDays } from "@/lib/incident-date-filter";
import { stringToBigint } from "@/lib/bigint";

export async function GET(request: NextRequest) {
  const auth = await requireApiToken(request, "read");
  if (!isApiTokenContext(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const date = searchParams.get("date");
  const employeeId = searchParams.get("employeeId") ?? undefined;
  const employeeIdBigInt = employeeId ? stringToBigint(employeeId) : undefined;
  const branchId = searchParams.get("branchId") ?? undefined;
  const branchIdBigInt = branchId ? stringToBigint(branchId) : undefined;
  const incidentTypeId = searchParams.get("incidentTypeId") ?? undefined;
  const incidentTypeIdBigInt = incidentTypeId ? stringToBigint(incidentTypeId) : undefined;

  if (employeeId) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeIdBigInt, companyId: stringToBigint(auth.companyId) },
      select: { id: true },
    });
    if (!employee) {
      return NextResponse.json({ error: "Empleado no encontrado" }, { status: 404 });
    }
  }
  if (branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: branchIdBigInt, companyId: stringToBigint(auth.companyId) },
      select: { id: true },
    });
    if (!branch) {
      return NextResponse.json({ error: "Sucursal no encontrada" }, { status: 404 });
    }
  }
  if (incidentTypeId) {
    const type = await prisma.incidentType.findFirst({
      where: { id: incidentTypeIdBigInt, companyId: stringToBigint(auth.companyId) },
      select: { id: true },
    });
    if (!type) {
      return NextResponse.json({ error: "Tipo de novedad no encontrado" }, { status: 404 });
    }
  }

  const rawFrom = date || from;
  const rawTo = date || to;
  const fromDay = rawFrom ? parseDateParam(rawFrom, DEFAULT_TIMEZONE) : undefined;
  const toDay = rawTo ? parseDateParam(rawTo, DEFAULT_TIMEZONE) : undefined;
  if (fromDay === null || toDay === null) {
    return NextResponse.json({ error: "Fechas inválidas" }, { status: 400 });
  }

  const where = { companyId: stringToBigint(auth.companyId),
    ...(employeeId ? { employeeId: employeeIdBigInt } : {}),
    ...(branchId ? { branchId: branchIdBigInt } : {}),
    ...(incidentTypeId ? { incidentTypeId: incidentTypeIdBigInt } : {}),
  };
  const dayIds =
    fromDay || toDay
      ? await incidentIdsOnDays(where, fromDay, toDay)
      : undefined;

  const incidents = await prisma.incident.findMany({
    where: { ...where, ...(dayIds ? { id: { in: dayIds } } : {}) },
    include: {
      employee: { select: { id: true, fullName: true } },
      branch: { select: { id: true, name: true } },
      shift: { select: { id: true, name: true } },
      incidentType: {
        select: {
          id: true,
          name: true,
          countsAsAbsence: true,
          excusesLate: true,
          excusesEarlyLeave: true,
        },
      },
    },
    orderBy: { date: "desc" },
    take: 500,
  });

  return NextResponse.json({ data: incidents });
}
