import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { summarizeFaceTest, type FaceTestAttempt, type FaceTestOutcome } from "../src/lib/face-test-summary";

const attempts = (outcome: FaceTestOutcome, total: number, milliseconds = 1000): FaceTestAttempt[] =>
  Array.from({ length: total }, () => ({ outcome, shown: null, distance: null, milliseconds, at: "" }));

describe("face test verdict", () => {
  it("fails on a single wrong person, even with few attempts", () => {
    const summary = summarizeFaceTest([...attempts("right", 5), ...attempts("wrong_person", 1)]);
    assert.equal(summary.verdict, "fail");
    assert.equal(summary.wrongPerson, 1);
  });
  it("does not conclude anything with few attempts", () => {
    assert.equal(summarizeFaceTest(attempts("right", 19)).verdict, "insufficient");
    assert.equal(summarizeFaceTest([]).recognizedPercent, null);
  });
  it("passes when it is right, complete and fast", () => {
    const summary = summarizeFaceTest([...attempts("right", 20), ...attempts("stranger_ignored", 5)]);
    assert.equal(summary.verdict, "pass");
    assert.equal(summary.recognizedPercent, 100);
    assert.equal(summary.medianSeconds, 1);
  });
  it("asks to improve when it misses people or is slow", () => {
    assert.equal(summarizeFaceTest([...attempts("right", 18), ...attempts("missed", 2)]).verdict, "improve");
    assert.equal(summarizeFaceTest(attempts("right", 20, 5000)).verdict, "improve");
  });
});
