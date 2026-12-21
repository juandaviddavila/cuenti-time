import { stringToBigint } from "@/lib/bigint";
import type { TenantSession } from "@/lib/tenant";

export const COMPANY_REQUIRED_MESSAGE = "Elija la empresa antes de marcar";

/**
 * Company whose faces are compared. Everybody uses their own; the platform
 * administrator, who sees all of them, has to choose one: mixing galleries would
 * confuse people registered in several companies or mark in the wrong one.
 */
export function markingCompanyId(
  session: TenantSession,
  requested: bigint | undefined
): bigint | null {
  const own = session.companyId ? stringToBigint(session.companyId) : null;
  return session.role === "SAAS_SUPER_ADMIN" ? requested ?? own : own;
}
