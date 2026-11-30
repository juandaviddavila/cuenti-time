import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_SESSION_MINUTES, groupWorkdays, openEntry, pairSessions } from "../src/lib/attendance/pairing";
import { checkCapture, checkCorrection } from "../src/lib/attendance/capture-rules";
import { decideAttendanceMarkType } from "../src/lib/attendance-window";
import { IN, OUT, at } from "./helpers/marks";

const LATER = at("2026-11-30 12:00");
const worked = (marks: ReturnType<typeof IN>[], now = LATER) =>
  pairSessions(marks, now).sessions.reduce((total, s) => total + s.minutes, 0);
const kinds = (marks: ReturnType<typeof IN>[], now = LATER) =>
  pairSessions(marks, now).issues.map((i) => i.kind);

describe("session pairing", () => {
  it("AT01 sums two sessions and leaves the marked lunch out", () => {
    const marks = [IN("2026-11-17 08:00"), OUT("2026-11-17 12:00"), IN("2026-11-17 13:00"), OUT("2026-11-17 17:00")];
    assert.equal(worked(marks), 480);
    assert.deepEqual(kinds(marks), []);
  });

  it("AT02 reports a missing check-out without inventing it", () => {
    const marks = [IN("2026-11-18 08:00")];
    const result = pairSessions(marks, at("2026-11-20 09:00"));
    assert.equal(result.sessions.length, 0);
    assert.deepEqual(result.issues.map((i) => i.kind), ["MISSING_OUT"]);
    assert.equal(marks.length, 1);
  });

  it("AT03 pairs a shift that crosses midnight", () => {
    assert.equal(worked([IN("2026-11-17 22:00"), OUT("2026-11-18 06:00")]), 480);
  });

  it("AT03c computes exactly 16:00 and rejects one minute more", () => {
    assert.equal(MAX_SESSION_MINUTES, 960);
    assert.equal(worked([IN("2026-11-17 06:00"), OUT("2026-11-17 22:00")]), 960);
    assert.deepEqual(kinds([IN("2026-11-17 06:00"), OUT("2026-11-17 22:01")]), ["IMPOSSIBLE"]);
    assert.deepEqual(kinds([IN("2026-11-17 06:00")], at("2026-11-17 22:00")), ["IN_PROGRESS"]);
    assert.deepEqual(kinds([IN("2026-11-17 06:00")], at("2026-11-17 22:01")), ["MISSING_OUT"]);
  });

  it("AT05 AT06 flag impossible and orphan check-outs with zero minutes", () => {
    const long = [IN("2026-11-17 08:00"), OUT("2026-11-18 08:00")];
    assert.equal(worked(long), 0);
    assert.deepEqual(kinds(long), ["IMPOSSIBLE"]);
    assert.deepEqual(kinds([IN("2026-11-17 08:00"), OUT("2026-11-17 08:00")]), ["IMPOSSIBLE"]);
    assert.deepEqual(kinds([OUT("2026-11-17 17:00")]), ["MISSING_IN"]);
  });

  it("AT07 pairs the first of two entries and flags the second", () => {
    const marks = [IN("2026-11-17 08:00"), IN("2026-11-17 08:30"), OUT("2026-11-17 17:00")];
    assert.equal(worked(marks), 540);
    assert.deepEqual(kinds(marks), ["REPEATED_ENTRY"]);
  });

  it("AT08 only computes valid marks or those explicitly accepted by a person", () => {
    const bad = [IN("2026-11-17 08:00"), OUT("2026-11-17 17:00", { validationStatus: "LOW_CONFIDENCE" })];
    assert.equal(worked(bad), 0);
    assert.deepEqual(kinds(bad).sort(), ["INVALID_MARK", "MISSING_OUT"]);
    // Having been edited is not enough: only the explicit acceptance counts.
    assert.equal(worked([bad[0], { ...bad[1], manualBy: "7" }]), 0);
    assert.equal(worked([bad[0], { ...bad[1], validatedAt: LATER }]), 540);
  });

  it("ignores annulled marks", () => {
    const marks = [IN("2026-11-17 08:00"), OUT("2026-11-17 12:00", { annulledAt: LATER }), OUT("2026-11-17 17:00")];
    assert.equal(worked(marks), 540);
    assert.deepEqual(kinds(marks), []);
  });

  it("truncates each mark to the minute and does not depend on input order", () => {
    const start = IN("2026-11-17 08:00");
    const end = OUT("2026-11-17 17:00");
    start.recordedAt = new Date(start.recordedAt.getTime() + 59_000);
    assert.equal(worked([end, start]), 540);
  });

  it("AT12 groups sessions separated by two hours or less into one workday", () => {
    const marks = [IN("2026-11-17 22:00"), OUT("2026-11-18 02:00"), IN("2026-11-18 03:00"), OUT("2026-11-18 06:00")];
    assert.equal(groupWorkdays(pairSessions(marks, LATER).sessions).length, 1);
    const apart = [IN("2026-11-17 08:00"), OUT("2026-11-17 10:00"), IN("2026-11-17 12:01"), OUT("2026-11-17 13:00")];
    assert.equal(groupWorkdays(pairSessions(apart, LATER).sessions).length, 2);
  });

  it("finds the entry still open at an instant", () => {
    const marks = [IN("2026-11-17 22:00", { id: "a" })];
    assert.equal(openEntry(marks, at("2026-11-18 05:00"))?.id, "a");
    assert.equal(openEntry(marks, at("2026-11-18 14:01")), null);
    assert.equal(openEntry(marks, at("2026-11-17 21:00")), null);
  });
});

describe("kiosk and facial registration decision", () => {
  const decide = (marks: ReturnType<typeof IN>[], now: string, window = 10) =>
    decideAttendanceMarkType(
      marks.map((m) => ({
        ...m,
        recordedAt: m.recordedAt.toISOString(),
        validatedAt: m.validatedAt?.toISOString() ?? null,
      })),
      window,
      at(now)
    );

  it("AT03b proposes check-out for yesterday's open entry", () => {
    assert.deepEqual(decide([IN("2026-11-17 22:00")], "2026-11-18 06:00"), { type: "CHECK_OUT" });
  });

  it("AT03c proposes check-out at 16:00 and check-in at 16:01", () => {
    assert.deepEqual(decide([IN("2026-11-17 06:00")], "2026-11-17 22:00"), { type: "CHECK_OUT" });
    assert.deepEqual(decide([IN("2026-11-17 06:00")], "2026-11-17 22:01"), { type: "CHECK_IN" });
  });

  it("keeps the anti-duplicate window across midnight", () => {
    assert.ok("error" in decide([IN("2026-11-17 23:58")], "2026-11-18 00:03"));
    assert.ok("error" in decide([IN("2026-11-17 15:00"), OUT("2026-11-17 23:58")], "2026-11-18 00:03"));
    assert.deepEqual(decide([IN("2026-11-17 15:00"), OUT("2026-11-17 23:58")], "2026-11-18 00:09"), { type: "CHECK_IN" });
  });

  it("measures the open session from the first entry, like the report", () => {
    const marks = [IN("2026-11-18 01:00"), IN("2026-11-17 08:00")];
    assert.deepEqual(decide(marks, "2026-11-18 02:00"), { type: "CHECK_OUT" });
    const stale = [IN("2026-11-17 08:00"), IN("2026-11-17 20:00")];
    assert.deepEqual(decide(stale, "2026-11-18 00:30"), { type: "CHECK_IN" });
  });

  it("ignores marks that do not compute", () => {
    assert.deepEqual(
      decide([IN("2026-11-17 08:00", { validationStatus: "FAILED" })], "2026-11-17 08:01"),
      { type: "CHECK_IN" }
    );
  });
});

describe("server capture rules", () => {
  const capture = (
    marks: ReturnType<typeof IN>[],
    type: "CHECK_IN" | "CHECK_OUT",
    when: string,
    now = when
  ) => checkCapture({ marks, candidate: { type, recordedAt: at(when) }, windowMinutes: 10, now: at(now) });

  it("AT03 accepts the check-out of yesterday's night entry", () => {
    assert.equal(capture([IN("2026-11-17 22:00")], "CHECK_OUT", "2026-11-18 06:00"), null);
  });

  it("AT02 accepts a new entry after the session expired and rejects a late check-out", () => {
    const marks = [IN("2026-11-18 08:00")];
    assert.equal(capture(marks, "CHECK_IN", "2026-11-19 08:00"), null);
    assert.equal(capture(marks, "CHECK_OUT", "2026-11-19 08:00")?.code, "NO_OPEN_ENTRY");
  });

  it("rejects a check-out without any entry or after a check-out", () => {
    assert.equal(capture([], "CHECK_OUT", "2026-11-17 17:00")?.code, "NO_OPEN_ENTRY");
    const closed = [IN("2026-11-17 08:00"), OUT("2026-11-17 12:00")];
    assert.equal(capture(closed, "CHECK_OUT", "2026-11-17 17:00")?.code, "NO_OPEN_ENTRY");
  });

  it("rejects duplicates inside the window, also across midnight", () => {
    assert.equal(capture([IN("2026-11-17 23:55")], "CHECK_IN", "2026-11-18 00:02")?.code, "DUPLICATE");
    const marks = [IN("2026-11-17 16:00"), OUT("2026-11-17 23:55")];
    assert.equal(capture(marks, "CHECK_OUT", "2026-11-18 00:02")?.code, "DUPLICATE");
  });

  it("keeps accepting a repeated entry outside the window in real time", () => {
    assert.equal(capture([IN("2026-11-17 08:00")], "CHECK_IN", "2026-11-17 09:00"), null);
  });

  it("validates a backdated mark against the previous and the next one", () => {
    const day = [IN("2026-11-17 08:00"), OUT("2026-11-17 17:00")];
    const now = "2026-11-20 12:00";
    assert.equal(capture(day, "CHECK_IN", "2026-11-17 07:55", now)?.code, "DUPLICATE");
    assert.equal(capture(day, "CHECK_IN", "2026-11-17 07:00", now)?.code, "CONFLICT");
    assert.equal(capture(day, "CHECK_OUT", "2026-11-17 12:00", now)?.code, "CONFLICT");
    assert.equal(capture(day, "CHECK_IN", "2026-11-17 12:00", now)?.code, "CONFLICT");
    assert.equal(capture(day, "CHECK_IN", "2026-11-18 08:00", now), null);
    assert.equal(capture([IN("2026-11-17 08:00"), IN("2026-11-18 08:00")], "CHECK_OUT", "2026-11-17 17:00", now), null);
    assert.equal(capture([OUT("2026-11-17 17:00")], "CHECK_IN", "2026-11-17 08:00", now), null);
    assert.equal(capture([IN("2026-11-18 08:00")], "CHECK_OUT", "2026-11-17 17:00", now)?.code, "NO_OPEN_ENTRY");
  });

  it("rejects future instants beyond clock skew", () => {
    assert.equal(capture([], "CHECK_IN", "2026-11-17 08:04", "2026-11-17 08:00"), null);
    assert.equal(capture([], "CHECK_IN", "2026-11-17 09:00", "2026-11-17 08:00")?.code, "FUTURE");
  });
});

describe("manual correction rules", () => {
  const now = at("2026-11-20 12:00");
  const add = (marks: ReturnType<typeof IN>[], type: "CHECK_IN" | "CHECK_OUT", when: string) =>
    checkCorrection({
      marks,
      change: { id: "new", type, recordedAt: at(when) },
      now,
    });

  it("accepts a forgotten check-out, also next day", () => {
    assert.equal(add([IN("2026-11-17 22:00")], "CHECK_OUT", "2026-11-18 06:00"), null);
  });

  it("accepts the check-out that splits a session flagged with a repeated entry", () => {
    const marks = [IN("2026-11-17 08:00"), IN("2026-11-17 13:00"), OUT("2026-11-17 17:00")];
    assert.equal(add(marks, "CHECK_OUT", "2026-11-17 12:00"), null);
  });

  it("rejects future hours, overlaps and impossible sequences with a reason", () => {
    const day = [IN("2026-11-17 08:00"), OUT("2026-11-17 17:00")];
    assert.match(add([], "CHECK_IN", "2026-11-20 12:01") ?? "", /futur/i);
    assert.match(add(day, "CHECK_IN", "2026-11-17 09:00") ?? "", /abierta|solap/i);
    assert.match(add(day, "CHECK_OUT", "2026-11-17 12:00") ?? "", /sin entrada|solap/i);
    assert.ok(add(day, "CHECK_IN", "2026-11-17 07:00"));
    assert.ok(add(day, "CHECK_OUT", "2026-11-17 17:00"));
    assert.ok(add([], "CHECK_OUT", "2026-11-17 17:00"));
    assert.match(add([IN("2026-11-17 08:00")], "CHECK_OUT", "2026-11-18 08:00") ?? "", /16/);
  });

  it("validates an edited time the same way and allows validating a rejected mark", () => {
    const marks = [IN("2026-11-17 08:00", { id: "a" }), OUT("2026-11-17 17:00", { id: "b" })];
    const edit = (id: string, type: "CHECK_IN" | "CHECK_OUT", when: string) =>
      checkCorrection({ marks, change: { id, type, recordedAt: at(when) }, now });
    assert.equal(edit("b", "CHECK_OUT", "2026-11-17 18:00"), null);
    assert.ok(edit("b", "CHECK_OUT", "2026-11-17 07:00"));
    assert.ok(edit("a", "CHECK_IN", "2026-11-17 18:00"));
    const rejected = [marks[0], OUT("2026-11-17 17:00", { id: "c", validationStatus: "LOW_CONFIDENCE" })];
    assert.equal(checkCorrection({ marks: rejected, change: { id: "c", type: "CHECK_OUT", recordedAt: at("2026-11-17 17:00") }, now }), null);
  });
});
