import { openEntry, isComputableMark } from "@/lib/attendance/pairing";
import { type AttendanceRecord, type AttendanceType } from "@/types/attendance";

export interface AttendanceWindowDecision {
  type: AttendanceType;
}

export interface AttendanceWindowError {
  error: string;
  minutesRemaining: number;
}

export type AttendanceWindowResult = AttendanceWindowDecision | AttendanceWindowError;

export type RecentAttendanceRecord = Pick<AttendanceRecord, "id" | "type" | "recordedAt"> & {
  validationStatus?: string | null;
  validatedAt?: string | null;
};

function formatWaitMessage(kind: "Entrada" | "Salida", remainingMinutes: number): string {
  if (remainingMinutes >= 1) {
    const rounded = Math.ceil(remainingMinutes * 10) / 10;
    return `${kind} reciente, espere ${rounded} minutos`;
  }
  const seconds = Math.max(1, Math.ceil(remainingMinutes * 60));
  return `${kind} reciente, espere ${seconds} segundos`;
}

/**
 * Proposes the next mark from the recent ones: a check-out while an entry is
 * open (also from the previous day, up to 16 h), otherwise a check-in.
 */
export function decideAttendanceMarkType(
  records: readonly (Omit<RecentAttendanceRecord, "id"> & { id?: string })[],
  windowMinutes: number,
  now: Date = new Date()
): AttendanceWindowResult {
  const marks = records
    .map((r) => ({ ...r, recordedAt: new Date(r.recordedAt) }))
    .filter(isComputableMark)
    .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  const last = marks[marks.length - 1];
  if (!last) return { type: "CHECK_IN" };

  const minutesSince = (now.getTime() - last.recordedAt.getTime()) / 60000;
  if (minutesSince < windowMinutes) {
    const remaining = windowMinutes - minutesSince;
    return {
      error: formatWaitMessage(last.type === "CHECK_IN" ? "Entrada" : "Salida", remaining),
      minutesRemaining: remaining,
    };
  }

  // A client clock slightly behind the server must still see the last mark.
  const asOf = new Date(Math.max(now.getTime(), last.recordedAt.getTime()));
  return { type: openEntry(marks, asOf) ? "CHECK_OUT" : "CHECK_IN" };
}

export async function fetchRecentAttendanceRecords(
  employeeId: string
): Promise<RecentAttendanceRecord[]> {
  const res = await fetch(
    `/api/attendance?employeeId=${encodeURIComponent(employeeId)}&pageSize=20`
  );
  if (!res.ok) return [];
  const data = await res.json() as { data?: RecentAttendanceRecord[] };
  return data.data ?? [];
}
