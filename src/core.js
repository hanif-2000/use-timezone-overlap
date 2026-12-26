// Time-zone math with no dependencies, built on Intl.DateTimeFormat.
// Handles half-hour and 45-minute offsets, daylight saving time and
// overnight working windows (e.g. 22:00–06:00).

const MINUTE = 60_000;
const DAY_MS = 86_400_000;

const partsCache = new Map();
function formatter(timeZone) {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** True if `timeZone` is a time zone the runtime's Intl accepts. */
export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone) return false;
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

function assertTimeZone(timeZone, name) {
  if (!isValidTimeZone(timeZone)) {
    throw new Error(`Invalid ${name} "${timeZone}" — use an IANA time zone name, e.g. "Asia/Kolkata"`);
  }
}

/** Wall-clock fields of an instant in a time zone. */
export function wallClock(date, timeZone) {
  const p = Object.fromEntries(formatter(timeZone).formatToParts(date).map((x) => [x.type, x.value]));
  return {
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour % 24, minute: +p.minute, second: +p.second,
    weekday: WEEKDAYS[p.weekday],
  };
}

/** Offset of a time zone from UTC at an instant, in minutes (e.g. +330 for India). */
export function offsetMinutes(date, timeZone) {
  const w = wallClock(date, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / MINUTE);
}

function wallAsUtc(t, timeZone) {
  const w = wallClock(new Date(t), timeZone);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
}

/**
 * The instant at which a wall-clock time occurs in a time zone.
 * Out-of-range fields roll over like `Date.UTC` (hour 24 = next day 00:00).
 * - A time that occurs twice (DST ends) resolves to the earlier occurrence.
 * - A time that does not exist (DST starts) moves forward by the length of the
 *   gap, e.g. 02:30 on a US spring-forward day → 03:30 (Temporal "compatible").
 */
export function zonedTimeToDate({ year, month, day, hour = 0, minute = 0 }, timeZone) {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const offsets = [
    ...new Set([naive - DAY_MS, naive, naive + DAY_MS].map((t) => offsetMinutes(new Date(t), timeZone))),
  ];
  const exact = offsets
    .map((o) => naive - o * MINUTE)
    .filter((t) => wallAsUtc(t, timeZone) === naive)
    .sort((a, b) => a - b);
  if (exact.length) return new Date(exact[0]);
  // In a gap: apply the offset from before the change, which lands after it.
  return new Date(naive - Math.min(...offsets) * MINUTE);
}

/** Parse "09:30" into minutes after midnight. Accepts 00:00–23:59 and exactly "24:00". */
export function parseHm(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value).trim());
  const h = m ? +m[1] : NaN;
  const min = m ? +m[2] : NaN;
  if (!m || min > 59 || h > 24 || (h === 24 && min !== 0)) {
    throw new Error(`Invalid time "${value}" — use HH:MM from 00:00 to 23:59 (or "24:00"), e.g. "09:30"`);
  }
  return h * 60 + min;
}

export function viewerTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(tz) ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

/** The calendar date `days` after `date` — pure calendar arithmetic, no time zones involved. */
function addDays({ year, month, day }, days) {
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

const dayNumber = ({ year, month, day }) => Date.UTC(year, month - 1, day) / DAY_MS;

/** The working window [start, end) that starts on calendar date `date` in `cfg.timeZone`. */
function windowOn(date, cfg) {
  const d = addDays(date, 0);
  const start = zonedTimeToDate({ ...d, hour: Math.floor(cfg.start / 60), minute: cfg.start % 60 }, cfg.timeZone);
  const endDate = addDays(d, cfg.end <= cfg.start ? 1 : 0); // overnight shift ends the next day
  const end = zonedTimeToDate({ ...endDate, hour: Math.floor(cfg.end / 60), minute: cfg.end % 60 }, cfg.timeZone);
  return { start, end, weekday: d.weekday };
}

function config(opts, name) {
  if (!opts?.timeZone) throw new Error(`${name} is required, e.g. "Asia/Kolkata"`);
  assertTimeZone(opts.timeZone, name);
  const start = parseHm(opts.start ?? '09:00');
  if (start === 1440) throw new Error('A working day cannot start at "24:00" — use "00:00"');
  const workDays = opts.workDays ?? [1, 2, 3, 4, 5];
  if (!Array.isArray(workDays) || workDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    throw new Error('workDays must be an array of weekday numbers 0–6 (0 = Sunday)');
  }
  return { timeZone: opts.timeZone, start, end: parseHm(opts.end ?? '17:00'), workDays };
}

const fmtCache = new Map();
const TIME = { hour: 'numeric', minute: '2-digit' };
function fmt(date, timeZone, locale, options = TIME) {
  const key = `${locale ?? ''}|${timeZone}|${options === TIME ? 't' : 'w'}`;
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { timeZone, ...options });
    fmtCache.set(key, f);
  }
  return f.format(date);
}

const WEEKDAY = { weekday: 'short' };
function describe(win, viewerTz, hostTz, locale, now) {
  return {
    start: win.start,
    end: win.end,
    startInViewer: fmt(win.start, viewerTz, locale),
    endInViewer: fmt(win.end, viewerTz, locale),
    startDayInViewer: fmt(win.start, viewerTz, locale, WEEKDAY),
    startInHost: fmt(win.start, hostTz, locale),
    endInHost: fmt(win.end, hostTz, locale),
    startDayInHost: fmt(win.start, hostTz, locale, WEEKDAY),
    startsInMinutes: Math.ceil((win.start.getTime() - now.getTime()) / MINUTE) || 0, // never -0
  };
}

// Rounded up, like startsInMinutes: a window in progress always has time left,
// so this is at least 1 ("online for another 1 min" with 20 seconds to go, never 0).
const minutesUntil = (date, now) => Math.ceil((date.getTime() - now.getTime()) / MINUTE) || 0;

// ISO 8601 only: other date strings are parsed differently from engine to engine.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** `now` as a Date: accepts a Date, epoch milliseconds or an ISO date string. */
function toDate(value) {
  if (value == null) return new Date();
  let date = null;
  if (typeof value === 'object' && typeof value.getTime === 'function') date = value;
  else if (typeof value === 'number') date = new Date(value);
  else if (typeof value === 'string' && ISO_DATE.test(value.trim())) date = new Date(value.trim());
  if (!date || Number.isNaN(date.getTime())) {
    throw new Error(`Invalid now "${String(value)}" — use a Date, milliseconds since 1970, or an ISO date string, e.g. "2026-11-16T17:30:00Z"`);
  }
  return date;
}

/**
 * Compare a host's working hours with a viewer's time zone.
 *
 * @param {object} options
 * @param {string} options.timeZone      Host IANA time zone, e.g. "Asia/Kolkata"
 * @param {string} [options.start]       Host working day start, "HH:MM" (default "09:00")
 * @param {string} [options.end]         Host working day end, "HH:MM" (default "17:00"); earlier than start = overnight
 * @param {number[]} [options.workDays]  Host working weekdays, 0 = Sunday (default Mon–Fri)
 * @param {string} [options.viewerTimeZone]  Defaults to the device's time zone
 * @param {{start?: string, end?: string}} [options.viewerHours]  Viewer's own working hours for the overlap (default 09:00–17:00)
 * @param {Date|number|string} [options.now]  A Date, epoch milliseconds or an ISO date string. Defaults to the current time
 * @param {string} [options.locale]      Locale for formatted times
 */
export function getOverlap(options) {
  const host = config(options, 'timeZone');
  const now = toDate(options.now);
  const viewerTz = options.viewerTimeZone ?? viewerTimeZone();
  const viewer = config(
    { timeZone: viewerTz, start: options.viewerHours?.start, end: options.viewerHours?.end },
    'viewerTimeZone',
  );
  const locale = options.locale;
  const t = now.getTime();
  const works = (w) => host.workDays.includes(w.weekday);
  // A shift that falls inside a DST gap can resolve to an empty or inverted
  // window (02:30–03:00 on a US spring-forward day → 03:30–03:00). Those are skipped.
  const real = (w) => w.end.getTime() > w.start.getTime();

  // A window belongs to the host calendar day it starts on, so an overnight
  // shift that started yesterday may still be running.
  const hostToday = addDays(wallClock(now, host.timeZone), 0);
  let current = null;
  for (const k of [-1, 0]) {
    const w = windowOn(addDays(hostToday, k), host);
    if (works(w) && real(w) && t >= w.start.getTime() && t < w.end.getTime()) current = w;
  }

  // Starts at yesterday: a start inside a DST gap that ends at midnight moves
  // into the next calendar day (Greenland: Saturday 23:30 → Sunday 00:30), so
  // yesterday's window may not have started yet. Looks two weeks ahead, so a
  // skipped shift on the only working day of the week still finds the next one.
  let next = null;
  for (let k = -1; k <= 15 && !next && host.workDays.length; k++) {
    const w = windowOn(addDays(hostToday, k), host);
    if (works(w) && real(w) && w.start.getTime() > t) next = w;
  }

  // Overlap with the viewer's working window on the viewer's current date.
  // Each host calendar date is visited once, so a day is never counted twice.
  const vDay = windowOn(wallClock(now, viewerTz), viewer);
  const first = addDays(wallClock(vDay.start, host.timeZone), -1);
  const last = dayNumber(wallClock(vDay.end, host.timeZone));
  let overlapMinutes = 0;
  for (let d = first; dayNumber(d) <= last; d = addDays(d, 1)) {
    if (!host.workDays.includes(d.weekday)) continue;
    const h = windowOn(d, host);
    const from = Math.max(h.start.getTime(), vDay.start.getTime());
    const to = Math.min(h.end.getTime(), vDay.end.getTime());
    if (to > from) overlapMinutes += Math.round((to - from) / MINUTE);
  }

  return {
    hostTimeZone: host.timeZone,
    viewerTimeZone: viewerTz,
    sameTimeZone: offsetMinutes(now, host.timeZone) === offsetMinutes(now, viewerTz),
    hostNow: fmt(now, host.timeZone, locale),
    viewerNow: fmt(now, viewerTz, locale),
    isWorkingNow: current !== null,
    isWorkDay: works(hostToday),
    window: current && { ...describe(current, viewerTz, host.timeZone, locale, now), endsInMinutes: minutesUntil(current.end, now) },
    nextWindow: next && describe(next, viewerTz, host.timeZone, locale, now),
    overlapMinutes,
    offsetDifferenceMinutes: offsetMinutes(now, viewerTz) - offsetMinutes(now, host.timeZone),
  };
}
