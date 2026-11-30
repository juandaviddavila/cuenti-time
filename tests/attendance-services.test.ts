import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";
import { addMissedMark, annulMark, editMark } from "../src/lib/attendance/corrections";
import { loadWeeklyReport } from "../src/lib/attendance/load-weekly-report";
import type { TenantSession } from "../src/lib/tenant";
import { fakeDb, type FakeData } from "./helpers/fake-db";
import { BOGOTA, at } from "./helpers/marks";

const NOW = at("2026-11-30 12:00");
const admin: TenantSession = { userId: "1", companyId: "1", role: "COMPANY_ADMIN" };
const foreign: TenantSession = { userId: "9", companyId: "2", role: "COMPANY_ADMIN" };
const supervisor: TenantSession = { userId: "2", companyId: "1", role: "BRANCH_SUPERVISOR" };
const orphanSupervisor: TenantSession = { userId: "3", companyId: "1", role: "BRANCH_SUPERVISOR" };

function record(id: number, employeeId: number, branchId: number, type: string, local: string, companyId = 1) {
  return {
    id: BigInt(id), companyId: BigInt(companyId), employeeId: BigInt(employeeId), branchId: BigInt(branchId),
    type, recordedAt: at(local), validationStatus: "SUCCESS", isManual: false, manualBy: null,
    notes: null, annulledAt: null,
  };
}

function seed(): FakeData {
  const branch = (id: number, companyId: number, name: string) => ({
    id: BigInt(id), companyId: BigInt(companyId), name, timezone: BOGOTA, status: "ACTIVE",
  });
  const employee = (id: number, companyId: number, branchId: number, fullName: string) => ({
    id: BigInt(id), companyId: BigInt(companyId), branchId: BigInt(branchId), fullName,
    documentNumber: `D${id}`, status: "ACTIVE",
  });
  return {
    users: [
      { id: 2n, companyId: 1n, branchId: 10n },
      { id: 3n, companyId: 1n, branchId: null },
    ],
    branches: [branch(10, 1, "Centro"), branch(11, 1, "Norte"), branch(20, 2, "Ajena")],
    employees: [employee(100, 1, 10, "Ana"), employee(101, 1, 11, "Beto"), employee(200, 2, 20, "Zoe")],
    records: [
      record(1, 100, 10, "CHECK_IN", "2026-11-17 08:00"),
      record(2, 100, 11, "CHECK_IN", "2026-11-18 08:00"),
      record(3, 100, 11, "CHECK_OUT", "2026-11-18 12:00"),
      record(4, 101, 11, "CHECK_IN", "2026-11-17 08:00"),
      record(5, 200, 20, "CHECK_IN", "2026-11-17 08:00", 2),
    ],
    corrections: [],
  };
}

function setup() {
  const data = seed();
  return { data, db: fakeDb(data) as unknown as PrismaClient };
}
const author = (session: TenantSession) => ({ ...session, name: "Laura" });
const forgotten = {
  employeeId: "100", branchId: "10", type: "CHECK_OUT" as const,
  recordedAt: at("2026-11-17 17:00"), reason: "Confirmado por supervisor",
};
const weekly = (db: PrismaClient, session: TenantSession, extra: Record<string, string> = {}) =>
  loadWeeklyReport(db, session, { week: "2026-11-16", ...extra }, NOW);

describe("manual corrections", () => {
  it("adds a forgotten check-out, changes the total and records author, reason and date", async () => {
    const { data, db } = setup();
    const before = await weekly(db, admin);
    const result = await addMissedMark(db, author(admin), forgotten, NOW);
    assert.ok(result.ok);
    const after = await weekly(db, admin);
    const total = (r: typeof after) => (r.ok ? r.data.rows.find((x) => x.name === "Ana")?.workedMinutes : -1);
    assert.deepEqual([total(before), total(after)], [240, 780]);
    const created = data.records[data.records.length - 1];
    assert.deepEqual(
      [created.isManual, created.manualBy, created.validationStatus, created.companyId],
      [true, "1", "SUCCESS", 1n]
    );
    const history = data.corrections[0];
    assert.deepEqual(
      [history.action, history.authorName, history.reason, history.createdAt, history.previousRecordedAt ?? null],
      ["ADD", "Laura", "Confirmado por supervisor", NOW, null]
    );
  });

  it("does not save without a reason", async () => {
    const { data, db } = setup();
    for (const reason of ["", "   ", "ab"]) {
      const added = await addMissedMark(db, author(admin), { ...forgotten, reason }, NOW);
      const edited = await editMark(db, author(admin), "1", { recordedAt: at("2026-11-17 07:00"), reason }, NOW);
      const annulled = await annulMark(db, author(admin), "1", reason, NOW);
      assert.deepEqual([added.ok, edited.ok, annulled.ok], [false, false, false]);
    }
    assert.equal(data.records.length, 5);
    assert.equal(data.corrections.length, 0);
    assert.equal(data.records[0].annulledAt, null);
  });

  it("keeps the previous value when editing", async () => {
    const { data, db } = setup();
    const result = await editMark(db, author(admin), "1", { recordedAt: at("2026-11-17 07:30"), reason: "Hora real" }, NOW);
    assert.ok(result.ok);
    assert.deepEqual(data.records[0].recordedAt, at("2026-11-17 07:30"));
    assert.deepEqual(
      [data.corrections[0].action, data.corrections[0].previousRecordedAt, data.corrections[0].previousType],
      ["EDIT", at("2026-11-17 08:00"), "CHECK_IN"]
    );
  });

  it("annuls without deleting and refuses to touch an annulled mark again", async () => {
    const { data, db } = setup();
    assert.ok((await annulMark(db, author(admin), "1", "Marca de prueba", NOW)).ok);
    assert.equal(data.records.length, 5);
    assert.deepEqual(
      [data.records[0].annulledAt, data.records[0].annulledBy, data.records[0].annulmentReason, data.records[0].recordedAt],
      [NOW, "1", "Marca de prueba", at("2026-11-17 08:00")]
    );
    assert.equal(data.corrections[0].action, "ANNUL");
    const again = await annulMark(db, author(admin), "1", "Otra vez", NOW);
    assert.deepEqual(again.ok ? 200 : again.status, 404);
  });

  it("rejects future hours and overlapping marks with an explanation", async () => {
    const { data, db } = setup();
    for (const recordedAt of [at("2026-12-01 08:00"), at("2026-11-18 09:00")]) {
      const result = await addMissedMark(db, author(admin), { ...forgotten, type: "CHECK_IN", recordedAt }, NOW);
      assert.equal(result.ok ? 200 : result.status, 422);
    }
    assert.equal(data.records.length, 5);
  });

  it("never lets another company change data, even with foreign ids", async () => {
    const { data, db } = setup();
    const snapshot = structuredClone(data);
    const attempts = [
      await addMissedMark(db, author(foreign), forgotten, NOW),
      await addMissedMark(db, author(admin), { ...forgotten, branchId: "20" }, NOW),
      await addMissedMark(db, author(admin), { ...forgotten, employeeId: "200", branchId: "20" }, NOW),
      await editMark(db, author(foreign), "1", { recordedAt: at("2026-11-17 07:00"), reason: "Intruso" }, NOW),
      await annulMark(db, author(foreign), "1", "Intruso", NOW),
      await annulMark(db, author(admin), "5", "Intruso", NOW),
    ];
    for (const attempt of attempts) assert.equal(attempt.ok, false);
    assert.deepEqual(data, snapshot);
  });

  it("limits supervisors to their own staff and their own branch", async () => {
    const { data, db } = setup();
    const otherSite = await annulMark(db, author(supervisor), "2", "Otra sede", NOW);
    const otherStaff = await annulMark(db, author(supervisor), "4", "Otro equipo", NOW);
    const addElsewhere = await addMissedMark(db, author(supervisor), { ...forgotten, branchId: "11" }, NOW);
    const noBranch = await annulMark(db, author(orphanSupervisor), "1", "Sin sede", NOW);
    assert.deepEqual(
      [otherSite, otherStaff, addElsewhere, noBranch].map((r) => (r.ok ? 200 : r.status)),
      [403, 404, 403, 404]
    );
    assert.equal(data.corrections.length, 0);
    assert.ok((await addMissedMark(db, author(supervisor), forgotten, NOW)).ok);
  });

  it("forbids read-only roles", async () => {
    const { db } = setup();
    for (const role of ["REPORT_VIEWER", "FACE_REGISTRAR", "DEVELOPER"] as const) {
      const result = await annulMark(db, author({ ...admin, role }), "1", "No permitido", NOW);
      assert.equal(result.ok ? 200 : result.status, 403, role);
    }
  });
});

describe("marks that failed validation", () => {
  function spoofed() {
    const context = setup();
    context.data.records.push({
      ...record(6, 100, 10, "CHECK_OUT", "2026-11-17 17:00"), validationStatus: "SPOOFING_DETECTED",
    });
    return context;
  }
  const edit = (
    db: PrismaClient,
    extra: { local?: string; notes?: string; reason?: string; countTowardHours?: boolean } = {}
  ) =>
    editMark(db, author(admin), "6", {
      recordedAt: at(extra.local ?? "2026-11-17 17:00"),
      notes: extra.notes,
      reason: extra.reason ?? "Revisado con supervisor",
      countTowardHours: extra.countTowardHours,
    }, NOW);
  const ana = async (db: PrismaClient) => {
    const result = await weekly(db, admin);
    assert.ok(result.ok);
    const found = result.data.rows.find((r) => r.name === "Ana");
    assert.ok(found);
    return found;
  };
  const summary = async (db: PrismaClient) => {
    const row = await ana(db);
    const mark = row.days.flatMap((d) => d.marks).find((m) => m.id === "6");
    return [row.workedMinutes, row.status, row.pendingCount, mark?.state, mark?.validationStatus];
  };
  const untouched = [240, "INCOMPLETE", 1, "REJECTED", "SPOOFING_DETECTED"];

  it("keeps validation state and totals when only the note is saved", async () => {
    const { data, db } = spoofed();
    assert.deepEqual(await summary(db), untouched);
    assert.ok((await edit(db, { notes: "Solo una nota" })).ok);
    assert.deepEqual(await summary(db), untouched);
    const saved = data.records[data.records.length - 1];
    assert.deepEqual(
      [saved.notes, saved.validationStatus, saved.validatedAt ?? null],
      ["Solo una nota", "SPOOFING_DETECTED", null]
    );
    assert.deepEqual(
      data.corrections.map((c) => [c.action, c.previousValidationStatus]),
      [["EDIT", "SPOOFING_DETECTED"]]
    );
  });

  it("does not count it after changing its time", async () => {
    const { db } = spoofed();
    assert.ok((await edit(db, { local: "2026-11-17 16:30" })).ok);
    assert.deepEqual(await summary(db), untouched);
    const future = await edit(db, { local: "2026-12-05 08:00" });
    assert.equal(future.ok ? 200 : future.status, 422);
  });

  it("counts it only on explicit request, keeping the original status as evidence", async () => {
    const { data, db } = spoofed();
    assert.ok((await edit(db, { countTowardHours: true })).ok);
    assert.deepEqual((await summary(db)).slice(0, 2), [780, "COMPLETE"]);
    const saved = data.records[data.records.length - 1];
    assert.deepEqual(
      [saved.validationStatus, saved.validatedAt, saved.validatedBy],
      ["SPOOFING_DETECTED", NOW, "1"]
    );
    const [change] = data.corrections;
    assert.deepEqual(
      [change.action, change.previousValidationStatus, change.authorName, change.reason, change.createdAt],
      ["VALIDATE", "SPOOFING_DETECTED", "Laura", "Revisado con supervisor", NOW]
    );
    const history = (await ana(db)).days.flatMap((d) => d.marks).find((m) => m.id === "6")?.history;
    assert.deepEqual(
      [history?.[0].action, history?.[0].previousValidationStatus],
      ["VALIDATE", "SPOOFING_DETECTED"]
    );
    // A later note keeps it counting and is a plain edit.
    assert.ok((await edit(db, { notes: "Nota posterior" })).ok);
    assert.equal((await ana(db)).workedMinutes, 780);
    assert.equal(data.corrections[1].action, "EDIT");
  });

  it("requires a reason and a valid sequence to count it", async () => {
    const { data, db } = spoofed();
    const noReason = await edit(db, { countTowardHours: true, reason: " " });
    const overlapping = await edit(db, { countTowardHours: true, local: "2026-11-18 09:00" });
    assert.deepEqual(
      [noReason, overlapping].map((r) => (r.ok ? 200 : r.status)),
      [400, 422]
    );
    assert.equal(data.corrections.length, 0);
    assert.deepEqual(await summary(db), untouched);
  });

  it("ignores the request on a mark that already counts", async () => {
    const { data, db } = setup();
    assert.ok((await editMark(db, author(admin), "1", { recordedAt: at("2026-11-17 08:00"), reason: "Nota", countTowardHours: true }, NOW)).ok);
    assert.deepEqual([data.records[0].validatedAt ?? null, data.corrections[0].action], [null, "EDIT"]);
  });
});

describe("parallel corrections", () => {
  const statuses = (results: Awaited<ReturnType<typeof annulMark>>[]) =>
    results.map((r) => (r.ok ? 200 : r.status)).sort();
  const parallel = <T>(times: number, work: () => Promise<T>) =>
    Promise.all(Array.from({ length: times }, work));

  it("stores only one of six identical manual adds", async () => {
    const { data, db } = setup();
    const results = await parallel(6, () => addMissedMark(db, author(admin), forgotten, NOW));
    assert.deepEqual(statuses(results), [200, 422, 422, 422, 422, 422]);
    assert.equal(data.records.length, 6);
    assert.equal(data.corrections.length, 1);
  });

  it("annuls once: the other parallel annulments are rejected", async () => {
    const { data, db } = setup();
    const results = await parallel(5, () => annulMark(db, author(admin), "1", "Doble marca", NOW));
    assert.deepEqual(statuses(results), [200, 404, 404, 404, 404]);
    assert.equal(data.corrections.length, 1);
  });

  it("keeps the real previous value on each parallel edit", async () => {
    const { data, db } = setup();
    const edit = (local: string) =>
      editMark(db, author(admin), "1", { recordedAt: at(local), reason: "Hora real" }, NOW);
    await Promise.all([edit("2026-11-17 07:30"), edit("2026-11-17 07:00")]);
    assert.deepEqual(
      data.corrections.map((c) => c.previousRecordedAt),
      [at("2026-11-17 08:00"), data.corrections[0].newRecordedAt]
    );
  });

  it("does not edit a mark annulled in parallel", async () => {
    const { data, db } = setup();
    const results = await Promise.all([
      annulMark(db, author(admin), "1", "Doble marca", NOW),
      editMark(db, author(admin), "1", { recordedAt: at("2026-11-17 07:00"), reason: "Hora real" }, NOW),
    ]);
    assert.deepEqual(statuses(results), [200, 404]);
    assert.deepEqual(data.corrections.map((c) => c.action), ["ANNUL"]);
  });
});

describe("weekly report access", () => {
  const names = async (db: PrismaClient, session: TenantSession, extra?: Record<string, string>) => {
    const result = await weekly(db, session, extra);
    return result.ok ? result.data.rows.map((r) => r.name).sort() : result.status;
  };

  it("never returns another company's data, even with foreign filter ids", async () => {
    const { db } = setup();
    assert.deepEqual(await names(db, admin), ["Ana", "Beto"]);
    assert.deepEqual(await names(db, foreign), ["Zoe"]);
    assert.deepEqual(await names(db, admin, { employeeId: "200" }), []);
    assert.deepEqual(await names(db, admin, { branchId: "20" }), []);
    const result = await weekly(db, admin, { branchId: "20" });
    assert.doesNotMatch(JSON.stringify(result), /Zoe|Ajena/);
  });

  it("shows a supervisor their staff with other sites read-only", async () => {
    const { db } = setup();
    const result = await weekly(db, supervisor);
    assert.ok(result.ok);
    assert.deepEqual(result.data.rows.map((r) => r.name), ["Ana"]);
    const marks = result.data.rows[0].days.flatMap((d) => d.marks);
    assert.deepEqual(marks.map((m) => [m.branchName, m.canCorrect]), [["Centro", true], ["Norte", false], ["Norte", false]]);
    assert.equal(result.data.rows[0].workedMinutes, 240);
    assert.deepEqual(result.data.editableBranches.map((b) => b.name), ["Centro"]);
    assert.deepEqual(await names(db, supervisor, { employeeId: "101" }), []);
  });

  it("fails closed for supervisors without a branch and for the face registrar", async () => {
    const { db } = setup();
    assert.deepEqual(await names(db, orphanSupervisor), []);
    assert.equal(await names(db, { ...admin, role: "FACE_REGISTRAR" }), 403);
    assert.deepEqual(await names(db, { ...admin, companyId: null }), []);
  });

  it("lets a viewer consult without correcting and validates parameters", async () => {
    const { db } = setup();
    const viewer = await weekly(db, { ...admin, role: "REPORT_VIEWER" });
    assert.ok(viewer.ok);
    assert.equal(viewer.data.canCorrect, false);
    assert.ok(viewer.data.rows.flatMap((r) => r.days.flatMap((d) => d.marks)).every((m) => !m.canCorrect));
    for (const extra of [{ branchId: "abc" }, { week: "nope" }, { status: "X" }] as Record<string, string>[]) {
      assert.equal(await names(db, admin, extra), 400);
    }
  });

  it("defaults to the last complete week", async () => {
    const { db } = setup();
    const result = await loadWeeklyReport(db, admin, {}, NOW);
    assert.ok(result.ok);
    assert.deepEqual([result.data.weekStart, result.data.weekEnd, result.data.inProgress], ["2026-11-23", "2026-11-29", false]);
  });
});
