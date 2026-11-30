import { DEFAULT_TIMEZONE, monthRange, parseDateParam, todayDateKey } from "@/lib/timezone";

export type ReportRangeResolver = (timeZone: string) => { from: string; to: string };

export type ReportRangeResult =
  | { range: ReportRangeResolver }
  | { error: "invalid" | "reversed" };

/**
 * Range of a report request. Missing ends default to the current month of each
 * branch zone.
 */
export function monthReportRange(
  fromParam: string | null,
  toParam: string | null,
  now: Date = new Date()
): ReportRangeResult {
  const from = fromParam ? parseDateParam(fromParam, DEFAULT_TIMEZONE) : undefined;
  const to = toParam ? parseDateParam(toParam, DEFAULT_TIMEZONE) : undefined;
  if (from === null || to === null) return { error: "invalid" };

  const range: ReportRangeResolver = (timeZone) => {
    const month = monthRange(todayDateKey(timeZone, now));
    return { from: from ?? month.from, to: to ?? month.to };
  };
  const reference = range(DEFAULT_TIMEZONE);
  return reference.from > reference.to ? { error: "reversed" } : { range };
}
