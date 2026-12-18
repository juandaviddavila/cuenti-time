import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { toFivePointsFromMediaPipe } from "../src/lib/ai/face-align";
import { pickPrimaryFace } from "../src/lib/ai/primary-face";
import { wasJustMarked } from "../src/lib/just-marked";
import { decideFaceMatch } from "../src/lib/face-match-threshold";

const box = (x: number, width: number) => ({ x, y: 0, width, height: width });

describe("MediaPipe five points", () => {
  it("returns the eye on the image left first, as ArcFace expects", () => {
    const landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    landmarks[468] = { x: 0.4, y: 0.4 };
    landmarks[473] = { x: 0.6, y: 0.4 };
    const points = toFivePointsFromMediaPipe(landmarks, 100, 100);
    assert.ok(points);
    assert.equal(points[0].x, 40);
    assert.equal(points[1].x, 60);
  });
});

describe("primary face", () => {
  it("takes the closest person and ignores a smaller neighbour", () => {
    assert.deepEqual(pickPrimaryFace([box(400, 90), box(100, 200)]), {
      index: 1,
      crowded: false,
    });
  });

  it("flags two people at about the same distance", () => {
    assert.deepEqual(pickPrimaryFace([box(0, 200), box(300, 190)]), {
      index: 0,
      crowded: true,
    });
  });

  it("returns null without faces", () => {
    assert.equal(pickPrimaryFace([]), null);
  });
});

describe("person lingering after a mark", () => {
  const last = { employeeId: "1", at: 1_000 };
  it("ignores only that person and only for a short while", () => {
    assert.equal(wasJustMarked(last, "1", 5_000), true);
    assert.equal(wasJustMarked(last, "2", 5_000), false);
    assert.equal(wasJustMarked(last, "1", 40_000), false);
    assert.equal(wasJustMarked(null, "1", 5_000), false);
  });
});

describe("match decision", () => {
  const decide = (bestDistance: number, secondDistance: number | null, companyThreshold = 0.5) =>
    decideFaceMatch({ bestDistance, secondDistance, companyThreshold });

  it("keeps accepting strong matches", () => {
    assert.equal(decide(0.37, 0.88).ok, true);
    assert.equal(decide(0.37, null).ok, true);
  });

  it("accepts a weaker match only when everybody else is far away", () => {
    assert.equal(decide(0.57, 0.9).ok, true);
    assert.equal(decide(0.57, 0.7).ok, false);
    assert.equal(decide(0.57, null).ok, false);
  });

  it("never accepts a stranger, not even a lookalike", () => {
    assert.equal(decide(0.594, 0.97).ok, false);
    assert.equal(decide(0.66, 0.95).ok, false);
    assert.equal(decide(0.87, 0.95).ok, false);
  });

  it("still refuses two similar candidates", () => {
    assert.equal(decide(0.45, 0.5).reason, "ambiguous");
  });

  it("respects a stricter company threshold", () => {
    assert.equal(decide(0.5, 0.95, 0.3).ok, false);
    assert.equal(decide(0.4, 0.95, 0.3).ok, false);
  });

  it("can require the strict rule, as duplicate checks do", () => {
    const decision = decideFaceMatch({
      bestDistance: 0.57,
      secondDistance: 0.9,
      companyThreshold: 0.5,
      strict: true,
    });
    assert.equal(decision.ok, false);
  });
});
