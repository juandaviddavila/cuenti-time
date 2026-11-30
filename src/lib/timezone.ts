/**
 * Single source of truth for time zone conversions.
 *
 * Timestamps are stored and served in UTC; every wall-clock value shown or
 * compared is derived from an explicit IANA zone, never from the zone of the
 * running process. Pure module: used by the server, the browser and the MCP.
 *
 * A "date key" is a calendar day written as yyyy-MM-dd.
 */

export const DEFAULT_TIMEZONE = "America/Bogota";

export interface DateRange {
  gte?: Date;
  lte?: Date;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** The HR engine repeats the same conversions for every employee and day. */
const CACHE_LIMIT = 20_000;

function memoize<T>(cache: Map<string, T>, key: string, compute: () => T): T {
  let value = cache.get(key);
  if (value === undefined) {
    value = compute();
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(key, value);
  }
  return value;
}

const instantCache = new Map<string, number>();
const calendarKeyCache = new Map<string, string>();
const validityCache = new Map<string, boolean>();
const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Accepts IANA names only; fixed offsets such as "+05:00" are rejected. */
export function isValidTimeZone(value: string): boolean {
  let valid = validityCache.get(value);
  if (valid === undefined) {
    valid = /^[A-Za-z]/.test(value);
    if (valid) {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: value });
      } catch {
        valid = false;
      }
    }
    validityCache.set(value, valid);
  }
  return valid;
}

/** Zone of the running browser (or process). */
export function browserTimeZone(): string {
  return resolveTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
}

export function resolveTimeZone(value?: string | null): string {
  return value && isValidTimeZone(value) ? value : DEFAULT_TIMEZONE;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(date: Date, timeZone: string): WallClock {
  const zone = resolveTimeZone(timeZone);
  let formatter = formatterCache.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(zone, formatter);
  }
  const values: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return values as unknown as WallClock;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Calendar day of a Date read in UTC. */
function utcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dateKeyToUtcMs(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function dateKeyInZone(date: Date, timeZone: string): string {
  const w = wallClock(date, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

export function todayDateKey(timeZone: string, now: Date = new Date()): string {
  return dateKeyInZone(now, timeZone);
}

/** "HH:mm" (24 h) in the zone. */
export function formatTimeInZone(date: Date, timeZone: string): string {
  const w = wallClock(date, timeZone);
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

/** "yyyy-MM-dd HH:mm" in the zone. */
export function formatDateTimeInZone(date: Date, timeZone: string): string {
  return `${dateKeyInZone(date, timeZone)} ${formatTimeInZone(date, timeZone)}`;
}

/** Value for an `<input type="datetime-local">` showing the zone wall clock. */
export function toDateTimeLocalInZone(date: Date, timeZone: string): string {
  return `${dateKeyInZone(date, timeZone)}T${formatTimeInZone(date, timeZone)}`;
}

function offsetMs(instant: number, timeZone: string): number {
  const w = wallClock(new Date(instant), timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * UTC instant of a wall-clock time in the zone. DST safe: a repeated time
 * resolves to its first occurrence and a skipped time moves forward.
 */
export function zonedDateTimeToUtc(dateKey: string, time: string, timeZone: string): Date {
  return new Date(
    memoize(instantCache, `${timeZone}|${dateKey}|${time}`, () =>
      wallClockToInstant(dateKey, time, timeZone)
    )
  );
}

function wallClockToInstant(dateKey: string, time: string, timeZone: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  const naive = dateKeyToUtcMs(dateKey) + (hours * 60 + minutes) * MINUTE_MS;
  const before = offsetMs(naive - DAY_MS, timeZone);
  const after = offsetMs(naive + DAY_MS, timeZone);
  const candidates = [naive - before, naive - after]
    .filter((instant) => offsetMs(instant, timeZone) === naive - instant)
    .sort((a, b) => a - b);
  return candidates[0] ?? naive - before;
}

/** Converts a `datetime-local` value ("yyyy-MM-ddTHH:mm") read in the zone. */
export function dateTimeLocalToUtc(value: string, timeZone: string): Date {
  const [dateKey, time = "00:00"] = value.split("T");
  return zonedDateTimeToUtc(dateKey, time, timeZone);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  return utcDateKey(new Date(dateKeyToUtcMs(dateKey) + days * DAY_MS));
}

/** First and last instant of the calendar day in the zone (inclusive). */
export function zonedDayRange(dateKey: string, timeZone: string): { start: Date; end: Date } {
  const start = zonedDateTimeToUtc(dateKey, "00:00", timeZone);
  const next = zonedDateTimeToUtc(addDaysToDateKey(dateKey, 1), "00:00", timeZone);
  return { start, end: new Date(next.getTime() - 1) };
}

/** Instant range covering the calendar days `from`..`to`; either end may be open. */
export function zonedDateRange(
  from: string | null | undefined,
  to: string | null | undefined,
  timeZone: string
): DateRange {
  return {
    ...(from ? { gte: zonedDayRange(from, timeZone).start } : {}),
    ...(to ? { lte: zonedDayRange(to, timeZone).end } : {}),
  };
}

export function dateKeyRange(from: string, to: string): string[] {
  const keys: string[] = [];
  for (let key = from; key <= to; key = addDaysToDateKey(key, 1)) keys.push(key);
  return keys;
}

export function monthRange(dateKey: string): { from: string; to: string } {
  const [year, month] = dateKey.split("-").map(Number);
  return {
    from: `${dateKey.slice(0, 7)}-01`,
    to: utcDateKey(new Date(Date.UTC(year, month, 0))),
  };
}

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export type WeekdayKey = (typeof WEEKDAYS)[number];

export function weekdayKey(dateKey: string): WeekdayKey {
  return WEEKDAYS[new Date(dateKeyToUtcMs(dateKey)).getUTCDay()];
}

const dateKeyTexts = new Map<string, string>();

/** Localized text (es-CO by default) for a calendar day. */
export function formatDateKey(
  dateKey: string,
  options: Intl.DateTimeFormatOptions,
  locale = "es-CO"
): string {
  return memoize(dateKeyTexts, `${locale}|${JSON.stringify(options)}|${dateKey}`, () =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(
      new Date(dateKeyToUtcMs(dateKey))
    )
  );
}

/**
 * Calendar day of a calendar-date field (incident date, shift assignment dates,
 * hire date). Those are stored either as a date-only UTC midnight or as the
 * local midnight of the browser that saved them, so any value on a quarter-hour
 * boundary is rounded to the nearest midnight. Other values are real instants
 * and belong to their day in `timeZone`.
 */
export function calendarDateKey(value: Date, timeZone: string): string {
  return memoize(calendarKeyCache, `${timeZone}|${value.getTime()}`, () =>
    readCalendarDateKey(value, timeZone)
  );
}

function readCalendarDateKey(value: Date, timeZone: string): string {
  const looksLikeMidnight =
    value.getTime() % (15 * MINUTE_MS) === 0 &&
    formatTimeInZone(value, timeZone) !== "00:00";
  return looksLikeMidnight
    ? utcDateKey(new Date(value.getTime() + DAY_MS / 2))
    : dateKeyInZone(value, timeZone);
}

export function isCalendarDateInRange(
  value: Date,
  timeZone: string,
  from?: string | null,
  to?: string | null
): boolean {
  const key = calendarDateKey(value, timeZone);
  return (!from || key >= from) && (!to || key <= to);
}

/** Stored values that may belong to the calendar days `from`..`to` (padded). */
export function calendarQueryRange(from?: string | null, to?: string | null): DateRange {
  return {
    ...(from ? { gte: new Date(dateKeyToUtcMs(from) - 2 * DAY_MS) } : {}),
    ...(to ? { lte: new Date(dateKeyToUtcMs(to) + 3 * DAY_MS) } : {}),
  };
}

/** Process-local midnight of a calendar-date field, for browser date pickers. */
export function calendarDateToLocalDate(value: Date, timeZone: string): Date {
  const [year, month, day] = calendarDateKey(value, timeZone).split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Reads a date query parameter. "yyyy-MM-dd" is taken as written (overflowing
 * days roll over); any other parsable value is read as a calendar date.
 */
export function parseDateParam(value: string, timeZone: string): string | null {
  const trimmed = value.trim();
  const match = DATE_KEY_RE.exec(trimmed);
  if (match) {
    return utcDateKey(
      new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    );
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : calendarDateKey(parsed, timeZone);
}

export function timeZoneOffsetLabel(timeZone: string, now: Date = new Date()): string {
  const minutes = Math.round(offsetMs(now.getTime(), timeZone) / MINUTE_MS);
  const absolute = Math.abs(minutes);
  return `GMT${minutes < 0 ? "-" : "+"}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

export function timeZoneOptionLabel(timeZone: string, now: Date = new Date()): string {
  return `(${timeZoneOffsetLabel(timeZone, now)}) ${timeZone}`;
}

export interface TimeZoneOption {
  value: string;
  label: string;
}

/** Selectable zones ordered by offset; `include` keeps stored aliases listed. */
export function listTimeZoneOptions(include: string[] = []): TimeZoneOption[] {
  const zones = new Set<string>([
    ...Intl.supportedValuesOf("timeZone"),
    DEFAULT_TIMEZONE,
    "UTC",
    ...include.filter(isValidTimeZone),
  ]);
  const now = new Date();
  return Array.from(zones)
    .map((value) => ({ value, offset: offsetMs(now.getTime(), value) }))
    .sort((a, b) => a.offset - b.offset || a.value.localeCompare(b.value))
    .map(({ value }) => ({ value, label: timeZoneOptionLabel(value, now) }));
}
