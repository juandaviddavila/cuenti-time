import { prisma } from "@/lib/prisma";
import { loadHrEvaluations } from "@/lib/hr/load-hr-evaluations";
import type { TenantSession } from "@/lib/tenant";
import { bigintToString } from "@/lib/bigint";
import { addDaysToDateKey, dateKeyInZone } from "@/lib/timezone";

/** What a stored mark meant for lunch, so the tablet can say it. */
export interface LunchMoment {
  moment: "OUT" | "BACK";
  /** Return time (HH:mm) when leaving. */
  due: string | null;
}

/**
 * Best effort: the mark is already stored, so a failure here only loses the
 * wording. Shifts without lunch cost a single count.
 */
export async function describeLunchMark(
  session: TenantSession,
  mark: { employeeId: bigint; recordedAt: Date }
): Promise<LunchMoment | null> {
  try {
    const withLunch = await prisma.employeeShift.count({
      where: { employeeId: mark.employeeId, shift: { lunchMode: { not: null }, active: true } },
    });
    if (withLunch === 0) return null;

    const { evaluations } = await loadHrEvaluations(session, {
      // A night shift belongs to the day it started.
      range: (zone) => {
        const today = dateKeyInZone(mark.recordedAt, zone);
        return { from: addDaysToDateKey(today, -1), to: today };
      },
      employeeIds: [bigintToString(mark.employeeId)],
      report: "daily",
    });
    const at = mark.recordedAt.toISOString();
    for (const { lunch } of evaluations) {
      if (lunch?.status === "OUT" && lunch.outAt === at) return { moment: "OUT", due: lunch.due };
      if (lunch?.backAt === at && lunch.status !== "REVIEW") return { moment: "BACK", due: null };
    }
    return null;
  } catch (error) {
    console.error("[attendance] lunch wording failed", error);
    return null;
  }
}
