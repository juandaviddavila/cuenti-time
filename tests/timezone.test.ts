import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TIMEZONE,
  addDaysToDateKey,
  calendarDateKey,
  calendarDateToLocalDate,
  dateKeyInZone,
  dateKeyRange,
  formatTimeInZone,
  isCalendarDateInRange,
  isValidTimeZone,
  monthRange,
  parseDateParam,
  resolveTimeZone,
  timeZoneOptionLabel,
  toDateTimeLocalInZone,
  todayDateKey,
  weekdayKey,
  zonedDateRange,
  zonedDateTimeToUtc,
  zonedDayRange,
} from "../src/lib/timezone";
import { branchDayClauses, referenceTimeZone } from "../src/lib/branch-day-filter";
import { monthReportRange } from "../src/lib/hr/report-range";
import { employeesAssignedToShift } from "../src/lib/shift-schedule";
import { evaluatePeriod, type AttendanceMark, type EmployeeDayContext, type NoveltyInput } from "../src/lib/hr/day-evaluation";
import type { EmployeeShiftAssignment } from "../src/lib/shift-schedule";
import { decideAttendanceMarkType } from "../src/lib/attendance-window";
import { formatDate, formatDateTime, formatTime } from "../src/lib/utils";

const BOGOTA = "America/Bogota";
const iso = (d: Date) => d.toISOString();

const employee: EmployeeDayContext = {
  id: "1", fullName: "Ana", documentNumber: "100", branchId: "10",
  branchName: "Centro", positionName: null, companyId: "1", timeZone: BOGOTA,
};
const week = {
  mondayStart: "08:00", mondayEnd: "17:00",
  tuesdayStart: "08:00", tuesdayEnd: "17:00",
};
const assignment = (startDate: string, endDate: string | null = null): EmployeeShiftAssignment => ({
  employeeId: "1", shiftId: "5", startDate: new Date(startDate),
  endDate: endDate ? new Date(endDate) : null,
  shift: { id: "5", name: "Day", ...week },
});
const mark = (type: string, at: string): AttendanceMark => ({ employeeId: "1", type, recordedAt: new Date(at) });
function evaluate(
  days: string[], records: AttendanceMark[],
  extra: { novelties?: NoveltyInput[]; assignments?: EmployeeShiftAssignment[]; employees?: EmployeeDayContext[] } = {}
) {
  return evaluatePeriod({
    employees: extra.employees ?? [employee],
    days,
    assignments: extra.assignments ?? [assignment("2026-01-01T05:00:00Z")],
    records,
    novelties: extra.novelties ?? [],
    toleranceByCompany: new Map([["1", 0]]),
    earlyLeaveToleranceByCompany: new Map([["1", 0]]),
  });
}
const novelty = (date: string): NoveltyInput => ({
  employeeId: "1", branchId: null, shiftId: null, date: new Date(date),
  overrideStart: null, overrideEnd: null, reason: null,
  incidentType: { name: "Permiso", countsAsAbsence: true, excusesLate: false, excusesEarlyLeave: false },
});

describe("timezone helper", () => {
  it("validates IANA names and falls back to the default", () => {
    assert.equal(DEFAULT_TIMEZONE, BOGOTA);
    assert.equal(isValidTimeZone("Europe/Madrid"), true);
    assert.equal(isValidTimeZone("UTC"), true);
    for (const bad of ["", "Mars/Base", "+05:00", "-0500", "GMT-5 Bogota"]) {
      assert.equal(isValidTimeZone(bad), false, bad);
    }
    assert.equal(resolveTimeZone("Mars/Base"), BOGOTA);
    assert.equal(resolveTimeZone(null), BOGOTA);
    assert.equal(formatTimeInZone(new Date("2026-05-11T13:15:00Z"), "Mars/Base"), "08:15");
  });

  it("formats instants in the zone", () => {
    const at = new Date("2026-05-11T13:15:00Z");
    assert.equal(formatTimeInZone(at, BOGOTA), "08:15");
    assert.equal(formatTimeInZone(new Date("2026-05-11T05:00:00Z"), BOGOTA), "00:00");
    assert.equal(dateKeyInZone(new Date("2026-05-12T01:00:00Z"), BOGOTA), "2026-05-11");
    assert.equal(todayDateKey(BOGOTA, new Date("2026-05-12T01:00:00Z")), "2026-05-11");
    assert.equal(toDateTimeLocalInZone(at, BOGOTA), "2026-05-11T08:15");
    assert.match(timeZoneOptionLabel(BOGOTA, at), /^\(GMT-05:00\) America\/Bogota$/);
    assert.match(timeZoneOptionLabel("UTC", at), /^\(GMT\+00:00\) UTC$/);
  });

  it("converts wall clock to UTC and day ranges", () => {
    assert.equal(iso(zonedDateTimeToUtc("2026-05-11", "08:00", BOGOTA)), "2026-05-11T13:00:00.000Z");
    const range = zonedDayRange("2026-05-11", BOGOTA);
    assert.equal(iso(range.start), "2026-05-11T05:00:00.000Z");
    assert.equal(iso(range.end), "2026-05-12T04:59:59.999Z");
  });

  it("is DST safe", () => {
    const ny = "America/New_York";
    assert.equal(iso(zonedDateTimeToUtc("2026-03-07", "08:00", ny)), "2026-03-07T13:00:00.000Z");
    assert.equal(iso(zonedDateTimeToUtc("2026-03-09", "08:00", ny)), "2026-03-09T12:00:00.000Z");
    const spring = zonedDayRange("2026-03-08", ny);
    assert.equal(spring.end.getTime() - spring.start.getTime() + 1, 23 * 3_600_000);
    const fall = zonedDayRange("2026-11-01", ny);
    assert.equal(fall.end.getTime() - fall.start.getTime() + 1, 25 * 3_600_000);
    // Skipped wall time moves forward; repeated wall time takes the first one.
    assert.equal(iso(zonedDateTimeToUtc("2026-03-08", "02:30", ny)), "2026-03-08T07:30:00.000Z");
    assert.equal(iso(zonedDateTimeToUtc("2026-11-01", "01:30", ny)), "2026-11-01T05:30:00.000Z");
    // Midnight does not exist on this date in Santiago.
    assert.equal(iso(zonedDayRange("2026-09-06", "America/Santiago").start), "2026-09-06T04:00:00.000Z");
  });

  it("does key arithmetic without a server zone", () => {
    assert.equal(addDaysToDateKey("2026-12-31", 1), "2027-01-01");
    assert.deepEqual(dateKeyRange("2026-02-27", "2026-03-01"), ["2026-02-27", "2026-02-28", "2026-03-01"]);
    assert.deepEqual(dateKeyRange("2026-03-02", "2026-03-01"), []);
    assert.deepEqual(monthRange("2026-02-14"), { from: "2026-02-01", to: "2026-02-28" });
    assert.equal(weekdayKey("2026-05-11"), "monday");
  });

  it("parses date params", () => {
    assert.equal(parseDateParam("2026-05-11", BOGOTA), "2026-05-11");
    assert.equal(parseDateParam("2026-02-30", BOGOTA), "2026-03-02");
    assert.equal(parseDateParam("2026-05-11T00:00:00Z", BOGOTA), "2026-05-11");
    assert.equal(parseDateParam("nope", BOGOTA), null);
  });

  it("keeps the calendar day of calendar-date fields", () => {
    // Web midnight in Bogota, date-only UTC midnight, and web midnight east of UTC.
    assert.equal(calendarDateKey(new Date("2026-05-11T05:00:00Z"), BOGOTA), "2026-05-11");
    assert.equal(calendarDateKey(new Date("2026-05-11T00:00:00Z"), BOGOTA), "2026-05-11");
    assert.equal(calendarDateKey(new Date("2026-05-10T15:00:00Z"), "Asia/Tokyo"), "2026-05-11");
    assert.equal(calendarDateKey(new Date("2026-05-11T05:00:00Z"), "Pacific/Honolulu"), "2026-05-11");
    // A real instant (form default "now") belongs to its day in the zone.
    assert.equal(calendarDateKey(new Date("2026-05-12T01:07:33.120Z"), BOGOTA), "2026-05-11");
    const local = calendarDateToLocalDate(new Date("2026-05-11T00:00:00Z"), BOGOTA);
    assert.deepEqual([local.getFullYear(), local.getMonth(), local.getDate(), local.getHours()], [2026, 4, 11, 0]);
  });
});

describe("HR engine in the branch zone", () => {
  it("shows 13:15Z as 08:15 with 15 late minutes for an 08:00 shift", () => {
    const [row] = evaluate(["2026-05-11"], [mark("CHECK_IN", "2026-05-11T13:15:00Z"), mark("CHECK_OUT", "2026-05-11T22:00:00Z")]);
    assert.equal(row.checkIn, "08:15");
    assert.equal(row.checkOut, "17:00");
    assert.equal(row.lateMinutes, 15);
    assert.equal(row.earlyLeaveMinutes, 0);
    assert.equal(row.dayName, "lunes");
    assert.equal(row.scheduledStart, "08:00");
    assert.equal(row.outcome, "TARDE");
    assert.equal(row.checkInAt, "2026-05-11T13:15:00.000Z");
  });

  it("keeps a 20:00 local mark on the same local day", () => {
    const rows = evaluate(["2026-05-11", "2026-05-12"], [mark("CHECK_IN", "2026-05-11T13:00:00Z"), mark("CHECK_OUT", "2026-05-12T01:00:00Z")]);
    assert.equal(rows[0].checkOut, "20:00");
    assert.equal(rows[0].outcome, "PRESENTE");
    assert.equal(rows[1].checkIn, null);
    assert.equal(rows[1].checkOut, null);
    assert.equal(rows[1].outcome, "AUSENTE");
  });

  it("uses each employee zone, including per-employee days and DST", () => {
    const other: EmployeeDayContext = { ...employee, id: "2", branchId: "20", timeZone: "America/New_York" };
    const result = evaluatePeriod({
      employees: [employee, other],
      days: () => ["2026-03-09"],
      assignments: [assignment("2026-01-01T05:00:00Z"), { ...assignment("2026-01-01T05:00:00Z"), employeeId: "2" }],
      records: [mark("CHECK_IN", "2026-03-09T13:10:00Z"), { ...mark("CHECK_IN", "2026-03-09T12:10:00Z"), employeeId: "2" }],
      novelties: [],
      toleranceByCompany: new Map([["1", 0]]),
    });
    assert.deepEqual(result.map((r) => [r.checkIn, r.lateMinutes]), [["08:10", 10], ["08:10", 10]]);
  });

  it("matches shift assignment and incident calendar dates on their own day", () => {
    for (const stored of ["2026-05-11T05:00:00Z", "2026-05-11T00:00:00Z"]) {
      const rows = evaluate(["2026-05-10", "2026-05-11", "2026-05-12"], [], {
        assignments: [assignment(stored, stored)],
        novelties: [novelty(stored)],
      });
      assert.deepEqual(rows.map((r) => r.outcome), ["SIN_TURNO", "AUSENCIA_JUSTIFICADA", "SIN_TURNO"], stored);
    }
  });
});

describe("shared views and rules", () => {
  it("builds per-branch day filters", () => {
    const branches = [
      { id: 1n, timezone: BOGOTA }, { id: 2n, timezone: "Asia/Tokyo" }, { id: 3n, timezone: "bad" },
    ];
    const clauses = branchDayClauses(branches, (zone) => {
      const today = todayDateKey(zone, new Date("2026-05-11T16:00:00Z"));
      return zonedDateRange(today, today, zone);
    });
    assert.deepEqual(clauses.map((c) => [c.branchId?.in, iso(c.range.gte as Date)]), [
      [[1n, 3n], "2026-05-11T05:00:00.000Z"],
      [[2n], "2026-05-11T15:00:00.000Z"],
    ]);
    const single = branchDayClauses([branches[1]], (zone) => zonedDateRange("2026-05-11", "2026-05-11", zone));
    assert.equal(single.length, 1);
    assert.equal(single[0].branchId, undefined);
    assert.equal(iso(branchDayClauses([], (z) => zonedDateRange("2026-05-11", "2026-05-11", z))[0].range.gte as Date), "2026-05-11T05:00:00.000Z");
    assert.equal(referenceTimeZone(["Asia/Tokyo", "Asia/Tokyo"]), "Asia/Tokyo");
    assert.equal(referenceTimeZone(["Asia/Tokyo", BOGOTA]), BOGOTA);
    assert.equal(referenceTimeZone([]), BOGOTA);
  });

  it("decides the attendance mark by the branch day", () => {
    const now = new Date("2026-05-12T01:00:00Z"); // 20:00 on 05-11 in Bogota
    const last = { type: "CHECK_IN" as const, recordedAt: "2026-05-11T13:00:00Z" };
    assert.deepEqual(decideAttendanceMarkType(last, 10, BOGOTA, now), { type: "CHECK_OUT" });
    assert.deepEqual(decideAttendanceMarkType(last, 10, "Asia/Tokyo", now), { type: "CHECK_IN" });
  });

  it("formats UI values in an explicit zone and keeps the default behaviour", () => {
    const at = "2026-05-11T13:15:00Z";
    assert.match(formatTime(at, BOGOTA), /^08:15/);
    assert.equal(formatDate("2026-05-12T01:00:00Z", BOGOTA), "11/05/2026");
    assert.equal(formatDateTime(at, BOGOTA), `${formatDate(at, BOGOTA)} ${formatTime(at, BOGOTA)}`);
    assert.equal(
      formatTime(at),
      new Date(at).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: true })
    );
  });
});

describe("report requests", () => {
  const now = new Date("2026-06-01T02:00:00Z"); // still May in Bogota

  it("defaults to the current month of each branch zone", () => {
    const result = monthReportRange(null, null, now);
    assert.ok("range" in result);
    assert.deepEqual(result.range(BOGOTA), { from: "2026-05-01", to: "2026-05-31" });
    assert.deepEqual(result.range("Asia/Tokyo"), { from: "2026-06-01", to: "2026-06-30" });
  });

  it("rejects invalid and reversed ranges", () => {
    assert.deepEqual(monthReportRange("nope", null, now), { error: "invalid" });
    assert.deepEqual(monthReportRange("2026-05-02", "2026-05-01", now), { error: "reversed" });
  });

  it("matches calendar values on their day for date filters", () => {
    for (const stored of ["2026-05-11T05:00:00Z", "2026-05-11T00:00:00Z"]) {
      assert.equal(isCalendarDateInRange(new Date(stored), BOGOTA, "2026-05-11", "2026-05-11"), true, stored);
      assert.equal(isCalendarDateInRange(new Date(stored), BOGOTA, "2026-05-12", null), false, stored);
    }
  });
});

describe("shift filter eligibility", () => {
  const assignment = (employeeId: string, from: string, to: string | null) => ({
    employeeId,
    shiftId: "5",
    startDate: new Date(`${from}T05:00:00Z`),
    endDate: to ? new Date(`${to}T05:00:00Z`) : null,
  });

  it("keeps only employees assigned to the shift inside the report days", () => {
    const eligible = employeesAssignedToShift(
      [
        assignment("1", "2026-05-01", null),
        assignment("2", "2026-05-13", null),
        assignment("3", "2026-05-01", "2026-05-10"),
        assignment("4", "2026-05-01", "2026-05-11"),
      ],
      "5",
      () => ({ range: { from: "2026-05-11", to: "2026-05-11" }, timeZone: "America/Bogota" })
    );
    assert.deepEqual(Array.from(eligible).sort(), ["1", "4"]);
  });
});
