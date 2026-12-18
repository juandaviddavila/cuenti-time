import type { LunchMoment } from "@/lib/attendance/lunch-mark";

/** What the tablet says after a mark. */
export function markTitle(type: "CHECK_IN" | "CHECK_OUT", lunch: LunchMoment | null): string {
  if (lunch?.moment === "OUT") return "Salida a almuerzo";
  if (lunch?.moment === "BACK") return "Regreso de almuerzo";
  return type === "CHECK_IN" ? "Entrada registrada" : "Salida registrada";
}
