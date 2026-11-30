import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluatePeriod, type AttendanceMark } from "../src/lib/hr/day-evaluation";
import type { EmployeeShiftAssignment } from "../src/lib/shift-schedule";
import { BOGOTA, at } from "./helpers/marks";

const shift = (start: string, end: string): EmployeeShiftAssignment => ({
  employeeId: "1", shiftId: "1", startDate: new Date("2026-01-01T05:00:00Z"),
  shift: { tuesdayStart: start, tuesdayEnd: end, wednesdayStart: start, wednesdayEnd: end },
});
const evaluate = (assignment: EmployeeShiftAssignment, marks: [string, string, string?][]) =>
  evaluatePeriod({
    employees: [{ id: "1", fullName: "Ana", documentNumber: "1", branchId: "10", branchName: "Centro", positionName: null, companyId: "1", timeZone: BOGOTA }],
    days: ["2026-11-17", "2026-11-18"],
    assignments: [assignment],
    records: marks.map(([type, local, validationStatus]) => ({
      employeeId: "1", type, recordedAt: at(local), validationStatus,
    })) as AttendanceMark[],
    novelties: [],
    toleranceByCompany: new Map([["1", 0]]),
    earlyLeaveToleranceByCompany: new Map([["1", 0]]),
  });

describe("HR engine with the shared pairing", () => {
  it("reports no false late arrival or early leave for a night shift", () => {
    const [first] = evaluate(shift("22:00", "06:00"), [
      ["CHECK_IN", "2026-11-17 22:00"], ["CHECK_OUT", "2026-11-18 06:00"],
    ]);
    assert.deepEqual(
      [first.checkIn, first.checkOut, first.lateMinutes, first.earlyLeaveMinutes, first.outcome],
      ["22:00", "06:00", 0, 0, "PRESENTE"]
    );
  });

  it("measures a real early leave on a night shift and does not reuse the check-out", () => {
    const [first, second] = evaluate(shift("22:00", "06:00"), [
      ["CHECK_IN", "2026-11-17 22:10"], ["CHECK_OUT", "2026-11-18 05:00"],
    ]);
    assert.deepEqual([first.lateMinutes, first.earlyLeaveMinutes], [10, 60]);
    assert.deepEqual([second.checkIn, second.checkOut, second.outcome], [null, null, "AUSENTE"]);
  });

  it("anchors a day shift on its work date when the check-out is after midnight", () => {
    const [first] = evaluate(shift("14:00", "22:00"), [
      ["CHECK_IN", "2026-11-17 14:00"], ["CHECK_OUT", "2026-11-18 01:00"],
    ]);
    assert.deepEqual([first.checkOut, first.earlyLeaveMinutes, first.outcome], ["01:00", 0, "PRESENTE"]);
  });

  it("uses the first entry and last exit around a marked break", () => {
    const [first] = evaluate(shift("08:00", "17:00"), [
      ["CHECK_IN", "2026-11-17 08:00"], ["CHECK_OUT", "2026-11-17 12:00"],
      ["CHECK_IN", "2026-11-17 13:00"], ["CHECK_OUT", "2026-11-17 17:00"],
    ]);
    assert.deepEqual([first.checkIn, first.checkOut, first.outcome], ["08:00", "17:00", "PRESENTE"]);
  });

  it("keeps an unfinished last session open and skips invalid marks", () => {
    const [open] = evaluate(shift("08:00", "17:00"), [
      ["CHECK_IN", "2026-11-17 08:00"], ["CHECK_OUT", "2026-11-17 12:00"], ["CHECK_IN", "2026-11-17 13:00"],
    ]);
    assert.equal(open.outcome, "SIN_SALIDA");
    const [invalid] = evaluate(shift("08:00", "17:00"), [["CHECK_IN", "2026-11-17 08:00", "FAILED"]]);
    assert.equal(invalid.outcome, "AUSENTE");
  });

  it("still treats a lone check-out as an absence", () => {
    const [first] = evaluate(shift("08:00", "17:00"), [["CHECK_OUT", "2026-11-17 17:00"]]);
    assert.equal(first.outcome, "AUSENTE");
  });
});
