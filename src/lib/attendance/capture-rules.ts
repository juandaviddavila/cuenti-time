/** Rules deciding whether a new or corrected mark can be stored. */
import {
  MAX_SESSION_MINUTES,
  isComputableMark,
  openEntry,
  pairSessions,
  sortMarks,
  type PairingIssueKind,
  type PairingMark,
} from "@/lib/attendance/pairing";

/** Tolerated difference between the client and server clocks. */
export const CLOCK_SKEW_MINUTES = 5;

const MINUTE_MS = 60_000;

export interface MarkChange {
  /** Id of the edited mark, or any unused id for a new one. */
  id: string;
  type: string;
  recordedAt: Date;
}

function isOpenKind(kind: PairingIssueKind): boolean {
  return kind === "IN_PROGRESS" || kind === "MISSING_OUT";
}

function explain(kind: PairingIssueKind): string {
  switch (kind) {
    case "REPEATED_ENTRY":
      return "Se solapa: quedarían dos entradas seguidas porque ya hay una entrada abierta o una jornada en ese horario.";
    case "MISSING_IN":
      return "Se solapa o está incompleta: quedaría una salida sin entrada. Si falta la entrada, agréguela primero.";
    case "IMPOSSIBLE":
      return `La jornada quedaría sin duración o de más de ${MAX_SESSION_MINUTES / 60} horas.`;
    default:
      return "Se solapa: una jornada ya completa quedaría sin salida.";
  }
}

/**
 * Checks a mark against everything around it. It is rejected when it, or a mark
 * that was fine before, would be left unpaired. Returns the reason in Spanish.
 */
export function checkCorrection(params: {
  marks: readonly PairingMark[];
  change: MarkChange;
  now: Date;
}): string | null {
  const { marks, change, now } = params;
  if (change.recordedAt.getTime() > now.getTime()) {
    return "No se permiten horas futuras.";
  }

  const others = marks.filter((m) => m.id !== change.id);
  const before = pairSessions(marks, now);
  const alreadyPending = new Set(
    before.issues
      .filter((issue) => issue.kind !== "INVALID_MARK")
      .flatMap((issue) => issue.marks.map((m) => m.id))
  );
  const after = pairSessions<PairingMark>([...others, { ...change, validationStatus: "SUCCESS" }], now);

  // The changed mark first: its problem explains the rejection best.
  const problems = after.issues
    .filter((issue) => issue.kind !== "INVALID_MARK")
    .flatMap((issue) => issue.marks.map((mark) => ({ mark, kind: issue.kind })))
    .sort((a, b) => Number(b.mark.id === change.id) - Number(a.mark.id === change.id));

  for (const { mark, kind } of problems) {
    if (mark.id === change.id) {
      // An entry may stay open until its exit is added.
      if (change.type === "CHECK_IN" && isOpenKind(kind)) continue;
      return explain(kind);
    }
    if (!alreadyPending.has(mark.id)) return explain(kind);
  }
  return null;
}

export type CaptureRejection =
  | { code: "DUPLICATE" | "NO_OPEN_ENTRY" | "FUTURE" }
  | { code: "CONFLICT"; reason: string };

/**
 * Rules for a captured mark (panel, kiosk and API v1), also when it carries a
 * past time: it is checked against the previous and the following mark.
 */
export function checkCapture(params: {
  marks: readonly PairingMark[];
  candidate: { type: string; recordedAt: Date };
  windowMinutes: number;
  now: Date;
}): CaptureRejection | null {
  const { candidate, windowMinutes, now } = params;
  const at = candidate.recordedAt.getTime();
  if (at > now.getTime() + CLOCK_SKEW_MINUTES * MINUTE_MS) return { code: "FUTURE" };

  const marks = sortMarks(params.marks.filter(isComputableMark));
  const previous = [...marks].reverse().find((m) => m.recordedAt.getTime() <= at);
  const next = marks.find((m) => m.recordedAt.getTime() > at);

  const duplicated = [previous, next].some(
    (neighbour) =>
      neighbour?.type === candidate.type &&
      Math.abs(at - neighbour.recordedAt.getTime()) < windowMinutes * MINUTE_MS
  );
  if (duplicated) return { code: "DUPLICATE" };

  if (candidate.type === "CHECK_OUT" && !openEntry(marks, candidate.recordedAt)) {
    return { code: "NO_OPEN_ENTRY" };
  }

  // In real time a repeated entry is accepted and flagged; a backdated mark
  // must not disturb what comes after it.
  if (!next) return null;
  const reason = checkCorrection({
    marks,
    change: { id: "candidate", ...candidate },
    now: new Date(Math.max(now.getTime(), at)),
  });
  return reason ? { code: "CONFLICT", reason } : null;
}
