import type { ShiftLunchFields } from "@/lib/attendance/lunch";
import {
  addDaysToDateKey,
  calendarDateKey,
  weekdayKey,
  zonedDateTimeToUtc,
  dateKeyInZone,
} from "@/lib/timezone";

const DAY_START_FIELDS = {
  monday: "mondayStart",
  tuesday: "tuesdayStart",
  wednesday: "wednesdayStart",
  thursday: "thursdayStart",
  friday: "fridayStart",
  saturday: "saturdayStart",
  sunday: "sundayStart",
} as const;

const DAY_END_FIELDS = {
  monday: "mondayEnd",
  tuesday: "tuesdayEnd",
  wednesday: "wednesdayEnd",
  thursday: "thursdayEnd",
  friday: "fridayEnd",
  saturday: "saturdayEnd",
  sunday: "sundayEnd",
} as const;

export type ShiftDayKey = keyof typeof DAY_START_FIELDS;

export interface ShiftScheduleLike extends ShiftLunchFields {
  mondayStart?: string | null;
  mondayEnd?: string | null;
  tuesdayStart?: string | null;
  tuesdayEnd?: string | null;
  wednesdayStart?: string | null;
  wednesdayEnd?: string | null;
  thursdayStart?: string | null;
  thursdayEnd?: string | null;
  fridayStart?: string | null;
  fridayEnd?: string | null;
  saturdayStart?: string | null;
  saturdayEnd?: string | null;
  sundayStart?: string | null;
  sundayEnd?: string | null;
  active?: boolean;
}

const TIME_RE = /^\d{2}:\d{2}$/;

export function getShiftStartTime(
  shift: ShiftScheduleLike,
  dateKey: string
): string | null {
  if (shift.active === false) return null;
  const field = DAY_START_FIELDS[weekdayKey(dateKey)];
  const start = shift[field];
  return start && TIME_RE.test(start) ? start : null;
}

export function getShiftEndTime(
  shift: ShiftScheduleLike,
  dateKey: string
): string | null {
  if (shift.active === false) return null;
  const field = DAY_END_FIELDS[weekdayKey(dateKey)];
  const end = shift[field];
  return end && TIME_RE.test(end) ? end : null;
}

/** UTC instant of "HH:mm" on the zone day that contains `date`. */
export function combineDateAndTime(date: Date, time: string, timeZone: string): Date {
  return zonedDateTimeToUtc(dateKeyInZone(date, timeZone), time, timeZone);
}

export function isLateArrival(
  recordedAt: Date,
  scheduledStart: string,
  toleranceMinutes: number,
  timeZone: string
): boolean {
  return minutesLate(recordedAt, scheduledStart, toleranceMinutes, timeZone) > 0;
}

/** Minutos de atraso después de start + tolerancia. 0 si puntual o temprano. */
export function minutesLate(
  recordedAt: Date,
  scheduledStart: string,
  toleranceMinutes: number,
  timeZone: string,
  /** Day the shift starts; defaults to the day of the mark. */
  workDate: string = dateKeyInZone(recordedAt, timeZone)
): number {
  const deadline = new Date(
    zonedDateTimeToUtc(workDate, scheduledStart, timeZone).getTime() +
      toleranceMinutes * 60_000
  );
  if (recordedAt <= deadline) return 0;
  return Math.round((recordedAt.getTime() - deadline.getTime()) / 60_000);
}

/**
 * Minutos de salida anticipada antes de (fin − tolerancia).
 * 0 si salió dentro de la ventana permitida o después del fin.
 */
export function minutesEarlyLeave(
  recordedAt: Date,
  scheduledEnd: string,
  toleranceMinutes: number,
  timeZone: string,
  /** Anchor of a shift that may end on the following day. */
  shiftDay: { workDate: string; scheduledStart: string | null } = {
    workDate: dateKeyInZone(recordedAt, timeZone),
    scheduledStart: null,
  }
): number {
  const { workDate, scheduledStart } = shiftDay;
  const endDate =
    scheduledStart && scheduledEnd <= scheduledStart
      ? addDaysToDateKey(workDate, 1)
      : workDate;
  const earliestAllowed = new Date(
    zonedDateTimeToUtc(endDate, scheduledEnd, timeZone).getTime() -
      toleranceMinutes * 60_000
  );
  if (recordedAt >= earliestAllowed) return 0;
  return Math.round(
    (earliestAllowed.getTime() - recordedAt.getTime()) / 60_000
  );
}

export interface EmployeeShiftAssignment {
  employeeId: string;
  startDate: Date;
  endDate?: Date | null;
  shiftId?: string;
  shift: ShiftScheduleLike & { id?: string; name?: string };
}

/** El turno vigente es el más reciente cuya asignación cubre la fecha. */
export function pickActiveShiftForDate(
  assignments: EmployeeShiftAssignment[],
  employeeId: string,
  dateKey: string,
  timeZone: string
): EmployeeShiftAssignment | null {
  const active = assignments
    .filter((a) => {
      if (a.employeeId !== employeeId) return false;
      if (calendarDateKey(a.startDate, timeZone) > dateKey) return false;
      return !a.endDate || calendarDateKey(a.endDate, timeZone) >= dateKey;
    })
    .sort((a, b) => b.startDate.getTime() - a.startDate.getTime());

  return active[0] ?? null;
}

/** Compatibilidad con dashboard: turno más reciente ya empezado (sin filtrar endDate). */
export function pickActiveShift(
  assignments: EmployeeShiftAssignment[],
  employeeId: string
): ShiftScheduleLike | null {
  const active = assignments
    .filter((a) => a.employeeId === employeeId)
    .sort((a, b) => b.startDate.getTime() - a.startDate.getTime());
  return active[0]?.shift ?? null;
}

/**
 * Employees holding `shiftId` on at least one of their report days. Assignment
 * dates are calendar dates, so they are compared as day keys in the employee's
 * branch zone. Narrows the deliberately padded database query.
 */
export function employeesAssignedToShift(
  assignments: ReadonlyArray<{
    employeeId: string;
    shiftId?: string;
    startDate: Date;
    endDate?: Date | null;
  }>,
  shiftId: string,
  contextOf: (employeeId: string) => {
    range: { from: string; to: string };
    timeZone: string;
  }
): Set<string> {
  const eligible = new Set<string>();
  for (const assignment of assignments) {
    if (assignment.shiftId !== shiftId) continue;
    const { range, timeZone } = contextOf(assignment.employeeId);
    if (calendarDateKey(assignment.startDate, timeZone) > range.to) continue;
    if (
      assignment.endDate &&
      calendarDateKey(assignment.endDate, timeZone) < range.from
    ) {
      continue;
    }
    eligible.add(assignment.employeeId);
  }
  return eligible;
}
