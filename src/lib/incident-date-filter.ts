import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calendarQueryRange, isCalendarDateInRange, resolveTimeZone } from "@/lib/timezone";

/**
 * Ids of the incidents whose calendar date falls within `from`..`to`
 * (yyyy-MM-dd), read in the employee's branch zone, else the incident's.
 * `where` must carry the tenant filter.
 */
export async function incidentIdsOnDays(
  where: Prisma.IncidentWhereInput,
  from?: string | null,
  to?: string | null
): Promise<bigint[]> {
  const rows = await prisma.incident.findMany({
    where: { ...where, date: calendarQueryRange(from, to) },
    select: {
      id: true,
      date: true,
      branch: { select: { timezone: true } },
      employee: { select: { branch: { select: { timezone: true } } } },
    },
  });
  return rows
    .filter((row) =>
      isCalendarDateInRange(
        row.date,
        resolveTimeZone(row.employee?.branch.timezone ?? row.branch?.timezone),
        from,
        to
      )
    )
    .map((row) => row.id);
}
