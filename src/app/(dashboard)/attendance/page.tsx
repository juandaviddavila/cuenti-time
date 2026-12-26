import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getServerSession, getCompanyFilter } from "@/lib/server-auth";
import { AttendanceClient } from "./attendance-client";
import { resolveTimeZone, todayDateKey, zonedDateRange } from "@/lib/timezone";
import { recordedAtByBranch } from "@/lib/branch-day-filter";
import { serializeRecords } from "@/lib/bigint";
import { ACTIVE_MARKS } from "@/lib/attendance/mark-queries";
import { isDoubtfulDistance } from "@/lib/pin-rules";
import { canReviewPinMarks, pendingPinReviewWhere } from "@/lib/pin-review";
import { isComputableMark } from "@/lib/attendance/pairing";

export default async function AttendancePage() {
  const session = await getServerSession();
  if (!session) redirect("/login");

  const companyFilter = getCompanyFilter(session);
  const markFilter = { ...companyFilter, ...ACTIVE_MARKS };
  const now = new Date();
  const branchZones = await prisma.branch.findMany({
    where: companyFilter,
    select: { id: true, timezone: true },
  });
  const todayRecords = recordedAtByBranch(branchZones, (zone) => {
    const day = todayDateKey(zone, now);
    return zonedDateRange(day, day, zone);
  });

  const canReview = canReviewPinMarks(session.role);
  const pendingReview = pendingPinReviewWhere(companyFilter);

  const [records, checkInsToday, checkOutsToday, successToday, facialFails, pinReviews, pinReviewTotal] =
    await Promise.all([
      prisma.attendanceRecord.findMany({
        take: 50,
        where: markFilter,
        orderBy: { recordedAt: "desc" },
        include: {
          employee: { select: { fullName: true, photo: true, position: { select: { name: true } } } },
          branch: { select: { name: true, timezone: true } },
          pinEvidence: { select: { distance: true, samePerson: true } },
        },
      }),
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
      prisma.attendanceRecord.count({
        where: {
          ...markFilter,
          validationStatus: "SUCCESS",
          OR: todayRecords,
        },
      }),
      prisma.attendanceRecord.count({
        where: {
          ...markFilter,
          validationStatus: {
            in: [
              "FAILED",
              "LIVENESS_FAILED",
              "SPOOFING_DETECTED",
              "FACE_NOT_FOUND",
            ],
          },
          OR: todayRecords,
        },
      }),
      canReview
        ? prisma.attendanceRecord.findMany({
            take: 50,
            where: pendingReview,
            orderBy: { recordedAt: "desc" },
            select: {
              id: true,
              recordedAt: true,
              employee: { select: { fullName: true, photo: true } },
              branch: { select: { name: true, timezone: true } },
            },
          })
        : [],
      canReview ? prisma.attendanceRecord.count({ where: pendingReview }) : 0,
    ]);

  const totalToday = checkInsToday + checkOutsToday;
  const successRate =
    totalToday > 0 ? Math.round((successToday / totalToday) * 100) : 0;

  return (
    <AttendanceClient
      userRole={session.role}
      records={serializeRecords(records.map((r) => ({
        id: r.id,
        employeeName: r.employee.fullName,
        employeePhoto: r.employee.photo ?? undefined,
        position: r.employee.position?.name ?? undefined,
        branchName: r.branch.name,
        type: r.type,
        recordedAt: r.recordedAt.toISOString(),
        timeZone: resolveTimeZone(r.branch.timezone),
        validationStatus: r.validationStatus,
        countsTowardHours: isComputableMark(r),
        confidenceScore: r.confidenceScore ?? undefined,
        isManual: r.isManual,
        pin: r.pinEvidence
          ? {
              similar: isDoubtfulDistance(r.pinEvidence.distance),
              samePerson: r.pinEvidence.samePerson,
            }
          : undefined,
        notes: r.notes ?? undefined,
      })))}
      pinReviews={serializeRecords(pinReviews.map((r) => ({
        id: r.id,
        employeeName: r.employee.fullName,
        employeePhoto: r.employee.photo ?? undefined,
        branchName: r.branch.name,
        recordedAt: r.recordedAt.toISOString(),
        timeZone: resolveTimeZone(r.branch.timezone),
      })))}
      pinReviewTotal={pinReviewTotal}
      stats={{
        checkInsToday,
        checkOutsToday,
        successRate,
        facialFails,
      }}
    />
  );
}
