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
  /** Fix the current time (tests, SSR). Defaults to now. */
  now?: Date;
  /** Locale for formatted times. Defaults to the runtime locale. */
  locale?: string;
}

export interface OverlapWindow {
  start: Date;
  end: Date;
  /** `start` formatted as a time in the viewer's time zone, e.g. "11:30 PM". */
  startInViewer: string;
  /** `end` formatted as a time in the viewer's time zone. */
  endInViewer: string;
  /** Weekday of `start` in the viewer's time zone, e.g. "Mon". */
  startDayInViewer: string;
  /** Whole minutes from `now` until `start` (negative once started). */
  startsInMinutes: number;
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
  window: OverlapWindow | null;
  /** The next working window to start after now (skips non-working days); null only when `workDays` is empty. */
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

/** Throws an Error for an invalid time zone, time string or `workDays`. */
export function getOverlap(options: OverlapOptions): OverlapResult;
export function offsetMinutes(date: Date, timeZone: string): number;
export function zonedTimeToDate(
  fields: { year: number; month: number; day: number; hour?: number; minute?: number },
  timeZone: string,
): Date;
export function wallClock(date: Date, timeZone: string): WallClock;
export function viewerTimeZone(): string;
export function isValidTimeZone(timeZone: unknown): boolean;
export function parseHm(value: string): number;
