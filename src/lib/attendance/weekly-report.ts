/**
 * "Horas trabajadas de la semana": worked time and what is still pending. Pure
 * module; the screen and the Excel file are built from this single result.
 */
import {
  groupWorkdays,
  isComputableMark,
  pairSessions,
  sortMarks,
  type PairingIssue,
  type PairingIssueKind,
  type PairingMark,
} from "@/lib/attendance/pairing";
import {
  addDaysToDateKey,
  dateKeyInZone,
  dateKeyRange,
  formatDateTimeInZone,
  formatTimeInZone,
  weekdayKey,
} from "@/lib/timezone";

export type WeeklyStatus = "INCOMPLETE" | "REVIEW" | "IN_PROGRESS" | "COMPLETE";

export const WEEKLY_STATUSES: readonly WeeklyStatus[] = [
  "INCOMPLETE",
  "REVIEW",
  "IN_PROGRESS",
  "COMPLETE",
];

export const WEEKLY_STATUS_LABELS: Record<WeeklyStatus, { label: string; help: string }> = {
  INCOMPLETE: { label: "Incompleto", help: "Faltan marcas. Los totales pueden cambiar." },
  REVIEW: { label: "Revisar regla", help: "Un caso necesita decisión de una persona." },
  IN_PROGRESS: { label: "En curso", help: "Hay un turno que todavía no termina." },
  COMPLETE: { label: "Completo", help: "No hay marcas pendientes." },
};

export const MARK_TYPE_LABELS: Record<string, string> = {
  CHECK_IN: "Entrada",
  CHECK_OUT: "Salida",
};

export const VALIDATION_STATUS_LABELS: Record<string, string> = {
  SUCCESS: "Exitoso",
  FAILED: "Fallido",
  LOW_CONFIDENCE: "Baja confianza",
  LIVENESS_FAILED: "Vida no detectada",
  SPOOFING_DETECTED: "Fraude detectado",
  FACE_NOT_FOUND: "Sin rostro",
  MULTIPLE_FACES: "Múltiples rostros",
};

/** Shown before a person makes a rejected mark count. */
export function acceptanceWarning(validationStatus: string): string {
  const why = VALIDATION_STATUS_LABELS[validationStatus] ?? "Sin validar";
  return `Atención: esta marca no pasó la validación (${why.toLowerCase()}). Si la cuenta, se sumará en las horas trabajadas. Hágalo solo si confirmó con un soporte que es real. Quedará registrado su nombre, la fecha, el motivo y el estado anterior.`;
}

export const CORRECTION_ACTION_LABELS = {
  ADD: "Agregada",
  EDIT: "Editada",
  VALIDATE: "Aceptada para sumar",
  ANNUL: "Anulada",
} as const;

export interface WeeklyEmployeeInput {
  id: string;
  companyId?: string;
  name: string;
  documentNumber: string;
  branchId: string;
  branchName: string;
  active: boolean;
  timeZone: string;
}

export interface WeeklyMarkInput extends PairingMark {
  id: string;
  employeeId: string;
  /** Branch where the mark was made; its zone defines the local day. */
  branchId: string;
  branchName: string;
  timeZone: string;
  isManual: boolean;
  canCorrect?: boolean;
}

export interface WeeklyCorrectionInput {
  id: string;
  markId: string;
  action: keyof typeof CORRECTION_ACTION_LABELS;
  authorName: string;
  createdAt: Date;
  reason: string;
  previousType: string | null;
  previousRecordedAt: Date | null;
  previousValidationStatus: string | null;
}

export interface ReportMarkHistory {
  action: keyof typeof CORRECTION_ACTION_LABELS;
  authorName: string;
  atLocal: string;
  reason: string;
  previousType: string | null;
  previousLocal: string | null;
  previousValidationStatus: string | null;
}

/** COUNTED adds time; PENDING waits for a fix; REJECTED failed validation. */
export type ReportMarkState = "COUNTED" | "PENDING" | "REJECTED" | "ANNULLED";

export interface ReportMark {
  id: string;
  type: string;
  recordedAt: string;
  localDate: string;
  localTime: string;
  timeZone: string;
  branchId: string;
  branchName: string;
  state: ReportMarkState;
  validationStatus: string;
  isManual: boolean;
  canCorrect: boolean;
  history: ReportMarkHistory[];
}

export interface ReportAlert {
  kind: PairingIssueKind;
  date: string;
  markId: string;
  /** The week cannot be complete until this is solved. */
  pending: boolean;
  message: string;
}

export interface ReportSession {
  startLocal: string;
  endLocal: string;
  /** The exit happens on a later calendar day than the workday. */
  endsLaterDay: boolean;
  minutes: number;
}

export interface ReportDay {
  date: string;
  workedMinutes: number;
  sessions: ReportSession[];
  marks: ReportMark[];
  alerts: ReportAlert[];
}

export interface WeeklyRow {
  employeeId: string;
  companyId: string;
  name: string;
  documentNumber: string;
  branchId: string;
  branchName: string;
  active: boolean;
  /** Home branch plus every branch with marks in the week. */
  branchIds: string[];
  markBranchNames: string[];
  otherBranch: boolean;
  status: WeeklyStatus;
  workedMinutes: number;
  pendingCount: number;
  days: ReportDay[];
  alerts: ReportAlert[];
}

export interface WeeklyReport {
  weekStart: string;
  weekEnd: string;
  rows: WeeklyRow[];
}

export interface WeeklyTotals {
  employees: number;
  workedMinutes: number;
  incompleteEmployees: number;
  pendingCount: number;
}

/** Monday of the week containing the day. */
export function weekStartKey(dateKey: string): string {
  const sinceMonday = [
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  ].indexOf(weekdayKey(dateKey));
  return addDaysToDateKey(dateKey, -sinceMonday);
}

export function lastCompleteWeekStart(today: string): string {
  return addDaysToDateKey(weekStartKey(today), -7);
}

export function formatDuration(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

const PENDING_KINDS: readonly PairingIssueKind[] = ["MISSING_OUT", "MISSING_IN", "IMPOSSIBLE"];

const localDate = (mark: WeeklyMarkInput) => dateKeyInZone(mark.recordedAt, mark.timeZone);
const localTime = (mark: WeeklyMarkInput) => formatTimeInZone(mark.recordedAt, mark.timeZone);

function alertMessage({ kind, marks }: PairingIssue<WeeklyMarkInput>): string {
  const [first, second] = marks;
  const time = localTime(first);
  switch (kind) {
    case "MISSING_OUT":
      return `Falta la salida de la entrada de las ${time}. Confirme la hora real y agregue la salida; ese tiempo no se suma.`;
    case "IN_PROGRESS":
      return `Turno en curso desde las ${time}. Se sumará cuando se marque la salida.`;
    case "MISSING_IN":
      return `Hay una salida a las ${time} sin entrada. Agregue la entrada o anule la marca.`;
    case "IMPOSSIBLE":
      return `La entrada del ${formatDateTimeInZone(first.recordedAt, first.timeZone)} y la salida del ${formatDateTimeInZone(second.recordedAt, second.timeZone)} suman más de 16 horas o no tienen duración. Revise ambas y corrija o anule la que esté mal.`;
    case "REPEATED_ENTRY":
      return `Entrada repetida a las ${time}. Se usa la primera. Si sobra, anúlela; si antes faltó una salida, agréguela.`;
    case "INVALID_MARK": {
      const label = MARK_TYPE_LABELS[first.type].toLowerCase();
      const why = VALIDATION_STATUS_LABELS[first.validationStatus ?? ""] ?? "Sin validar";
      return `La ${label} de las ${time} no pasó la validación (${why.toLowerCase()}) y no se suma. Si confirmó que es real, use Corregir y marque "Contar esta marca en las horas"; si no, anúlela.`;
    }
  }
}

function toHistory(
  corrections: readonly WeeklyCorrectionInput[],
  timeZone: string
): ReportMarkHistory[] {
  return [...corrections]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((c) => ({
      action: c.action,
      authorName: c.authorName,
      atLocal: formatDateTimeInZone(c.createdAt, timeZone),
      reason: c.reason,
      previousType: c.previousType,
      previousLocal: c.previousRecordedAt
        ? formatDateTimeInZone(c.previousRecordedAt, timeZone)
        : null,
      previousValidationStatus: c.previousValidationStatus,
    }));
}

function rowStatus(alerts: ReportAlert[]): WeeklyStatus {
  if (alerts.some((a) => a.pending)) return "INCOMPLETE";
  if (alerts.some((a) => a.kind !== "IN_PROGRESS")) return "REVIEW";
  return alerts.length > 0 ? "IN_PROGRESS" : "COMPLETE";
}

function buildRow(
  employee: WeeklyEmployeeInput,
  marks: WeeklyMarkInput[],
  historyByMark: Map<string, WeeklyCorrectionInput[]>,
  dates: string[],
  now: Date
): WeeklyRow {
  const days = new Map<string, ReportDay>(
    dates.map((date) => [date, { date, workedMinutes: 0, sessions: [], marks: [], alerts: [] }])
  );
  const placed = new Set<WeeklyMarkInput>();
  const weekMarks: WeeklyMarkInput[] = [];
  const place = (date: string, mark: WeeklyMarkInput, state: ReportMarkState) => {
    placed.add(mark);
    const day = days.get(date);
    if (!day) return;
    weekMarks.push(mark);
    day.marks.push({
      id: mark.id,
      type: mark.type,
      recordedAt: mark.recordedAt.toISOString(),
      localDate: localDate(mark),
      localTime: localTime(mark),
      timeZone: mark.timeZone,
      branchId: mark.branchId,
      branchName: mark.branchName,
      state,
      validationStatus: mark.validationStatus ?? "SUCCESS",
      isManual: mark.isManual,
      canCorrect: Boolean(mark.canCorrect) && state !== "ANNULLED",
      history: toHistory(historyByMark.get(mark.id) ?? [], mark.timeZone),
    });
  };

  const { sessions, issues } = pairSessions(marks, now);

  // A workday belongs to the day it starts, even when it ends the next one.
  for (const workday of groupWorkdays(sessions)) {
    const date = localDate(workday[0].checkIn);
    for (const session of workday) {
      place(date, session.checkIn, "COUNTED");
      place(date, session.checkOut, "COUNTED");
      const day = days.get(date);
      if (!day) continue;
      day.workedMinutes += session.minutes;
      day.sessions.push({
        startLocal: localTime(session.checkIn),
        endLocal: localTime(session.checkOut),
        endsLaterDay: localDate(session.checkOut) > date,
        minutes: session.minutes,
      });
    }
  }

  const alerts: ReportAlert[] = [];
  // Unlike a session, an unpaired mark stays on its own day: a pair that cannot
  // be paired may span weeks, and none of its marks can drop out of sight.
  for (const issue of issues) {
    const flagged = new Map<string, ReportAlert>();
    for (const mark of issue.marks) {
      const date = localDate(mark);
      place(date, mark, isComputableMark(mark) ? "PENDING" : "REJECTED");
      const day = days.get(date);
      if (!day || flagged.has(date)) continue;
      const alert: ReportAlert = {
        kind: issue.kind,
        date,
        markId: mark.id,
        pending: PENDING_KINDS.includes(issue.kind),
        message: alertMessage(issue),
      };
      day.alerts.push(alert);
      flagged.set(date, alert);
    }
    // The week counts the problem once, even when it touches two of its days.
    const first = Array.from(flagged.values())[0];
    if (first) alerts.push(first);
  }

  for (const mark of marks) {
    if (!placed.has(mark)) place(localDate(mark), mark, "ANNULLED");
  }

  const orderedDays = dates.map((date) => {
    const day = days.get(date) as ReportDay;
    day.marks.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    return day;
  });
  alerts.sort((a, b) => a.date.localeCompare(b.date));

  const markBranches = new Map(sortMarks(weekMarks).map((m) => [m.branchId, m.branchName]));
  const otherBranch = Array.from(markBranches.keys()).some((id) => id !== employee.branchId);

  return {
    employeeId: employee.id,
    companyId: employee.companyId ?? "",
    name: employee.name,
    documentNumber: employee.documentNumber,
    branchId: employee.branchId,
    branchName: employee.branchName,
    active: employee.active,
    branchIds: Array.from(new Set([employee.branchId, ...Array.from(markBranches.keys())])),
    markBranchNames: Array.from(markBranches.values()),
    otherBranch,
    status: rowStatus(alerts),
    workedMinutes: orderedDays.reduce((total, day) => total + day.workedMinutes, 0),
    pendingCount: alerts.filter((a) => a.pending).length,
    days: orderedDays,
    alerts,
  };
}

/**
 * `marks` must include those of the days around the week, so that sessions
 * crossing its edges can be paired.
 */
export function buildWeeklyReport(params: {
  weekStart: string;
  now: Date;
  employees: readonly WeeklyEmployeeInput[];
  marks: readonly WeeklyMarkInput[];
  corrections: readonly WeeklyCorrectionInput[];
}): WeeklyReport {
  const { weekStart, now } = params;
  const weekEnd = addDaysToDateKey(weekStart, 6);
  const dates = dateKeyRange(weekStart, weekEnd);

  const group = <T>(items: readonly T[], keyOf: (item: T) => string) => {
    const groups = new Map<string, T[]>();
    for (const item of items) {
      const list = groups.get(keyOf(item));
      if (list) list.push(item);
      else groups.set(keyOf(item), [item]);
    }
    return groups;
  };
  const marksByEmployee = group(params.marks, (m) => m.employeeId);
  const historyByMark = group(params.corrections, (c) => c.markId);

  const rows = params.employees
    .map((employee) =>
      buildRow(employee, marksByEmployee.get(employee.id) ?? [], historyByMark, dates, now)
    )
    // Former employees only when the week has something of theirs.
    .filter((row) => row.active || row.days.some((day) => day.marks.length > 0))
    .sort(
      (a, b) =>
        Number(b.status === "INCOMPLETE") - Number(a.status === "INCOMPLETE") ||
        a.name.localeCompare(b.name, "es")
    );

  return { weekStart, weekEnd, rows };
}

/** Filters choose rows; they never cut an employee's hours. */
export function filterWeeklyRows(
  rows: readonly WeeklyRow[],
  filters: { branchId?: string; employeeId?: string; status?: WeeklyStatus }
): WeeklyRow[] {
  return rows.filter(
    (row) =>
      (!filters.branchId || row.branchIds.includes(filters.branchId)) &&
      (!filters.employeeId || row.employeeId === filters.employeeId) &&
      (!filters.status || row.status === filters.status)
  );
}

export function weeklyTotals(rows: readonly WeeklyRow[]): WeeklyTotals {
  return rows.reduce<WeeklyTotals>(
    (totals, row) => ({
      employees: totals.employees + 1,
      workedMinutes: totals.workedMinutes + row.workedMinutes,
      incompleteEmployees: totals.incompleteEmployees + (row.status === "INCOMPLETE" ? 1 : 0),
      pendingCount: totals.pendingCount + row.pendingCount,
    }),
    { employees: 0, workedMinutes: 0, incompleteEmployees: 0, pendingCount: 0 }
  );
}

/** Fixed notice: editing marks changes past weeks, so nothing is final. */
export function preliminaryNotice(calculatedAtLocal: string): string {
  return `Informe preliminar, recalculado el ${calculatedAtLocal}. Clasificación informativa; no es liquidación ni concepto legal.`;
}
