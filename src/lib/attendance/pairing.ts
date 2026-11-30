/**
 * The only place where attendance marks are paired into sessions. Capture
 * rules, the weekly report, the HR engine and the "present now" views all use
 * it. Pure module: safe for the server, the browser and the MCP.
 *
 * It never creates, closes or edits marks; what cannot be paired is reported.
 */

/** Longest session the product accepts (not a legal limit). */
export const MAX_SESSION_MINUTES = 16 * 60;

/** Sessions separated by this much or less belong to the same workday. */
export const WORKDAY_GAP_MINUTES = 2 * 60;

const MINUTE_MS = 60_000;

export interface PairingMark {
  id?: string;
  type: string;
  recordedAt: Date;
  /** Missing means valid. */
  validationStatus?: string | null;
  /** Set only when a person explicitly accepts a mark that failed validation. */
  validatedAt?: Date | string | null;
  annulledAt?: Date | string | null;
}

export interface Session<M extends PairingMark> {
  checkIn: M;
  checkOut: M;
  /** Instants truncated to the minute. */
  start: Date;
  end: Date;
  minutes: number;
}

export type PairingIssueKind =
  | "MISSING_OUT"
  | "IN_PROGRESS"
  | "MISSING_IN"
  | "IMPOSSIBLE"
  | "REPEATED_ENTRY"
  | "INVALID_MARK";

export interface PairingIssue<M extends PairingMark> {
  kind: PairingIssueKind;
  /** For `IMPOSSIBLE`: the entry first, then the exit. */
  marks: M[];
}

export interface PairingResult<M extends PairingMark> {
  sessions: Session<M>[];
  issues: PairingIssue<M>[];
  /** Entry still waiting for its exit after the last mark. */
  unclosed: { mark: M; expired: boolean } | null;
}

/**
 * Only marks that passed validation, or were explicitly accepted by a person,
 * compute; annulled ones never do. Editing a mark is not accepting it.
 */
export function isComputableMark(
  mark: Pick<PairingMark, "validationStatus" | "validatedAt" | "annulledAt">
): boolean {
  if (mark.annulledAt) return false;
  return (mark.validationStatus ?? "SUCCESS") === "SUCCESS" || Boolean(mark.validatedAt);
}

export function truncateToMinute(date: Date): Date {
  return new Date(Math.floor(date.getTime() / MINUTE_MS) * MINUTE_MS);
}

/** Whole minutes between two instants, ignoring seconds. */
export function minutesBetween(from: Date, to: Date): number {
  return (truncateToMinute(to).getTime() - truncateToMinute(from).getTime()) / MINUTE_MS;
}

function compareMarks(a: PairingMark, b: PairingMark): number {
  const byTime = a.recordedAt.getTime() - b.recordedAt.getTime();
  if (byTime !== 0) return byTime;
  const left = a.id ?? "";
  const right = b.id ?? "";
  // Numeric order for decimal ids without converting them.
  return left.length - right.length || left.localeCompare(right);
}

export function sortMarks<M extends PairingMark>(marks: readonly M[]): M[] {
  return [...marks].sort(compareMarks);
}

/** Pairs the marks of ONE employee. */
export function pairSessions<M extends PairingMark>(
  marks: readonly M[],
  now: Date
): PairingResult<M> {
  const sessions: Session<M>[] = [];
  const issues: PairingIssue<M>[] = [];
  let open: M | null = null;

  for (const mark of sortMarks(marks)) {
    if (mark.annulledAt) continue;
    if (!isComputableMark(mark)) {
      issues.push({ kind: "INVALID_MARK", marks: [mark] });
      continue;
    }
    if (mark.type === "CHECK_IN") {
      if (open && minutesBetween(open.recordedAt, mark.recordedAt) <= MAX_SESSION_MINUTES) {
        // The first entry is the one that pairs.
        issues.push({ kind: "REPEATED_ENTRY", marks: [mark] });
      } else {
        if (open) issues.push({ kind: "MISSING_OUT", marks: [open] });
        open = mark;
      }
      continue;
    }
    if (!open) {
      issues.push({ kind: "MISSING_IN", marks: [mark] });
      continue;
    }
    const minutes = minutesBetween(open.recordedAt, mark.recordedAt);
    if (minutes <= 0 || minutes > MAX_SESSION_MINUTES) {
      issues.push({ kind: "IMPOSSIBLE", marks: [open, mark] });
    } else {
      sessions.push({
        checkIn: open,
        checkOut: mark,
        start: truncateToMinute(open.recordedAt),
        end: truncateToMinute(mark.recordedAt),
        minutes,
      });
    }
    open = null;
  }

  let unclosed: PairingResult<M>["unclosed"] = null;
  if (open) {
    const expired = minutesBetween(open.recordedAt, now) > MAX_SESSION_MINUTES;
    issues.push({ kind: expired ? "MISSING_OUT" : "IN_PROGRESS", marks: [open] });
    unclosed = { mark: open, expired };
  }

  return { sessions, issues, unclosed };
}

/**
 * The entry left without exit by the marks up to `asOf`. `expired` means it can
 * no longer be closed.
 */
export function unclosedEntry<M extends PairingMark>(
  marks: readonly M[],
  asOf: Date
): { mark: M; expired: boolean } | null {
  const earlier = marks.filter((m) => m.recordedAt.getTime() <= asOf.getTime());
  return pairSessions(earlier, asOf).unclosed;
}

/** The entry a check-out made at `asOf` would close. */
export function openEntry<M extends PairingMark>(marks: readonly M[], asOf: Date): M | null {
  const unclosed = unclosedEntry(marks, asOf);
  return unclosed && !unclosed.expired ? unclosed.mark : null;
}

/** Groups chronological sessions into workdays (rule without shifts). */
export function groupWorkdays<M extends PairingMark>(
  sessions: readonly Session<M>[]
): Session<M>[][] {
  const workdays: Session<M>[][] = [];
  for (const session of sessions) {
    const current = workdays[workdays.length - 1];
    if (
      current &&
      minutesBetween(current[current.length - 1].end, session.start) <= WORKDAY_GAP_MINUTES
    ) {
      current.push(session);
    } else {
      workdays.push([session]);
    }
  }
  return workdays;
}
