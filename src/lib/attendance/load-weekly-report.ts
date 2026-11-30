import type { PrismaClient } from "@prisma/client";
import { CORRECTION_ROLES, REPORT_ROLES, resolveAttendanceScope } from "@/lib/attendance/access";
import {
  WEEKLY_STATUSES,
  buildWeeklyReport,
  filterWeeklyRows,
  lastCompleteWeekStart,
  weekStartKey,
  weeklyTotals,
  type WeeklyCorrectionInput,
  type WeeklyReport,
  type WeeklyStatus,
  type WeeklyTotals,
} from "@/lib/attendance/weekly-report";
import { referenceTimeZone } from "@/lib/branch-day-filter";
import { bigintToString, stringToBigintSafe } from "@/lib/bigint";
import type { TenantSession } from "@/lib/tenant";
import {
  addDaysToDateKey,
  formatDateTimeInZone,
  parseDateParam,
  resolveTimeZone,
  todayDateKey,
  zonedDayRange,
} from "@/lib/timezone";

/** Extra days loaded on each side to pair sessions crossing the week's edges. */
const PADDING_DAYS = 4;

export interface WeeklyReportParams {
  week?: string | null;
  branchId?: string | null;
  employeeId?: string | null;
  status?: string | null;
}

export interface WeeklyReportData extends WeeklyReport {
  totals: WeeklyTotals;
  today: string;
  inProgress: boolean;
  /** "yyyy-MM-dd HH:mm" in the company's reference zone. */
  calculatedAtLocal: string;
  timeZone: string;
  canCorrect: boolean;
  /** Branches where the user may add marks. */
  editableBranches: { id: string; companyId: string; name: string; timeZone: string }[];
  filterOptions: {
    branches: { id: string; name: string }[];
    employees: { id: string; name: string }[];
  };
}

export type WeeklyReportResult =
  | { ok: true; data: WeeklyReportData }
  | { ok: false; status: 400 | 403; error: string };

export async function loadWeeklyReport(
  db: PrismaClient,
  session: TenantSession,
  params: WeeklyReportParams,
  now: Date = new Date()
): Promise<WeeklyReportResult> {
  if (!REPORT_ROLES.includes(session.role)) return { ok: false, status: 403, error: "Forbidden" };

  for (const id of [params.branchId, params.employeeId]) {
    if (id && stringToBigintSafe(id) === null) {
      return { ok: false, status: 400, error: "Filtro inválido" };
    }
  }
  const status = (params.status || undefined) as WeeklyStatus | undefined;
  if (status && !WEEKLY_STATUSES.includes(status)) {
    return { ok: false, status: 400, error: "Estado inválido" };
  }

  const scope = await resolveAttendanceScope(db, session);
  const branches = await db.branch.findMany({
    where: scope.companyFilter,
    select: { id: true, companyId: true, name: true, timezone: true },
  });
  const timeZone = referenceTimeZone(branches.map((b) => b.timezone));
  const today = todayDateKey(timeZone, now);

  let weekStart = lastCompleteWeekStart(today);
  if (params.week) {
    const day = parseDateParam(params.week, timeZone);
    if (!day) return { ok: false, status: 400, error: "Fecha inválida" };
    weekStart = weekStartKey(day);
  }
  const weekEnd = addDaysToDateKey(weekStart, 6);

  // Supervisors see their own staff, with every mark of the week.
  const employees = await db.employee.findMany({
    where: {
      ...scope.companyFilter,
      ...(scope.supervisorBranchId !== undefined ? { branchId: scope.supervisorBranchId } : {}),
    },
    select: {
      id: true,
      companyId: true,
      branchId: true,
      fullName: true,
      documentNumber: true,
      status: true,
    },
  });
  const employeeIds = employees.map((e) => e.id);

  const records = employeeIds.length
    ? await db.attendanceRecord.findMany({
        // Annulled marks are loaded too: the report shows them as evidence.
        where: {
          ...scope.companyFilter,
          employeeId: { in: employeeIds },
          recordedAt: {
            gte: zonedDayRange(addDaysToDateKey(weekStart, -PADDING_DAYS), "UTC").start,
            lte: zonedDayRange(addDaysToDateKey(weekEnd, PADDING_DAYS), "UTC").end,
          },
        },
        select: {
          id: true,
          employeeId: true,
          branchId: true,
          type: true,
          recordedAt: true,
          validationStatus: true,
          isManual: true,
          validatedAt: true,
          annulledAt: true,
        },
      })
    : [];
  const corrections = records.length
    ? await db.attendanceCorrection.findMany({
        where: { ...scope.companyFilter, attendanceId: { in: records.map((r) => r.id) } },
      })
    : [];

  const branchById = new Map(branches.map((b) => [b.id, b]));
  const branchName = (id: bigint) => branchById.get(id)?.name ?? "Sucursal";
  const branchZone = (id: bigint) => resolveTimeZone(branchById.get(id)?.timezone);
  const canCorrect = CORRECTION_ROLES.includes(session.role);
  const editable = canCorrect
    ? branches.filter(
        (b) => scope.supervisorBranchId === undefined || b.id === scope.supervisorBranchId
      )
    : [];
  const editableIds = new Set(editable.map((b) => b.id));

  const report = buildWeeklyReport({
    weekStart,
    now,
    employees: employees.map((e) => ({
      id: bigintToString(e.id),
      companyId: bigintToString(e.companyId),
      name: e.fullName,
      documentNumber: e.documentNumber,
      branchId: bigintToString(e.branchId),
      branchName: branchName(e.branchId),
      active: e.status === "ACTIVE",
      timeZone: branchZone(e.branchId),
    })),
    marks: records.map((r) => ({
      id: bigintToString(r.id),
      employeeId: bigintToString(r.employeeId),
      branchId: bigintToString(r.branchId),
      branchName: branchName(r.branchId),
      timeZone: branchZone(r.branchId),
      type: r.type,
      recordedAt: r.recordedAt,
      validationStatus: r.validationStatus,
      isManual: r.isManual,
      validatedAt: r.validatedAt,
      annulledAt: r.annulledAt,
      canCorrect: editableIds.has(r.branchId),
    })),
    corrections: corrections.map((c) => ({
      id: bigintToString(c.id),
      markId: bigintToString(c.attendanceId),
      action: c.action as WeeklyCorrectionInput["action"],
      authorName: c.authorName,
      createdAt: c.createdAt,
      reason: c.reason,
      previousType: c.previousType,
      previousRecordedAt: c.previousRecordedAt,
      previousValidationStatus: c.previousValidationStatus,
    })),
  });

  const rows = filterWeeklyRows(report.rows, {
    branchId: params.branchId || undefined,
    employeeId: params.employeeId || undefined,
    status,
  });
  const usedBranches = new Set(report.rows.flatMap((row) => row.branchIds));

  return {
    ok: true,
    data: {
      weekStart,
      weekEnd,
      rows,
      totals: weeklyTotals(rows),
      today,
      inProgress: weekEnd >= today,
      calculatedAtLocal: formatDateTimeInZone(now, timeZone),
      timeZone,
      canCorrect,
      editableBranches: editable.map((b) => ({
        id: bigintToString(b.id),
        companyId: bigintToString(b.companyId),
        name: b.name,
        timeZone: resolveTimeZone(b.timezone),
      })),
      filterOptions: {
        branches: branches
          .filter(
            (b) => scope.supervisorBranchId === undefined || usedBranches.has(bigintToString(b.id))
          )
          .map((b) => ({ id: bigintToString(b.id), name: b.name }))
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
        employees: report.rows
          .map((row) => ({ id: row.employeeId, name: row.name }))
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      },
    },
  };
}
