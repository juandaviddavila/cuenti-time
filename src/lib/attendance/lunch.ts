/**
 * Lunch break of a shift: which exit of the day was lunch and whether the person
 * came back in time. Pure module; it never changes marks or worked hours.
 */
import { minutesBetween } from "@/lib/attendance/pairing";
import { addDaysToDateKey, formatTimeInZone, zonedDateTimeToUtc } from "@/lib/timezone";

export type LunchMode = "FLEXIBLE" | "STRICT";

export const LUNCH_MODE_LABELS: Record<LunchMode, string> = {
  FLEXIBLE: "Flexible",
  STRICT: "Estricto",
};

export interface ShiftLunchFields {
  lunchMode?: string | null;
  lunchStart?: string | null;
  lunchEnd?: string | null;
  lunchAltStart?: string | null;
  lunchAltEnd?: string | null;
  lunchReturnTolerance?: number | null;
  lunchEarlyTolerance?: number | null;
  lunchRequired?: boolean | null;
}

export type LunchStatus =
  | "ON_TIME"
  | "LATE_RETURN"
  | "LEFT_EARLY"
  | "LEFT_EARLY_AND_LATE"
  | "NOT_RETURNED"
  /** Mandatory lunch that nobody marked. */
  | "NOT_MARKED"
  /** A mark was probably forgotten, so the rest of the day looks inverted. */
  | "REVIEW"
  /** At lunch right now. */
  | "OUT";

export interface LunchEvaluation {
  status: LunchStatus;
  label: string;
  /** Local times, HH:mm. */
  out: string | null;
  back: string | null;
  due: string | null;
  outAt: string | null;
  backAt: string | null;
  lateMinutes: number;
  earlyMinutes: number;
  /** Covered by a novelty of the day (permission, justified absence). */
  excused: boolean;
}

/** Continuous presence; `end` is null while the exit is missing. */
export interface PresenceSpan {
  start: Date;
  end: Date | null;
}

const DEFAULT_TOLERANCE = 10;
/** An exit up to this long before the first lunch time, or after the last, can be lunch. */
const ZONE_MINUTES = 60;
/** A shorter absence is a pause, not a lunch. */
const MIN_LUNCH_MINUTES = 15;
/** Away from the lunch times, only an absence about as long as a lunch counts. */
const LUNCH_LIKE_SHARE = 0.75;
/** A "return" this close to the end of the shift is more likely the exit. */
const INVERTED_NEAR_END_MINUTES = 60;
/** Nor is one this late taken for a return until the day confirms it with an exit. */
const INVERTED_OVER_MINUTES = 60;

const TIME_RE = /^\d{2}:\d{2}$/;
const MINUTE_MS = 60_000;

interface LunchWindow {
  start: Date;
  end: Date;
}

/** Lunch times that fit completely inside the schedule of that day. */
function lunchWindows(params: {
  shift: ShiftLunchFields;
  workDate: string;
  timeZone: string;
  scheduledStart: string;
  scheduledEnd: string;
}): LunchWindow[] {
  const { shift, workDate, timeZone, scheduledStart, scheduledEnd } = params;
  const overnight = scheduledEnd <= scheduledStart;
  const at = (time: string, day: string) => zonedDateTimeToUtc(day, time, timeZone);
  const nextDay = addDaysToDateKey(workDate, 1);
  const from = at(scheduledStart, workDate);
  const to = at(scheduledEnd, overnight ? nextDay : workDate);

  return [
    [shift.lunchStart, shift.lunchEnd],
    [shift.lunchAltStart, shift.lunchAltEnd],
  ]
    .flatMap(([start, end]) => {
      if (!start || !end || !TIME_RE.test(start) || !TIME_RE.test(end)) return [];
      const startDay = overnight && start < scheduledStart ? nextDay : workDate;
      const window = {
        start: at(start, startDay),
        end: at(end, end <= start ? addDaysToDateKey(startDay, 1) : startDay),
      };
      return window.start >= from && window.end <= to ? [window] : [];
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

function overlapMs(out: Date, back: Date, windows: readonly LunchWindow[]): number {
  return Math.max(
    ...windows.map(
      ({ start, end }) =>
        Math.min(back.getTime(), end.getTime()) - Math.max(out.getTime(), start.getTime())
    ),
    0
  );
}

function labelOf(
  evaluation: Pick<LunchEvaluation, "status" | "lateMinutes" | "earlyMinutes">,
  mode: LunchMode
): string {
  const { status, lateMinutes, earlyMinutes } = evaluation;
  const late =
    mode === "STRICT"
      ? `Volvió ${lateMinutes} min tarde del almuerzo`
      : `Se pasó ${lateMinutes} min del almuerzo`;
  switch (status) {
    case "ON_TIME":
      return "Almuerzo a tiempo";
    case "LATE_RETURN":
      return late;
    case "LEFT_EARLY":
      return `Salió a almorzar ${earlyMinutes} min antes`;
    case "LEFT_EARLY_AND_LATE":
      return `Salió a almorzar ${earlyMinutes} min antes y volvió ${lateMinutes} min tarde`;
    case "NOT_RETURNED":
      return "No regresó del almuerzo";
    case "NOT_MARKED":
      return "Almuerzo sin marcar";
    case "REVIEW":
      return "Marcas de almuerzo por revisar";
    case "OUT":
      return "En almuerzo";
  }
}

export function isLunchNovelty(lunch: LunchEvaluation | null | undefined): boolean {
  return Boolean(lunch) && !lunch?.excused && lunch?.status !== "ON_TIME" && lunch?.status !== "OUT";
}

/** Joins stays separated by a pause too short to be lunch. */
function joinPauses(spans: readonly PresenceSpan[], minMinutes: number): PresenceSpan[] {
  const joined: PresenceSpan[] = [];
  for (const span of spans) {
    const previous = joined[joined.length - 1];
    if (previous?.end && minutesBetween(previous.end, span.start) < minMinutes) {
      joined[joined.length - 1] = { start: previous.start, end: span.end };
    } else {
      joined.push(span);
    }
  }
  return joined;
}

/** Null when the shift has no lunch that day, or there is nothing to say. */
export function evaluateLunch(params: {
  shift: ShiftLunchFields | null;
  workDate: string;
  timeZone: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  /** Chronological presence of one workday. */
  spans: readonly PresenceSpan[];
  earlyLeaveToleranceMinutes: number;
  now: Date;
}): LunchEvaluation | null {
  const { shift, workDate, timeZone, scheduledStart, scheduledEnd, now } = params;
  const mode = shift?.lunchMode;
  if (!shift || !scheduledStart || !scheduledEnd || (mode !== "FLEXIBLE" && mode !== "STRICT")) {
    return null;
  }
  const windows = lunchWindows({ shift, workDate, timeZone, scheduledStart, scheduledEnd });
  if (windows.length === 0 || params.spans.length === 0) return null;
  const shortest = Math.min(...windows.map((w) => minutesBetween(w.start, w.end)));
  const spans = joinPauses(params.spans, Math.min(MIN_LUNCH_MINUTES, shortest / 2));

  const returnTolerance = shift.lunchReturnTolerance ?? DEFAULT_TOLERANCE;
  const earlyTolerance = shift.lunchEarlyTolerance ?? DEFAULT_TOLERANCE;
  const first = windows[0];
  const last = windows[windows.length - 1];
  const within = (out: Date, beforeMinutes: number, afterMinutes: number) =>
    out.getTime() >= first.start.getTime() - beforeMinutes * MINUTE_MS &&
    out.getTime() < last.end.getTime() + afterMinutes * MINUTE_MS;
  const shiftEnd = zonedDateTimeToUtc(
    scheduledEnd <= scheduledStart ? addDaysToDateKey(workDate, 1) : workDate,
    scheduledEnd,
    timeZone
  );

  const build = (
    status: LunchStatus,
    out: Date | null,
    back: Date | null,
    extra: { due?: Date; lateMinutes?: number; earlyMinutes?: number } = {}
  ): LunchEvaluation => {
    const minutes = { lateMinutes: extra.lateMinutes ?? 0, earlyMinutes: extra.earlyMinutes ?? 0 };
    const local = (date: Date | null | undefined) => (date ? formatTimeInZone(date, timeZone) : null);
    return {
      status,
      label: labelOf({ status, ...minutes }, mode),
      out: local(out),
      back: local(back),
      due: local(extra.due),
      outAt: out?.toISOString() ?? null,
      backAt: back?.toISOString() ?? null,
      ...minutes,
      excused: false,
    };
  };

  const chosenFor = (out: Date): LunchWindow => {
    const limit = out.getTime() + earlyTolerance * MINUTE_MS;
    return [...windows].reverse().find((w) => w.start.getTime() <= limit) ?? first;
  };
  /** Return time: fixed in strict mode, the same duration in flexible mode. */
  const dueAfter = (out: Date): Date => {
    const chosen = chosenFor(out);
    return mode === "STRICT"
      ? chosen.end
      : new Date(out.getTime() + (chosen.end.getTime() - chosen.start.getTime()));
  };
  const earlyOf = (out: Date): number => {
    const minutes = mode === "STRICT" ? minutesBetween(out, first.start) : 0;
    return minutes > earlyTolerance ? minutes : 0;
  };

  const lunch = spans
    .flatMap((span, index) => {
      const next = spans[index + 1];
      if (!span.end || !next) return [];
      const overlap = overlapMs(span.end, next.start, windows);
      const away = minutesBetween(span.end, next.start);
      const option = chosenFor(span.end);
      // When in doubt it is not lunch: a wrong accusation is the worst mistake.
      const isLunch =
        within(span.end, ZONE_MINUTES, ZONE_MINUTES) &&
        (overlap >= (away * MINUTE_MS) / 2 ||
          away >= minutesBetween(option.start, option.end) * LUNCH_LIKE_SHARE);
      return isLunch ? [{ out: span.end, back: next.start, next, overlap }] : [];
    })
    .sort((a, b) => b.overlap - a.overlap || a.out.getTime() - b.out.getTime())[0];

  if (lunch) {
    const { out, back, next } = lunch;
    const due = dueAfter(out);
    const nearEnd = shiftEnd.getTime() - INVERTED_NEAR_END_MINUTES * MINUTE_MS;
    const over = minutesBetween(due, back);
    if (!next.end && (back.getTime() >= nearEnd || over > INVERTED_OVER_MINUTES)) {
      return build("REVIEW", out, back, { due });
    }

    const lateMinutes = over > returnTolerance ? over : 0;
    const earlyMinutes = earlyOf(out);
    const status: LunchStatus =
      lateMinutes > 0 && earlyMinutes > 0
        ? "LEFT_EARLY_AND_LATE"
        : lateMinutes > 0
          ? "LATE_RETURN"
          : earlyMinutes > 0
            ? "LEFT_EARLY"
            : "ON_TIME";
    return build(status, out, back, { due, lateMinutes, earlyMinutes });
  }

  const closing = spans[spans.length - 1].end;
  if (!closing) return null;
  const leftBeforeEnd =
    closing.getTime() < shiftEnd.getTime() - params.earlyLeaveToleranceMinutes * MINUTE_MS;
  if (leftBeforeEnd && within(closing, ZONE_MINUTES, ZONE_MINUTES)) {
    const due = dueAfter(closing);
    const extra = { due, earlyMinutes: earlyOf(closing) };
    if (now.getTime() <= due.getTime() + returnTolerance * MINUTE_MS) {
      return build("OUT", closing, null, extra);
    }
    // Outside the lunch times it is an ordinary early exit, already reported as such.
    return within(closing, earlyTolerance, 0)
      ? build("NOT_RETURNED", closing, null, extra)
      : null;
  }

  // Only somebody who was inside during every lunch time skipped the mark.
  const stayedInside = spans.some(
    ({ start, end }) => end && start <= first.start && end >= last.end
  );
  return shift.lunchRequired && stayedInside
    ? build("NOT_MARKED", null, null)
    : null;
}
