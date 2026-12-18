import { createHmac, randomInt } from "crypto";
import { prisma } from "@/lib/prisma";
import { bigintToString } from "@/lib/bigint";
import { findNearestEmployees, resolveCompanyThreshold, type FaceGalleryRow } from "@/lib/face-gallery";
import { decideFaceMatch } from "@/lib/face-match-threshold";
import { canPinConfirm, isWeakPin, PIN_LENGTH } from "@/lib/pin-rules";
import { isRateLimited, rateLimit } from "@/lib/rate-limit";

const FAILURES = { limit: 5, windowMs: 10 * 60_000 };

function pinKey(): string {
  const key = process.env.API_TOKEN_ENCRYPTION_KEY?.trim() || process.env.JWT_SECRET?.trim();
  if (!key) throw new Error("API_TOKEN_ENCRYPTION_KEY or JWT_SECRET is required to protect PINs");
  return key;
}

/**
 * Four digits are trivial to guess from a plain hash, so the hash is keyed with
 * a server secret. Being deterministic also keeps PINs unique per company.
 */
export function hashEmployeePin(companyId: bigint, pin: string): string {
  return createHmac("sha256", pinKey()).update(`employee-pin:${companyId}:${pin}`).digest("hex");
}

export function randomPin(): string {
  for (;;) {
    const pin = String(randomInt(10 ** PIN_LENGTH)).padStart(PIN_LENGTH, "0");
    if (!isWeakPin(pin)) return pin;
  }
}

export type PinVerification =
  | { status: "ok"; employee: FaceGalleryRow }
  | { status: "rejected" | "locked"; nearest: FaceGalleryRow | null };

/** Checks the PIN and the face together; neither is enough on its own. */
export async function verifyEmployeePin(input: {
  companyId: bigint;
  pin: string;
  descriptor: number[];
}): Promise<PinVerification> {
  const { companyId, descriptor } = input;
  const [nearest, companyThreshold, record] = await Promise.all([
    findNearestEmployees(descriptor, { companyId, limit: 2 }),
    resolveCompanyThreshold(companyId),
    prisma.employeePin.findUnique({
      where: { companyId_pinHash: { companyId, pinHash: hashEmployeePin(companyId, input.pin) } },
      select: { employeeId: true },
    }),
  ]);
  const [best, second] = nearest;

  // Failures count against the face, so nobody can block the rest of the line.
  const failuresKey = `employee-pin:${companyId}:${best?.employeeId ?? "unknown"}`;
  if (isRateLimited(failuresKey, FAILURES)) return { status: "locked", nearest: best ?? null };

  const reject = (): PinVerification => {
    rateLimit(failuresKey, FAILURES);
    return { status: "rejected", nearest: best ?? null };
  };
  if (!best || !record) return reject();

  const ownerId = bigintToString(record.employeeId);
  const owner =
    nearest.find((row) => row.employeeId === ownerId) ??
    (await findNearestEmployees(descriptor, { companyId, employeeId: record.employeeId, limit: 1 }))[0];
  const certain = decideFaceMatch({
    bestDistance: best.distance,
    secondDistance: second?.distance ?? null,
    companyThreshold,
  }).ok;

  if (
    !owner ||
    !canPinConfirm({
      ownerId: owner.employeeId,
      ownerDistance: owner.distance,
      certainEmployeeId: certain ? best.employeeId : null,
    })
  ) {
    return reject();
  }
  return { status: "ok", employee: owner };
}
