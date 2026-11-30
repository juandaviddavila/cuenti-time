import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  buildWeeklyReport,
  filterWeeklyRows,
  formatDuration,
  lastCompleteWeekStart,
  weekStartKey,
  weeklyTotals,
  type WeeklyEmployeeInput,
  type WeeklyMarkInput,
} from "../src/lib/attendance/weekly-report";
import { buildWeeklySheets, neutralizeCell, toWorkbook } from "../src/lib/attendance/weekly-report-export";
import { BOGOTA, IN, OUT, at } from "./helpers/marks";

const NOW = at("2026-11-30 12:00");
const ana: WeeklyEmployeeInput = {
  id: "1", name: "Ana", documentNumber: "100", branchId: "10", branchName: "Centro", active: true, timeZone: BOGOTA,
};
const place = (marks: ReturnType<typeof IN>[], extra: Partial<WeeklyMarkInput> = {}): WeeklyMarkInput[] =>
  marks.map((m) => ({
    ...m, employeeId: "1", branchId: "10", branchName: "Centro", timeZone: BOGOTA, isManual: false, ...extra,
  }));

function report(marks: WeeklyMarkInput[], options: { weekStart?: string; now?: Date; employees?: WeeklyEmployeeInput[] } = {}) {
  return buildWeeklyReport({
    weekStart: options.weekStart ?? "2026-11-16",
    now: options.now ?? NOW,
    employees: options.employees ?? [ana],
    marks,
    corrections: [],
  });
}
const row = (...args: Parameters<typeof report>) => report(...args).rows[0];

describe("week selection", () => {
  it("runs Monday to Sunday and defaults to the last complete week", () => {
    assert.equal(weekStartKey("2026-11-22"), "2026-11-16");
    assert.equal(weekStartKey("2026-11-16"), "2026-11-16");
    assert.equal(lastCompleteWeekStart("2026-11-30"), "2026-11-23");
    assert.equal(lastCompleteWeekStart("2026-11-29"), "2026-11-16");
  });

  it("formats durations as h:mm", () => {
    assert.equal(formatDuration(0), "0:00");
    assert.equal(formatDuration(3185), "53:05");
  });
});

describe("weekly worked hours", () => {
  it("AT01 shows seven days and a total equal to the sum of its workdays", () => {
    const result = row(place([
      IN("2026-11-17 08:00"), OUT("2026-11-17 12:00"), IN("2026-11-17 13:00"), OUT("2026-11-17 17:00"),
      IN("2026-11-19 08:00"), OUT("2026-11-19 10:30"),
    ]));
    assert.deepEqual(result.days.map((d) => d.date), [
      "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22",
    ]);
    assert.deepEqual(result.days.map((d) => d.workedMinutes), [0, 480, 0, 150, 0, 0, 0]);
    assert.equal(result.workedMinutes, 630);
    assert.equal(result.status, "COMPLETE");
  });

  it("AT02 AT05 AT06 AT07 AT08 report status, zero minutes and plain Spanish alerts", () => {
    const cases: [ReturnType<typeof IN>[], number, string][] = [
      [[IN("2026-11-18 08:00")], 0, "INCOMPLETE"],
      [[IN("2026-11-17 08:00"), OUT("2026-11-18 08:00")], 0, "INCOMPLETE"],
      [[OUT("2026-11-17 17:00")], 0, "INCOMPLETE"],
      [[IN("2026-11-17 08:00"), IN("2026-11-17 08:30"), OUT("2026-11-17 17:00")], 540, "REVIEW"],
      [[IN("2026-11-17 08:00"), OUT("2026-11-17 17:00", { validationStatus: "LOW_CONFIDENCE" })], 0, "INCOMPLETE"],
    ];
    for (const [marks, minutes, status] of cases) {
      const result = row(place(marks));
      assert.equal(result.workedMinutes, minutes);
      assert.equal(result.status, status);
      assert.ok(result.alerts.length > 0);
      for (const alert of result.alerts) {
        assert.doesNotMatch(alert.message, /[A-Z]{3,}_|CHECK_|LOW_CONFIDENCE/);
        assert.match(alert.message, /agregue|corrija|anúlela|anule|revise|se sumará/i);
        assert.ok(result.days.some((d) => d.date === alert.date));
        assert.doesNotMatch(alert.message, /te deben|debe horas|saldo|a pagar|deuda/i);
      }
    }
  });

  it("AT09 keeps a Sunday night shift in the week where it starts", () => {
    const marks = place([IN("2026-11-22 22:00"), OUT("2026-11-23 06:00")]);
    assert.equal(row(marks).workedMinutes, 480);
    assert.equal(row(marks).days[6].workedMinutes, 480);
    const next = row(marks, { weekStart: "2026-11-23" });
    assert.equal(next.workedMinutes, 0);
    assert.deepEqual(next.alerts, []);
  });

  it("AT12 assigns a split night shift to a single day", () => {
    const result = row(place([
      IN("2026-11-17 22:00"), OUT("2026-11-18 02:00"), IN("2026-11-18 03:00"), OUT("2026-11-18 06:00"),
    ]));
    assert.deepEqual(result.days.map((d) => d.workedMinutes), [0, 420, 0, 0, 0, 0, 0]);
  });

  it("shows a running shift as in progress", () => {
    const result = row(place([IN("2026-11-30 08:00")]), { weekStart: "2026-11-30", now: NOW });
    assert.equal(result.status, "IN_PROGRESS");
    assert.equal(result.pendingCount, 0);
  });

  it("propagates incomplete rows to the total without estimating hours", () => {
    const bea = { ...ana, id: "2", name: "Bea" };
    const marks = [
      ...place([IN("2026-11-17 08:00"), OUT("2026-11-17 17:00")]),
      ...place([IN("2026-11-18 08:00")], { employeeId: "2" }),
    ];
    const result = report(marks, { employees: [ana, bea] });
    assert.deepEqual(result.rows.map((r) => r.name), ["Bea", "Ana"]);
    assert.deepEqual(weeklyTotals(result.rows), { employees: 2, workedMinutes: 540, incompleteEmployees: 1, pendingCount: 1 });
  });

  it("includes inactive employees only when they have marks in the week", () => {
    const gone = { ...ana, active: false };
    assert.equal(report(place([IN("2026-11-17 08:00"), OUT("2026-11-17 17:00")]), { employees: [gone] }).rows.length, 1);
    assert.equal(report([], { employees: [gone] }).rows.length, 0);
    assert.equal(report([]).rows.length, 1);
  });

  it("filters by branch without cutting an employee's total", () => {
    const marks = [
      ...place([IN("2026-11-17 08:00"), OUT("2026-11-17 12:00")]),
      ...place([IN("2026-11-18 08:00"), OUT("2026-11-18 13:00")], { branchId: "20", branchName: "Norte" }),
    ];
    const all = report(marks).rows;
    const filtered = filterWeeklyRows(all, { branchId: "20" });
    assert.equal(filtered[0].workedMinutes, 540);
    assert.equal(filtered[0].otherBranch, true);
    assert.equal(filterWeeklyRows(all, { branchId: "30" }).length, 0);
    assert.equal(filterWeeklyRows(all, { status: "INCOMPLETE" }).length, 0);
  });

  it("lists non computable and annulled marks with their history", () => {
    const annulled = OUT("2026-11-17 12:00", { id: "x", annulledAt: NOW });
    const result = buildWeeklyReport({
      weekStart: "2026-11-16", now: NOW, employees: [ana],
      marks: place([IN("2026-11-17 08:00"), annulled, OUT("2026-11-17 17:00")]),
      corrections: [{
        id: "c1", markId: "x", action: "ANNUL", authorName: "Laura", createdAt: NOW,
        reason: "Doble marca", previousType: "CHECK_OUT", previousRecordedAt: annulled.recordedAt,
        previousValidationStatus: "SUCCESS",
      }],
    }).rows[0];
    const listed = result.days[1].marks.find((m) => m.id === "x");
    assert.equal(listed?.state, "ANNULLED");
    assert.deepEqual(
      [listed?.history[0].authorName, listed?.history[0].reason, listed?.history[0].previousLocal],
      ["Laura", "Doble marca", "2026-11-17 12:00"]
    );
    assert.equal(result.workedMinutes, 540);
  });

  it("uses the zone of the branch where each mark was made", () => {
    const tokyo = [
      { ...place([IN("2026-11-16 00:00")])[0], recordedAt: at("2026-11-16 00:30", "Asia/Tokyo"), timeZone: "Asia/Tokyo" },
      { ...place([OUT("2026-11-16 00:00")])[0], recordedAt: at("2026-11-16 08:30", "Asia/Tokyo"), timeZone: "Asia/Tokyo" },
    ];
    const result = row(tokyo);
    assert.equal(result.days[0].workedMinutes, 480);
    assert.equal(result.days[0].marks[0].localTime, "00:30");
  });
});

describe("unpaired marks are never hidden", () => {
  // Sunday entry and Monday exit more than 16 h later.
  const marks = () => place([IN("2026-10-25 08:00"), OUT("2026-10-26 17:00")]);
  const week = (weekStart: string, employees = [ana]) => row(marks(), { weekStart, employees });

  it("shows the exit as pending in its own week and day", () => {
    for (const active of [true, false]) {
      const result = week("2026-10-26", [{ ...ana, active }]);
      assert.equal(result.status, "INCOMPLETE");
      assert.deepEqual([result.workedMinutes, result.pendingCount, result.alerts.length], [0, 1, 1]);
      assert.equal(result.alerts[0].date, "2026-10-26");
      assert.deepEqual(result.days[0].marks.map((m) => [m.localDate, m.state]), [["2026-10-26", "PENDING"]]);
      assert.equal(result.days[0].alerts.length, 1);
    }
  });

  it("keeps the entry pending in the previous week", () => {
    const result = week("2026-10-19");
    assert.equal(result.status, "INCOMPLETE");
    assert.equal(result.pendingCount, 1);
    assert.deepEqual(result.days[6].marks.map((m) => m.localDate), ["2026-10-25"]);
    assert.equal(result.days[6].alerts.length, 1);
  });

  it("marks both days of a pair inside one week and counts it once", () => {
    const result = row(place([IN("2026-11-17 08:00"), OUT("2026-11-18 17:00")]));
    assert.deepEqual(result.days.map((d) => d.marks.length), [0, 1, 1, 0, 0, 0, 0]);
    assert.deepEqual(result.days.map((d) => d.alerts.length), [0, 1, 1, 0, 0, 0, 0]);
    assert.deepEqual([result.pendingCount, result.alerts.length, result.alerts[0].date], [1, 1, "2026-11-17"]);
  });

  it("lists the exit on its own day in the Excel daily sheet", () => {
    const result = report(marks(), { weekStart: "2026-10-26", employees: [{ ...ana, active: false }] });
    const sheets = buildWeeklySheets(result, { calculatedAt: "x", generatedBy: "y", filters: {} });
    const monday = sheets[1].rows[1];
    assert.equal(monday[0], "2026-10-26");
    assert.match(String(monday[4]), /^Salida 2026-10-26 17:00 .*no suma/);
    assert.match(String(monday[8]), /16 horas/);
  });
});

describe("Excel export", () => {
  it("neutralizes formula-like text", () => {
    for (const text of ["=1+1", "+57", "-x", "@cmd", "\t=1"]) assert.equal(neutralizeCell(text), `'${text}`);
    assert.equal(neutralizeCell("Ana"), "Ana");
    assert.equal(neutralizeCell(-5), -5);
  });

  it("matches the screen to the minute with numeric columns, filters and calculation time", () => {
    const evil = { ...ana, name: "=HYPERLINK(\"x\")" };
    const result = report(place([IN("2026-11-17 08:00"), OUT("2026-11-17 17:07")]), { employees: [evil] });
    const sheets = buildWeeklySheets(result, {
      calculatedAt: "2026-11-30 12:00", generatedBy: "@laura",
      filters: { Sucursal: "Todas" },
    });
    const book = toWorkbook(XLSX, sheets);
    const reread = XLSX.read(XLSX.write(book, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
    assert.deepEqual(reread.SheetNames, ["Resumen", "Detalle diario", "Alertas y correcciones"]);
    const summary = XLSX.utils.sheet_to_json<Record<string, unknown>>(reread.Sheets["Resumen"]);
    assert.equal(summary[0]["Trabajadas (min)"], 547);
    assert.equal(summary[0]["Trabajadas (h:mm)"], "9:07");
    assert.equal(summary[0]["Empleado"], "'=HYPERLINK(\"x\")");
    const daily = XLSX.utils.sheet_to_json<Record<string, number>>(reread.Sheets["Detalle diario"]);
    assert.equal(daily.length, 7);
    assert.equal(daily.reduce((sum, d) => sum + d["Trabajadas (min)"], 0), 547);
    const text = JSON.stringify(XLSX.utils.sheet_to_json(reread.Sheets["Alertas y correcciones"], { header: 1 }));
    assert.match(text, /2026-11-30 12:00/);
    assert.match(text, /Sucursal/);
    assert.match(text, /'@laura/);
  });
});
