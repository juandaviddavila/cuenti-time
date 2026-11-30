/** Per-branch day filters for queries that span branches in several zones. */
import { DEFAULT_TIMEZONE, resolveTimeZone, type DateRange } from "@/lib/timezone";

export interface BranchZone {
  id: bigint;
  timezone: string | null;
}

export interface BranchDayClause {
  /** Omitted when every branch shares one zone. */
  branchId?: { in: bigint[] };
  timeZone: string;
  range: DateRange;
}

/** The single zone shared by all entries, or the default when they differ. */
export function referenceTimeZone(zones: (string | null | undefined)[]): string {
  const unique = new Set(zones.map(resolveTimeZone));
  return unique.size === 1 ? Array.from(unique)[0] : DEFAULT_TIMEZONE;
}

export function branchDayClauses(
  branches: BranchZone[],
  rangeFor: (timeZone: string) => DateRange
): BranchDayClause[] {
  const groups = new Map<string, bigint[]>();
  for (const branch of branches) {
    const zone = resolveTimeZone(branch.timezone);
    const ids = groups.get(zone);
    if (ids) ids.push(branch.id);
    else groups.set(zone, [branch.id]);
  }

  if (groups.size <= 1) {
    const zone = referenceTimeZone(Array.from(groups.keys()));
    return [{ timeZone: zone, range: rangeFor(zone) }];
  }

  return Array.from(groups.entries()).map(([timeZone, ids]) => ({
    branchId: { in: ids },
    timeZone,
    range: rangeFor(timeZone),
  }));
}

/** Prisma `OR` clauses selecting attendance records by each branch's days. */
export function recordedAtByBranch(
  branches: BranchZone[],
  rangeFor: (timeZone: string) => DateRange
): { branchId?: { in: bigint[] }; recordedAt: DateRange }[] {
  return branchDayClauses(branches, rangeFor).map(({ branchId, range }) => ({
    ...(branchId ? { branchId } : {}),
    recordedAt: range,
  }));
}
