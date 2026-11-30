import { zonedDateTimeToUtc } from "../../src/lib/timezone";

export const BOGOTA = "America/Bogota";

/** Instant of a Bogota (or `zone`) wall clock written as "yyyy-MM-dd HH:mm". */
export function at(local: string, zone: string = BOGOTA): Date {
  const [day, time] = local.split(" ");
  return zonedDateTimeToUtc(day, time, zone);
}

let sequence = 0;

export function mark(
  type: "CHECK_IN" | "CHECK_OUT",
  local: string,
  extra: { id?: string; validationStatus?: string; manualBy?: string | null; validatedAt?: Date | null; annulledAt?: Date | null } = {}
) {
  sequence += 1;
  return {
    id: extra.id ?? String(sequence),
    type,
    recordedAt: at(local),
    validationStatus: extra.validationStatus ?? "SUCCESS",
    manualBy: extra.manualBy ?? null,
    validatedAt: extra.validatedAt ?? null,
    annulledAt: extra.annulledAt ?? null,
  };
}
export const IN = (local: string, extra?: Parameters<typeof mark>[2]) => mark("CHECK_IN", local, extra);
export const OUT = (local: string, extra?: Parameters<typeof mark>[2]) => mark("CHECK_OUT", local, extra);
