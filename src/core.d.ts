/** Weekday number: 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface OverlapOptions {
  /** Host IANA time zone, e.g. "Asia/Kolkata". */
  timeZone: string;
  /** Host working day start, "HH:MM" (default "09:00"). */
  start?: string;
  /** Host working day end, "HH:MM" (default "17:00"). Earlier than (or equal to) `start` = overnight. "24:00" = midnight. */
  end?: string;
  /** Host working weekdays, 0 = Sunday (default Mon–Fri). A window belongs to the day it starts on. */
  workDays?: number[];
  /** Viewer IANA time zone. Defaults to the device's time zone. */
  viewerTimeZone?: string;
  /** Viewer's own working hours, used for `overlapMinutes` (default 09:00–17:00). */
  viewerHours?: { start?: string; end?: string };
  /**
   * Fix the current time (tests, SSR): a Date, milliseconds since 1970, or an ISO 8601 string
   * such as "2026-11-16T17:30:00Z" (a string with no offset is read as the device's local time,
   * a date alone as midnight UTC). Defaults to now. Anything else throws.
   */
  now?: Date | number | string;
  /** Locale for formatted times. Defaults to the runtime locale. */
  locale?: string;
}

export interface OverlapWindow {
  start: Date;
  /** Always after `start`: a shift that falls entirely inside a DST gap is skipped. */
  end: Date;
  /** `start` formatted as a time in the viewer's time zone, e.g. "11:30 PM". */
  startInViewer: string;
  /** `end` formatted as a time in the viewer's time zone. */
  endInViewer: string;
  /** Weekday of `start` in the viewer's time zone, e.g. "Mon". */
  startDayInViewer: string;
  /** `start` formatted as a time in the host's time zone, e.g. "10:00 AM". */
  startInHost: string;
  /** `end` formatted as a time in the host's time zone. */
  endInHost: string;
  /** Weekday of `start` in the host's time zone, e.g. "Tue". Can differ from `startDayInViewer`. */
  startDayInHost: string;
  /** Minutes from `now` until `start`, rounded up to a whole minute: 0 during the first minute after the start, negative after that. Never -0. */
  startsInMinutes: number;
}

/** The window in progress: an `OverlapWindow` plus the time left in it. */
export interface CurrentWindow extends OverlapWindow {
  /** Minutes from `now` until `end`, rounded up to a whole minute, so always at least 1. */
  endsInMinutes: number;
}

export interface OverlapResult {
  hostTimeZone: string;
  viewerTimeZone: string;
  /** Both zones have the same UTC offset right now. */
  sameTimeZone: boolean;
  hostNow: string;
  viewerNow: string;
  /** `window` is not null. */
  isWorkingNow: boolean;
  /** The host's current calendar date is one of `workDays`. */
  isWorkDay: boolean;
  /** The working window in progress right now, or null when the host is off. */
  window: CurrentWindow | null;
  /** The next working window to start after now (skips non-working days and shifts that fall entirely inside a DST gap); null only when `workDays` is empty. */
  nextWindow: OverlapWindow | null;
  /** Minutes the host's working windows overlap the viewer's working window on the viewer's current date. */
  overlapMinutes: number;
  /** Viewer offset minus host offset, in minutes. */
  offsetDifferenceMinutes: number;
}

export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: Weekday;
}

/** Throws an Error for an invalid time zone, time string, `workDays` or `now`. */
export function getOverlap(options: OverlapOptions): OverlapResult;
export function offsetMinutes(date: Date, timeZone: string): number;
/**
 * Repeated local time → earlier occurrence; non-existent local time → moved forward by the gap.
 * Fields roll over like `Date.UTC` (so years 0–99 are read as 1900–1999). Offsets with seconds
 * (historical dates only) are rounded to the minute.
 */
export function zonedTimeToDate(
  fields: { year: number; month: number; day: number; hour?: number; minute?: number },
  timeZone: string,
): Date;
export function wallClock(date: Date, timeZone: string): WallClock;
export function viewerTimeZone(): string;
export function isValidTimeZone(timeZone: unknown): boolean;
export function parseHm(value: string): number;
