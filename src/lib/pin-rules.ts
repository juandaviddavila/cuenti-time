/** Rules of the PIN that confirms a doubtful face. No server or browser code. */

export const PIN_LENGTH = 4;
export const PIN_PATTERN = /^\d{4}$/;

/**
 * Cosine distance up to which a face is "similar, not certain" and a PIN can
 * settle it. On 310 people with three enrolled photos, 99.67% of the owners stay
 * below it and only 0.017% of the other people do.
 */
export const PIN_CONFIRM_MAX_DISTANCE = 0.7;

/**
 * The owner may be slightly farther than the nearest employee (a twin measured
 * 0.096), but not clearly behind somebody else.
 */
export const PIN_MAX_GAP_TO_NEAREST = 0.12;

/** Doubtful scans in a row before offering the PIN; most are solved by the next frame. */
export const PIN_OFFER_AFTER_DOUBTS = 3;

/** PINs anybody would try first: one repeated digit, or a straight run. */
export function isWeakPin(pin: string): boolean {
  return /^(\d)\1*$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin);
}

export function isDoubtfulDistance(distance: number): boolean {
  return Number.isFinite(distance) && distance < PIN_CONFIRM_MAX_DISTANCE;
}

/**
 * The PIN never replaces the face: its owner must look like the person in front
 * of the camera, and that person must not be clearly another employee.
 * An administrator can let an employee the camera never recognizes mark with the
 * PIN alone (`pinOnly`); the face is still photographed and must not be clearly
 * another employee.
 */
export function canPinConfirm(input: {
  ownerId: string;
  ownerDistance: number | null;
  /** Distance to the closest employee, who may be the owner. */
  nearestDistance: number;
  /** Employee the face alone identifies with certainty, if any. */
  certainEmployeeId: string | null;
  /** The owner may mark with the PIN alone. */
  pinOnly?: boolean;
}): boolean {
  if (input.ownerDistance === null) return false;
  const notAnotherEmployee =
    input.certainEmployeeId === null || input.certainEmployeeId === input.ownerId;
  if (input.pinOnly) return notAnotherEmployee;
  if (!isDoubtfulDistance(input.ownerDistance)) return false;
  if (input.ownerDistance - input.nearestDistance > PIN_MAX_GAP_TO_NEAREST) return false;
  return notAnotherEmployee;
}
