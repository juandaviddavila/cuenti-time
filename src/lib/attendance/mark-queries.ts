import type { Prisma } from "@prisma/client";
import type { PairingMark } from "@/lib/attendance/pairing";
import { bigintToString } from "@/lib/bigint";

/** Annulled marks stay stored as evidence; every ordinary read excludes them. */
export const ACTIVE_MARKS = { annulledAt: null } as const;

/** Enough to cover any session (16 h) that could touch the instant. */
const NEIGHBOURHOOD_MS = 48 * 3_600_000;

/**
 * Serializes every write of one employee's marks until the transaction ends, so
 * that what is checked is still true when it is stored. Call it before reading.
 */
export async function lockEmployeeMarks(
  tx: Pick<Prisma.TransactionClient, "$executeRaw">,
  employeeId: bigint
): Promise<void> {
  const key = `attendance-marks:${employeeId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

/** Active marks of one employee around one or more instants, ready to pair. */
export async function loadMarksAround(
  db: Pick<Prisma.TransactionClient, "attendanceRecord">,
  scope: { companyId: bigint; employeeId: bigint },
  ...instants: Date[]
): Promise<PairingMark[]> {
  const times = instants.map((instant) => instant.getTime());
  const records = await db.attendanceRecord.findMany({
    where: {
      ...scope,
      ...ACTIVE_MARKS,
      recordedAt: {
        gte: new Date(Math.min(...times) - NEIGHBOURHOOD_MS),
        lte: new Date(Math.max(...times) + NEIGHBOURHOOD_MS),
      },
    },
    select: { id: true, type: true, recordedAt: true, validationStatus: true, validatedAt: true },
  });
  return records.map((record) => ({ ...record, id: bigintToString(record.id) }));
}
