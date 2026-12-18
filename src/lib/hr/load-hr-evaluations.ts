import { prisma } from "@/lib/prisma";
import { ACTIVE_MARKS } from "@/lib/attendance/mark-queries";
import { getCompanyFilter, type TenantSession } from "@/lib/tenant";
import { bigintToString, stringToBigint } from "@/lib/bigint";
import {
  evaluatePeriod,
  filterEvaluationsForReport,
  summarizeByBranch,
  summarizeByEmployee,
  type DayEvaluation,
  type HrReportKind,
  type NoveltyInput,
} from "@/lib/hr/day-evaluation";
import {
  employeesAssignedToShift,
  type EmployeeShiftAssignment,
} from "@/lib/shift-schedule";
import {
  DEFAULT_TIMEZONE,
  calendarQueryRange,
  dateKeyRange,
  resolveTimeZone,
  zonedDayRange,
} from "@/lib/timezone";

const PAIRING_PADDING_MS = 2 * 86_400_000;

export interface HrDateRange {
  from: string;
  to: string;
}

export interface HrQueryParams {
  /**
   * Calendar days (yyyy-MM-dd) to evaluate, resolved once per branch zone so
   * relative ranges such as "today" follow each branch.
   */
  range: (timeZone: string) => HrDateRange;
  branchId?: string;
  /** @deprecated Prefer employeeIds */
  employeeId?: string;
  employeeIds?: string[];
  positionIds?: string[];
  shiftId?: string;
  report: HrReportKind;
  includeJustified?: boolean;
  onlyUnjustified?: boolean;
}

async function resolveSupervisorBranchId(
  session: TenantSession
): Promise<string | null | undefined> {
  if (session.role !== "BRANCH_SUPERVISOR") return undefined;
  const user = await prisma.user.findUnique({
    where: { id: stringToBigint(session.userId) },
    select: { branchId: true },
  });
  return user?.branchId ? bigintToString(user.branchId) : undefined;
}

export async function loadHrEvaluations(
  session: TenantSession,
  params: HrQueryParams
): Promise<{
  evaluations: DayEvaluation[];
  filtered: DayEvaluation[];
  employeeSummary: ReturnType<typeof summarizeByEmployee>;
  branchSummary: ReturnType<typeof summarizeByBranch>;
  range: { from: string; to: string };
  forcedBranchId?: string;
}> {
  const companyFilter = getCompanyFilter(session);
  const supervisorBranchId = await resolveSupervisorBranchId(session);
  const branchId = supervisorBranchId ?? params.branchId;

  const filterEmployeeIds =
    params.employeeIds && params.employeeIds.length > 0
      ? params.employeeIds
      : params.employeeId
        ? [params.employeeId]
        : undefined;

  const branches = await prisma.branch.findMany({
    where: {
      ...companyFilter,
      ...(branchId ? { id: stringToBigint(branchId) } : {}),
    },
    select: { timezone: true },
  });
  const zones = Array.from(
    new Set(branches.map((b) => resolveTimeZone(b.timezone)))
  );
  if (zones.length === 0) zones.push(DEFAULT_TIMEZONE);

  const rangeByZone = new Map(zones.map((zone) => [zone, params.range(zone)]));
  const ranges = Array.from(rangeByZone.values());
  const fromKey = ranges.map((r) => r.from).sort()[0];
  const toKey = ranges.map((r) => r.to).sort()[ranges.length - 1];
  const instants = Array.from(rangeByZone.entries()).map(([zone, r]) => ({
    start: zonedDayRange(r.from, zone).start.getTime(),
    end: zonedDayRange(r.to, zone).end.getTime(),
  }));
  // Covers every branch's days; the engine groups marks by branch-local day.
  const start = new Date(Math.min(...instants.map((i) => i.start)));
  const end = new Date(Math.max(...instants.map((i) => i.end)));
  const calendarRange = calendarQueryRange(fromKey, toKey);

  const employees = await prisma.employee.findMany({
    where: {
      ...companyFilter,
      status: "ACTIVE",
      ...(filterEmployeeIds ? { id: { in: filterEmployeeIds.map(stringToBigint).filter((v): v is bigint => v !== null && v !== undefined) } } : {}),
      ...(params.positionIds && params.positionIds.length > 0
        ? { positionId: { in: params.positionIds.map(stringToBigint).filter((v): v is bigint => v !== null && v !== undefined) } }
        : {}),
      ...(branchId ? { branchId: stringToBigint(branchId) } : {}),
      ...(params.shiftId
        ? {
            shifts: {
              some: {
                shiftId: stringToBigint(params.shiftId),
                startDate: { lte: calendarRange.lte },
                OR: [{ endDate: null }, { endDate: { gte: calendarRange.gte } }],
              },
            },
          }
        : {}),
    },
    select: {
      id: true,
      fullName: true,
      documentNumber: true,
      companyId: true,
      branchId: true,
      branch: { select: { id: true, name: true, timezone: true } },
      position: { select: { name: true } },
    },
    orderBy: { fullName: "asc" },
  });

  const employeeIds = employees.map((e) => e.id);
  const companyIds = Array.from(new Set(employees.map((e) => e.companyId)));

  const [records, incidents, assignments, companies] = await Promise.all([
    employeeIds.length === 0
      ? Promise.resolve([])
      : prisma.attendanceRecord.findMany({
          where: {
            employeeId: { in: employeeIds },
            ...ACTIVE_MARKS,
            // Padded so that sessions crossing the edges can be paired.
            recordedAt: {
              gte: new Date(start.getTime() - PAIRING_PADDING_MS),
              lte: new Date(end.getTime() + PAIRING_PADDING_MS),
            },
          },
          orderBy: { recordedAt: "asc" },
          select: {
            id: true,
            employeeId: true,
            type: true,
            recordedAt: true,
            validationStatus: true,
            validatedAt: true,
          },
        }),
    employeeIds.length === 0
      ? Promise.resolve([])
      : prisma.incident.findMany({
          // Rango ampliado: las fechas de calendario se guardan con distintas
          // horas. El motor filtra por día + alcance (empleado/turno/sucursal).
          where: {
            ...(companyFilter.companyId
              ? { companyId: companyFilter.companyId }
              : { companyId: { in: companyIds.length ? companyIds : [-1n] } }),
            date: calendarRange,
          },
          select: {
            employeeId: true,
            branchId: true,
            shiftId: true,
            date: true,
            overrideStart: true,
            overrideEnd: true,
            reason: true,
            incidentType: {
              select: {
                name: true,
                countsAsAbsence: true,
                excusesLate: true,
                excusesEarlyLeave: true,
              },
            },
          },
        }),
    employeeIds.length === 0
      ? Promise.resolve([])
      : prisma.employeeShift.findMany({
          where: {
            employeeId: { in: employeeIds },
            startDate: { lte: calendarRange.lte },
            OR: [{ endDate: null }, { endDate: { gte: calendarRange.gte } }],
            ...(params.shiftId ? { shiftId: stringToBigint(params.shiftId) } : {}),
          },
          select: {
            employeeId: true,
            shiftId: true,
            startDate: true,
            endDate: true,
            shift: {
              select: {
                id: true,
                name: true,
                active: true,
                mondayStart: true,
                mondayEnd: true,
                tuesdayStart: true,
                tuesdayEnd: true,
                wednesdayStart: true,
                wednesdayEnd: true,
                thursdayStart: true,
                thursdayEnd: true,
                fridayStart: true,
                fridayEnd: true,
                saturdayStart: true,
                saturdayEnd: true,
                sundayStart: true,
                sundayEnd: true,
                lunchMode: true,
                lunchStart: true,
                lunchEnd: true,
                lunchAltStart: true,
                lunchAltEnd: true,
                lunchReturnTolerance: true,
                lunchEarlyTolerance: true,
                lunchRequired: true,
              },
            },
          },
        }),
    prisma.company.findMany({
      where:
        session.role === "SAAS_SUPER_ADMIN"
          ? { id: { in: companyIds.length ? companyIds : [-1n] } }
          : { id: session.companyId ? stringToBigint(session.companyId) : -1n },
      select: { id: true, lateToleranceMinutes: true, earlyLeaveToleranceMinutes: true },
    }),
  ]);

  const shiftAssignments: EmployeeShiftAssignment[] = assignments.map((a) => ({
    employeeId: bigintToString(a.employeeId),
    shiftId: bigintToString(a.shiftId),
    startDate: a.startDate,
    endDate: a.endDate,
    shift: { ...a.shift, id: bigintToString(a.shift.id) },
  }));

  const novelties: NoveltyInput[] = incidents.map((i) => ({
    employeeId: i.employeeId ? bigintToString(i.employeeId) : null,
    branchId: i.branchId ? bigintToString(i.branchId) : null,
    shiftId: i.shiftId ? bigintToString(i.shiftId) : null,
    date: i.date,
    overrideStart: i.overrideStart,
    overrideEnd: i.overrideEnd,
    reason: i.reason,
    incidentType: i.incidentType,
  }));

  const toleranceByCompany = new Map(
    companies.map((c) => [bigintToString(c.id), c.lateToleranceMinutes])
  );
  const earlyLeaveToleranceByCompany = new Map(
    companies.map((c) => [bigintToString(c.id), c.earlyLeaveToleranceMinutes])
  );

  let evaluations = evaluatePeriod({
    employees: employees.map((e) => ({
      id: bigintToString(e.id),
      fullName: e.fullName,
      documentNumber: e.documentNumber,
      branchId: bigintToString(e.branchId),
      branchName: e.branch.name,
      positionName: e.position?.name ?? null,
      companyId: bigintToString(e.companyId),
      timeZone: resolveTimeZone(e.branch.timezone),
    })),
    days: (employee) => {
      const zone = resolveTimeZone(employee.timeZone);
      const range = rangeByZone.get(zone) ?? params.range(zone);
      return dateKeyRange(range.from, range.to);
    },
    assignments: shiftAssignments,
    records: records.map((r) => ({
      id: bigintToString(r.id),
      employeeId: bigintToString(r.employeeId),
      type: r.type,
      recordedAt: r.recordedAt,
      validationStatus: r.validationStatus,
      validatedAt: r.validatedAt,
    })),
    novelties,
    toleranceByCompany,
    earlyLeaveToleranceByCompany,
  });

  if (params.shiftId) {
    const zoneByEmployee = new Map(
      employees.map((e) => [
        bigintToString(e.id),
        resolveTimeZone(e.branch.timezone),
      ])
    );
    const eligible = employeesAssignedToShift(
      shiftAssignments,
      params.shiftId,
      (employeeId) => {
        const timeZone = zoneByEmployee.get(employeeId) ?? DEFAULT_TIMEZONE;
        return {
          timeZone,
          range: rangeByZone.get(timeZone) ?? params.range(timeZone),
        };
      }
    );
    evaluations = evaluations.filter(
      (r) =>
        eligible.has(r.employeeId) &&
        (!r.isWorkDay || r.shiftId === params.shiftId)
    );
  }

  const filtered = filterEvaluationsForReport(evaluations, params.report, {
    includeJustified: params.includeJustified,
    onlyUnjustified: params.onlyUnjustified,
  });

  return {
    evaluations,
    filtered,
    employeeSummary: summarizeByEmployee(evaluations),
    branchSummary: summarizeByBranch(evaluations),
    range: { from: start.toISOString(), to: end.toISOString() },
    forcedBranchId: supervisorBranchId ?? undefined,
  };
}
