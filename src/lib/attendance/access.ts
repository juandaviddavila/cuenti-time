/** Who may read the weekly report and correct marks, and over which rows. */
import type { PrismaClient } from "@prisma/client";
import { getCompanyFilter, type TenantSession } from "@/lib/tenant";
import { stringToBigint } from "@/lib/bigint";
import type { UserRole } from "@/types/user";

export const REPORT_ROLES: readonly UserRole[] = [
  "SAAS_SUPER_ADMIN",
  "COMPANY_ADMIN",
  "BRANCH_SUPERVISOR",
  "REPORT_VIEWER",
];

export const CORRECTION_ROLES: readonly UserRole[] = [
  "SAAS_SUPER_ADMIN",
  "COMPANY_ADMIN",
  "BRANCH_SUPERVISOR",
];

export interface AttendanceScope {
  companyFilter: { companyId?: bigint };
  /** Only for supervisors: their branch, or an impossible id when unassigned. */
  supervisorBranchId?: bigint;
}

export async function resolveAttendanceScope(
  db: Pick<PrismaClient, "user">,
  session: TenantSession
): Promise<AttendanceScope> {
  const companyFilter = getCompanyFilter(session);
  if (session.role !== "BRANCH_SUPERVISOR") return { companyFilter };
  const user = await db.user.findFirst({
    where: { id: stringToBigint(session.userId), ...companyFilter },
    select: { branchId: true },
  });
  return { companyFilter, supervisorBranchId: user?.branchId ?? -1n };
}
