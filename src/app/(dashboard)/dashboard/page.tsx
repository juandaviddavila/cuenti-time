import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ACTIVE_MARKS } from "@/lib/attendance/mark-queries";
import { canReviewPinMarks, pendingPinReviewWhere } from "@/lib/pin-review";
import { openEntry } from "@/lib/attendance/pairing";
import { getServerSession, getCompanyFilter } from "@/lib/server-auth";
import { getPostLoginPath } from "@/lib/post-login-path";
import { DashboardClient } from "./dashboard-client";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { loadHrEvaluations } from "@/lib/hr/load-hr-evaluations";
import { isLunchNovelty } from "@/lib/attendance/lunch";
import { serializeRecords } from "@/lib/bigint";
import {
  addDaysToDateKey,
  resolveTimeZone,
  todayDateKey,
  zonedDateRange,
} from "@/lib/timezone";
import {
  branchDayClauses,
  recordedAtByBranch,
  referenceTimeZone,
} from "@/lib/branch-day-filter";

export default async function DashboardPage() {
  // ── Auth guard ─────────────────────────────────────────────────────────────
  const session = await getServerSession();
  if (!session) redirect("/login");

  // Registrador facial no usa el panel; aterriza en registro facial
  if (session.role === "FACE_REGISTRAR") {
    redirect(getPostLoginPath(session.role));
  }

  const companyFilter = getCompanyFilter(session);
  const now = new Date();
  const branchZones = await prisma.branch.findMany({
    where: companyFilter,
    select: { id: true, timezone: true },
  });
  const timeZone = referenceTimeZone(branchZones.map((b) => b.timezone));
  // "Hoy" y cada día de la semana se resuelven en la zona de cada sucursal.
  const dayRange = (daysAgo: number) => (zone: string) => {
    const day = addDaysToDateKey(todayDateKey(zone, now), -daysAgo);
    return zonedDateRange(day, day, zone);
  };
  const todayRecords = recordedAtByBranch(branchZones, dayRange(0));
  const markFilter = { ...companyFilter, ...ACTIVE_MARKS };
  const todayClauses = branchDayClauses(branchZones, dayRange(0));
  const todayLogs = [
    ...todayClauses.map(({ branchId, range }) => ({
      ...(branchId ? { branchId } : {}),
      createdAt: range,
    })),
    // Intentos sin sucursal: día de la zona de referencia.
    ...(todayClauses.length > 1
      ? [{ branchId: null, createdAt: dayRange(0)(timeZone) }]
      : []),
  ];

  // ── Core counts (scoped to company) ───────────────────────────────────────
  const [
    totalCompanies,
    totalBranches,
    totalEmployees,
    checkInsToday,
    checkOutsToday,
    facialAlerts,
    recentAttendance,
    pendingPinReviews,
  ] = await Promise.all([
    session.role === "SAAS_SUPER_ADMIN"
      ? prisma.company.count({ where: { status: "ACTIVE" } })
      : prisma.company.count({
           where: { id: session.companyId ? BigInt(session.companyId) : -1n, status: "ACTIVE" },
        }),

    prisma.branch.count({ where: { ...companyFilter, status: "ACTIVE" } }),
    prisma.employee.count({ where: { ...companyFilter, status: "ACTIVE" } }),

    prisma.attendanceRecord.count({
      where: {
        ...markFilter,
        type: "CHECK_IN",
        OR: todayRecords,
      },
    }),
    prisma.attendanceRecord.count({
      where: {
        ...markFilter,
        type: "CHECK_OUT",
        OR: todayRecords,
      },
    }),
    prisma.faceValidationLog.count({
      where: {
        ...companyFilter,
        result: { in: ["FAILED", "LIVENESS_FAILED", "SPOOFING_DETECTED"] },
        OR: todayLogs,
      },
    }),
    prisma.attendanceRecord.findMany({
      take: 8,
      where: markFilter,
      orderBy: { recordedAt: "desc" },
      include: {
        employee: { select: { fullName: true, photo: true, position: { select: { name: true } } } },
        branch: { select: { timezone: true } },
      },
    }),
    canReviewPinMarks(session.role)
      ? prisma.attendanceRecord.count({ where: pendingPinReviewWhere(companyFilter) })
      : 0,
  ]);

  // ── Weekly data — one query with N parallel count calls (still parallel) ──
  const weeklyData = await Promise.all(
    Array.from({ length: 7 }, (_, i) => {
      const daysAgo = 6 - i;
      // Mediodía local: la etiqueta del día no depende de la zona del proceso.
      const labelDate = new Date(
        `${addDaysToDateKey(todayDateKey(timeZone, now), -daysAgo)}T12:00:00`
      );
      return prisma.attendanceRecord
        .count({
          where: {
            ...markFilter,
            type: "CHECK_IN",
            OR: recordedAtByBranch(branchZones, dayRange(daysAgo)),
          },
        })
        .then((count) => ({
          day: format(labelDate, "EEE", { locale: es }),
          entradas: count,
        }));
    })
  );

  // ── Present now: employees with an entry still open (shared pairing) ───────
  const recentMarks = await prisma.attendanceRecord.findMany({
    where: {
      ...markFilter,
      recordedAt: { gte: new Date(now.getTime() - 48 * 3_600_000) },
    },
    select: {
      employeeId: true,
      type: true,
      recordedAt: true,
      validationStatus: true,
      validatedAt: true,
    },
  });
  const marksByEmployee = new Map<bigint, typeof recentMarks>();
  for (const record of recentMarks) {
    const list = marksByEmployee.get(record.employeeId);
    if (list) list.push(record);
    else marksByEmployee.set(record.employeeId, [record]);
  }
  const presentToday = Array.from(marksByEmployee.values()).filter((marks) =>
    openEntry(marks, now)
  ).length;

  // ── Tardanzas / ausencias reales (mismo motor RR.HH. que /reports) ─────────
  const hrToday = await loadHrEvaluations(session, {
    range: (zone) => {
      const day = todayDateKey(zone, now);
      return { from: day, to: day };
    },
    report: "daily",
  });
  const workDayEvals = hrToday.evaluations.filter((r) => r.isWorkDay);
  const lateArrivals = workDayEvals.filter((r) => r.lateMinutes > 0).length;
  const absentToday = workDayEvals.filter((r) => r.outcome === "AUSENTE").length;

  const dailyQuickReport = {
    present: workDayEvals.filter(
      (r) =>
        r.outcome === "PRESENTE" ||
        r.outcome === "TARDE" ||
        r.outcome === "SALIDA_ANTICIPADA" ||
        r.outcome === "TARDE_Y_SALIDA_ANTICIPADA" ||
        r.outcome === "SIN_SALIDA"
    ).length,
    late: workDayEvals.filter(
      (r) => r.lateMinutes > 0 && !r.novelty?.excusesLate
    ).length,
    absent: workDayEvals.filter((r) => r.outcome === "AUSENTE").length,
    justifiedAbsent: workDayEvals.filter(
      (r) => r.outcome === "AUSENCIA_JUSTIFICADA"
    ).length,
    openDays: workDayEvals.filter((r) => r.outcome === "SIN_SALIDA").length,
    earlyLeave: workDayEvals.filter(
      (r) => r.earlyLeaveMinutes > 0 && !r.novelty?.excusesEarlyLeave
    ).length,
    rows: workDayEvals.slice(0, 12).map((r) => ({
      employeeId: r.employeeId,
      employeeName: r.employeeName,
      branchName: r.branchName,
      positionName: r.positionName,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      lateMinutes: r.lateMinutes,
      earlyLeaveMinutes: r.earlyLeaveMinutes,
      outcome: r.outcome,
      outcomeLabel: r.outcomeLabel,
      noveltyName: r.novelty?.typeName ?? null,
      lunchLabel:
        r.lunch && (isLunchNovelty(r.lunch) || r.lunch.status === "OUT") ? r.lunch.label : null,
    })),
    totalRows: workDayEvals.length,
  };

  const stats = {
    totalCompanies,
    totalBranches,
    totalEmployees,
    presentToday,
    absentToday,
    checkInsToday,
    checkOutsToday,
    lateArrivals,
    facialAlerts,
    attendanceRate:
      totalEmployees > 0
        ? Math.round((presentToday / totalEmployees) * 100)
        : 0,
  };

  return (
    <DashboardClient
      stats={stats}
      weeklyData={weeklyData}
      recentAttendance={serializeRecords(recentAttendance.map((r) => ({
        id: r.id,
        employeeName: r.employee.fullName,
        employeePhoto: r.employee.photo,
        position: r.employee.position?.name ?? null,
        type: r.type,
        recordedAt: r.recordedAt.toISOString(),
        timeZone: resolveTimeZone(r.branch.timezone),
        validationStatus: r.validationStatus,
        confidenceScore: r.confidenceScore,
      })))}
      dailyQuickReport={dailyQuickReport}
      pendingPinReviews={pendingPinReviews}
      userRole={session.role}
      timeZone={timeZone}
    />
  );
}
