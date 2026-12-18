/**
 * Someone who lingers after marking is ignored for this long, instead of showing
 * a "wait N minutes" error that blocks the next person in line.
 */
export const JUST_MARKED_MS = 30_000;

export interface JustMarked {
  employeeId: string;
  at: number;
}

export function wasJustMarked(
  last: JustMarked | null,
  employeeId: string,
  now: number = Date.now()
): boolean {
  return last !== null && last.employeeId === employeeId && now - last.at < JUST_MARKED_MS;
}
