import { z } from "zod";

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const MAX_LUNCH_TOLERANCE = 120;
const MIN_LUNCH_MINUTES = 10;
const MAX_LUNCH_MINUTES = 240;

const time = z.string().regex(TIME, "Formato inválido (HH:MM)").nullish();
const tolerance = z
  .number()
  .int()
  .min(0, "Mínimo 0 minutos")
  .max(MAX_LUNCH_TOLERANCE, `Máximo ${MAX_LUNCH_TOLERANCE} minutos`)
  .optional();

/** Lunch columns of a shift, shared by the endpoints and the form. */
export const lunchFields = {
  lunchMode: z.enum(["FLEXIBLE", "STRICT"]).nullish(),
  lunchStart: time,
  lunchEnd: time,
  lunchAltStart: time,
  lunchAltEnd: time,
  lunchReturnTolerance: tolerance,
  lunchEarlyTolerance: tolerance,
  lunchRequired: z.boolean().optional(),
};

export interface LunchTimes {
  lunchMode?: string | null;
  lunchStart?: string | null;
  lunchEnd?: string | null;
  lunchAltStart?: string | null;
  lunchAltEnd?: string | null;
}

const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

function durationProblem(start: string, end: string): string | null {
  const minutes = (minutesOf(end) - minutesOf(start) + 1440) % 1440;
  return minutes < MIN_LUNCH_MINUTES || minutes > MAX_LUNCH_MINUTES
    ? `El almuerzo debe durar entre ${MIN_LUNCH_MINUTES} minutos y ${MAX_LUNCH_MINUTES / 60} horas`
    : null;
}

/** First problem per field; nothing is required while lunch is off. */
export function lunchProblems(data: LunchTimes): { path: keyof LunchTimes; message: string }[] {
  if (!data.lunchMode) return [];
  const problems: { path: keyof LunchTimes; message: string }[] = [];
  const { lunchStart, lunchEnd, lunchAltStart, lunchAltEnd } = data;
  if (!lunchStart) problems.push({ path: "lunchStart", message: "Indique la hora de salida" });
  if (!lunchEnd) problems.push({ path: "lunchEnd", message: "Indique la hora de regreso" });
  if (lunchStart && lunchEnd) {
    const message = durationProblem(lunchStart, lunchEnd);
    if (message) problems.push({ path: "lunchEnd", message });
  }
  if (Boolean(lunchAltStart) !== Boolean(lunchAltEnd)) {
    problems.push({
      path: lunchAltStart ? "lunchAltEnd" : "lunchAltStart",
      message: "Complete las dos horas o deje ambas vacías",
    });
  }
  if (lunchAltStart && lunchAltEnd) {
    const message = durationProblem(lunchAltStart, lunchAltEnd);
    if (message) problems.push({ path: "lunchAltEnd", message });
    if (lunchAltStart === lunchStart) {
      problems.push({ path: "lunchAltStart", message: "Debe ser distinta de la primera" });
    }
  }
  return problems;
}

export function refineLunch(data: LunchTimes, ctx: z.RefinementCtx): void {
  for (const { path, message } of lunchProblems(data)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: [path] });
  }
}
