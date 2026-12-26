import type { Prisma } from "@prisma/client";
import { ACTIVE_MARKS } from "@/lib/attendance/mark-queries";
import { PIN_CONFIRM_MAX_DISTANCE } from "@/lib/pin-rules";

const CAN_REVIEW = new Set(["SAAS_SUPER_ADMIN", "COMPANY_ADMIN", "BRANCH_SUPERVISOR"]);

export function canReviewPinMarks(role: string): boolean {
  return CAN_REVIEW.has(role);
}

/** Marks made with a PIN whose face does not look like the employee, still unreviewed. */
export function pendingPinReviewWhere(
  companyFilter: { companyId?: bigint }
): Prisma.AttendanceRecordWhereInput {
  return {
    ...companyFilter,
    ...ACTIVE_MARKS,
    pinEvidence: { is: { distance: { gte: PIN_CONFIRM_MAX_DISTANCE }, samePerson: null } },
  };
}
