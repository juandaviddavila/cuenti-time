import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLunchNovelty, type ShiftLunchFields } from "../src/lib/attendance/lunch";
import { evaluatePeriod, filterEvaluationsForReport, summarizeByEmployee, type NoveltyInput } from "../src/lib/hr/day-evaluation";
import { zonedDateTimeToUtc } from "../src/lib/timezone";

const ZONE = "America/Bogota";
const DAY = "2026-12-14"; // Monday
const at = (time: string, day = DAY) => zonedDateTimeToUtc(day, time, ZONE);

const options: ShiftLunchFields = {
  lunchStart: "12:00", lunchEnd: "13:00", lunchAltStart: "13:00", lunchAltEnd: "14:00",
  lunchReturnTolerance: 10, lunchEarlyTolerance: 10, lunchRequired: false,
};
const FLEXIBLE = { ...options, lunchMode: "FLEXIBLE" };
const STRICT = { ...options, lunchMode: "STRICT" };

/** Marks alternate entry, exit, entry... */
function day(
  shift: ShiftLunchFields,
  times: string[],
  extra: { now?: Date; schedule?: [string, string]; novelties?: NoveltyInput[]; nextDay?: string[] } = {}
) {
  const [start, end] = extra.schedule ?? ["08:00", "17:00"];
  const instants = [...times.map((t) => at(t)), ...(extra.nextDay ?? []).map((t) => at(t, "2026-12-15"))];
  const rows = evaluatePeriod({
    employees: [{ id: "1", fullName: "Ana", documentNumber: "1", branchId: "1", branchName: "Centro", positionName: null, companyId: "1", timeZone: ZONE }],
    days: [DAY],
    assignments: [{ employeeId: "1", shiftId: "1", startDate: at("00:00", "2026-01-01"), shift: { mondayStart: start, mondayEnd: end, ...shift } }],
    records: instants.map((recordedAt, i) => ({ id: String(i + 1), employeeId: "1", type: i % 2 ? "CHECK_OUT" : "CHECK_IN", recordedAt })),
    novelties: extra.novelties ?? [],
    toleranceByCompany: new Map(),
    now: extra.now ?? at("20:00"),
  });
  return rows[0];
}
const lunchOf = (...args: Parameters<typeof day>) => {
  const { lunch } = day(...args);
  return lunch && [lunch.status, lunch.lateMinutes, lunch.earlyMinutes];
};
const FULL = (out: string, back: string) => ["08:00", out, back, "17:00"];

describe("lunch: accepted table, tolerance 10", () => {
  const cases: [string, string, unknown, unknown][] = [
    ["12:00", "13:05", ["ON_TIME", 0, 0], ["ON_TIME", 0, 0]],
    ["12:30", "13:30", ["ON_TIME", 0, 0], ["LATE_RETURN", 30, 0]],
    ["12:30", "14:00", ["LATE_RETURN", 30, 0], ["LATE_RETURN", 60, 0]],
    ["12:55", "14:00", ["ON_TIME", 0, 0], ["ON_TIME", 0, 0]],
    ["11:30", "12:30", ["ON_TIME", 0, 0], ["LEFT_EARLY", 0, 30]],
  ];
  for (const [out, back, flexible, strict] of cases) {
    it(`${out} to ${back}`, () => {
      assert.deepEqual(lunchOf(FLEXIBLE, FULL(out, back)), flexible);
      assert.deepEqual(lunchOf(STRICT, FULL(out, back)), strict);
    });
  }

  it("not marking is fine unless it is mandatory", () => {
    assert.equal(lunchOf(STRICT, ["08:00", "17:00"]), null);
    assert.deepEqual(lunchOf({ ...STRICT, lunchRequired: true }, ["08:00", "17:00"]), ["NOT_MARKED", 0, 0]);
  });

  it("leaving and never coming back", () => {
    const row = day(FLEXIBLE, ["08:00", "12:00"]);
    assert.equal(row.lunch?.label, "No regresó del almuerzo");
    assert.equal(row.outcome, "SALIDA_ANTICIPADA");
  });
});

describe("lunch: limits", () => {
  it("applies the tolerance to the minute", () => {
    assert.deepEqual(lunchOf(STRICT, FULL("12:00", "13:10")), ["ON_TIME", 0, 0]);
    assert.deepEqual(lunchOf(STRICT, FULL("12:00", "13:11")), ["LATE_RETURN", 11, 0]);
    assert.deepEqual(lunchOf(STRICT, FULL("11:50", "13:00")), ["ON_TIME", 0, 0]);
    assert.deepEqual(lunchOf(STRICT, FULL("11:49", "13:00")), ["LEFT_EARLY", 0, 11]);
    assert.deepEqual(lunchOf(STRICT, FULL("11:30", "13:30")), ["LEFT_EARLY_AND_LATE", 30, 30]);
  });

  it("accepts any time in flexible mode and not in strict", () => {
    assert.deepEqual(lunchOf(FLEXIBLE, FULL("14:30", "15:30")), ["ON_TIME", 0, 0]);
    assert.deepEqual(lunchOf(STRICT, FULL("14:30", "15:30")), ["LATE_RETURN", 90, 0]);
  });

  it("works with a single lunch time", () => {
    const single = { ...STRICT, lunchAltStart: null, lunchAltEnd: null };
    assert.deepEqual(lunchOf(single, FULL("12:55", "14:00")), ["LATE_RETURN", 60, 0]);
  });

  it("does not take other exits for lunch", () => {
    assert.equal(lunchOf(STRICT, FULL("09:30", "10:30")), null);
    assert.equal(lunchOf(STRICT, FULL("11:10", "11:20")), null);
    assert.equal(lunchOf(STRICT, FULL("11:05", "11:30")), null);
    assert.equal(lunchOf(STRICT, FULL("11:00", "11:30")), null);
    assert.equal(lunchOf(STRICT, FULL("11:40", "12:02")), null);
    assert.equal(lunchOf(STRICT, FULL("10:00", "12:05")), null);
    assert.equal(lunchOf(FLEXIBLE, FULL("15:00", "16:30")), null);
    assert.equal(lunchOf(STRICT, FULL("14:20", "14:40")), null);
    assert.deepEqual(
      lunchOf(STRICT, ["08:00", "09:30", "10:00", "12:00", "13:00", "15:00", "15:30", "17:00"]),
      ["ON_TIME", 0, 0]
    );
  });

  it("a short pause does not replace a mandatory lunch", () => {
    const required = { ...STRICT, lunchRequired: true };
    assert.deepEqual(lunchOf(required, FULL("12:10", "12:15")), ["NOT_MARKED", 0, 0]);
    assert.equal(lunchOf(STRICT, FULL("12:10", "12:15")), null);
  });

  it("going home for good is only a missing return at lunch time", () => {
    for (const shift of [STRICT, FLEXIBLE]) {
      assert.equal(lunchOf(shift, ["08:00", "15:30"]), null);
      assert.equal(lunchOf(shift, ["08:00", "14:30"]), null);
      assert.equal(lunchOf(shift, ["08:00", "11:20"]), null);
      assert.equal(day(shift, ["08:00", "13:30"]).lunch?.status, "NOT_RETURNED");
    }
  });

  it("only exists on days whose schedule contains it", () => {
    const required = { ...STRICT, lunchRequired: true };
    assert.equal(lunchOf(required, ["08:00", "12:00"], { schedule: ["08:00", "12:00"] }), null);
    assert.equal(lunchOf(required, ["13:30", "17:00"]), null);
  });

  it("crosses midnight in a night shift", () => {
    const night = { lunchMode: "STRICT", lunchStart: "00:00", lunchEnd: "01:00" };
    const extra = { schedule: ["20:00", "05:00"] as [string, string], now: at("12:00", "2026-12-15") };
    assert.deepEqual(lunchOf(night, ["20:00"], { ...extra, nextDay: ["00:00", "01:30", "05:00"] }), ["LATE_RETURN", 30, 0]);
  });
});

describe("lunch: during the day", () => {
  it("somebody at lunch has not left early", () => {
    const row = day(STRICT, ["08:00", "12:00"], { now: at("12:40") });
    assert.deepEqual([row.lunch?.status, row.lunch?.due], ["OUT", "13:00"]);
    assert.deepEqual([row.outcome, row.checkOut, row.earlyLeaveMinutes], ["SIN_SALIDA", null, 0]);
    assert.equal(isLunchNovelty(row.lunch), false);
    assert.equal(day(STRICT, ["08:00", "12:00"], { now: at("13:11") }).lunch?.status, "NOT_RETURNED");
  });

  it("asks for review when a forgotten mark inverts the day", () => {
    // Nobody marked the exit at 12:00: the return became an exit and the exit an entry.
    const row = day(STRICT, ["08:00", "13:00", "17:00"]);
    assert.deepEqual([row.lunch?.status, row.lunch?.lateMinutes], ["REVIEW", 0]);
    // Nobody marked the return: the exit at 15:30 became an entry.
    assert.deepEqual(lunchOf(FLEXIBLE, ["08:00", "12:00", "15:30"]), ["REVIEW", 0, 0]);
    // A day closed with its exit does confirm the delay.
    assert.deepEqual(lunchOf(FLEXIBLE, ["08:00", "12:00", "15:30", "17:00"]), ["LATE_RETURN", 150, 0]);
  });
});

describe("lunch: reports", () => {
  const permission: NoveltyInput = {
    employeeId: "1", branchId: null, shiftId: null, date: at("00:00"), overrideStart: null, overrideEnd: null, reason: null,
    incidentType: { name: "Permiso", countsAsAbsence: false, excusesLate: true, excusesEarlyLeave: false },
  };

  it("lists and counts only unexcused problems", () => {
    const late = day(STRICT, FULL("12:30", "13:30"));
    const excused = day(STRICT, FULL("12:30", "13:30"), { novelties: [permission] });
    assert.equal(late.outcome, "PRESENTE");
    assert.equal(excused.lunch?.excused, true);
    assert.deepEqual(filterEvaluationsForReport([late, excused, day(STRICT, FULL("12:00", "13:00"))], "lunch"), [late]);
    const [summary] = summarizeByEmployee([late, excused]);
    assert.deepEqual([summary.lunchNoveltyDays, summary.totalLunchLateMinutes, summary.lateDays], [1, 30, 0]);
  });

  it("changes nothing for a shift without lunch", () => {
    const row = day({}, FULL("12:30", "15:00"));
    assert.deepEqual([row.lunch, row.outcome, row.checkIn, row.checkOut], [null, "PRESENTE", "08:00", "17:00"]);
    assert.equal(day({}, ["08:00", "12:00"], { now: at("12:40") }).outcome, "SALIDA_ANTICIPADA");
  });
});
