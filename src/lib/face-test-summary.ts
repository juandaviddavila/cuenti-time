/** Outcome of one attempt, confirmed by the person standing at the camera. */
export type FaceTestOutcome =
  | "right"
  | "wrong_person"
  | "missed"
  | "stranger_ignored";

export interface FaceTestAttempt {
  outcome: FaceTestOutcome;
  /** Name the system showed, if any. */
  shown: string | null;
  distance: number | null;
  milliseconds: number;
  at: string;
}

export interface FaceTestSummary {
  attempts: number;
  right: number;
  wrongPerson: number;
  missed: number;
  strangersIgnored: number;
  /** Share of registered people recognized as themselves, 0-100. */
  recognizedPercent: number | null;
  medianSeconds: number | null;
  slowestSeconds: number | null;
  verdict: "insufficient" | "fail" | "improve" | "pass";
}

export const FACE_TEST_MIN_ATTEMPTS = 20;
const PASS_PERCENT = 95;
const PASS_SECONDS = 3;

export function summarizeFaceTest(attempts: readonly FaceTestAttempt[]): FaceTestSummary {
  const count = (outcome: FaceTestOutcome) =>
    attempts.filter((attempt) => attempt.outcome === outcome).length;
  const right = count("right");
  const wrongPerson = count("wrong_person");
  const missed = count("missed");
  const registered = right + wrongPerson + missed;
  const times = attempts
    .filter((attempt) => attempt.outcome === "right")
    .map((attempt) => attempt.milliseconds / 1000)
    .sort((a, b) => a - b);
  const recognizedPercent = registered > 0 ? (100 * right) / registered : null;
  const medianSeconds = times.length > 0 ? times[Math.floor((times.length - 1) / 2)] : null;

  let verdict: FaceTestSummary["verdict"] = "pass";
  if (wrongPerson > 0) verdict = "fail";
  else if (attempts.length < FACE_TEST_MIN_ATTEMPTS) verdict = "insufficient";
  else if (
    recognizedPercent === null ||
    recognizedPercent < PASS_PERCENT ||
    medianSeconds === null ||
    medianSeconds > PASS_SECONDS
  ) {
    verdict = "improve";
  }

  return {
    attempts: attempts.length,
    right,
    wrongPerson,
    missed,
    strangersIgnored: count("stranger_ignored"),
    recognizedPercent,
    medianSeconds,
    slowestSeconds: times.length > 0 ? times[times.length - 1] : null,
    verdict,
  };
}
