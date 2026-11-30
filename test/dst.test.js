import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getOverlap, zonedTimeToDate } from '../src/core.js';
import { refLocal, refIsWorking, refNextStart, refOverlap, transitions } from './reference.js';

const ALL = [0, 1, 2, 3, 4, 5, 6];
const MON_FRI = [1, 2, 3, 4, 5];
const m = (s) => +s.slice(0, 2) * 60 + +s.slice(3);

// --- Exact regressions for the 0.1.0 bugs -----------------------------------

test('overnight shift starting 23:30 the night before US spring-forward ends at 07:00, not a day later', () => {
  const now = new Date('2026-03-08T16:00:00Z'); // Sun 8 Mar, 12:00 EDT
  const r = getOverlap({ timeZone: 'America/New_York', start: '23:30', end: '07:00', workDays: ALL, viewerTimeZone: 'UTC', now });
  assert.equal(r.isWorkingNow, false); // 0.1.0: true (window ran until Mon 07:00)
  assert.equal(r.window, null);
  assert.equal(r.nextWindow.start.getTime(), refLocal(2026, 3, 8, m('23:30'), 'America/New_York'));
  // Saturday's shift itself: ends 07:00 EDT Sunday.
  const sat = getOverlap({ timeZone: 'America/New_York', start: '23:30', end: '07:00', workDays: ALL, viewerTimeZone: 'UTC', now: new Date('2026-03-08T10:00:00Z') });
  assert.equal(sat.window.end.getTime(), refLocal(2026, 3, 8, m('07:00'), 'America/New_York'));
});

test('overnight shift is still running at 00:30 on the day after spring-forward', () => {
  const now = new Date(refLocal(2026, 3, 9, 30, 'America/New_York')); // Mon 9 Mar 00:30 EDT
  const r = getOverlap({ timeZone: 'America/New_York', start: '22:00', end: '06:00', workDays: ALL, viewerTimeZone: 'UTC', now });
  assert.equal(r.isWorkingNow, true); // 0.1.0: false (looked at Saturday instead of Sunday)
  assert.equal(r.window.start.getTime(), refLocal(2026, 3, 8, m('22:00'), 'America/New_York'));
});

test('overlap is not counted twice on a fall-back day (Cairo, default Mon–Fri, viewer Riyadh)', () => {
  const now = new Date('2026-10-28T21:30:00Z'); // Thu 29 Oct 00:30 in both zones; Cairo falls back at 24:00
  const r = getOverlap({ timeZone: 'Africa/Cairo', viewerTimeZone: 'Asia/Riyadh', now });
  assert.equal(r.overlapMinutes, 480); // 0.1.0: 960
  assert.equal(r.overlapMinutes, refOverlap(now.getTime(), 'Africa/Cairo', '09:00', '17:00', MON_FRI, 'Asia/Riyadh'));
});

test('overlap is not counted twice on US / Sydney fall-back Sundays', () => {
  for (const [tz, y, mo, d, mins] of [
    ['America/New_York', 2026, 11, 1, 30], ['America/New_York', 2026, 11, 1, 23 * 60 + 30], ['Australia/Sydney', 2026, 4, 5, 30],
  ]) {
    const now = new Date(refLocal(y, mo, d, mins, tz));
    const r = getOverlap({ timeZone: tz, workDays: ALL, viewerTimeZone: tz, now });
    assert.equal(r.overlapMinutes, 480, `${tz} ${now.toISOString()}`); // 0.1.0: 960
  }
});

test('nonexistent local times move forward; repeated ones take the earlier occurrence', () => {
  const ny = (month, day, hour, minute) => zonedTimeToDate({ year: 2026, month, day, hour, minute }, 'America/New_York').toISOString();
  assert.equal(ny(3, 8, 2, 30), '2026-03-08T07:30:00.000Z'); // 02:30 doesn't exist → 03:30 EDT (0.1.0: 01:30 EST)
  assert.equal(ny(3, 8, 2, 0), '2026-03-08T07:00:00.000Z');
  assert.equal(ny(11, 1, 1, 30), '2026-11-01T05:30:00.000Z'); // first 01:30 (EDT), not the second (06:30Z)
  // Santiago skips 00:00–01:00 on 6 Sep 2026: midnight → 01:00 the same day (0.1.0: 23:00 the day before).
  const s = zonedTimeToDate({ year: 2026, month: 9, day: 6 }, 'America/Santiago');
  assert.equal(s.getTime(), refLocal(2026, 9, 6, 0, 'America/Santiago'));
  assert.equal(s.toISOString(), '2026-09-06T04:00:00.000Z');
  // Lord Howe's 30-minute DST gap (02:00 → 02:30) and Chatham's 02:45 → 03:45.
  assert.equal(zonedTimeToDate({ year: 2026, month: 10, day: 4, hour: 2, minute: 15 }, 'Australia/Lord_Howe').getTime(), refLocal(2026, 10, 4, 135, 'Australia/Lord_Howe'));
  assert.equal(zonedTimeToDate({ year: 2026, month: 9, day: 27, hour: 3 }, 'Pacific/Chatham').getTime(), refLocal(2026, 9, 27, 180, 'Pacific/Chatham'));
});

// --- Sweep around every 2026 DST transition ------------------------------------

const ZONES = [
  'America/New_York', 'Europe/London', 'Europe/Berlin', 'Australia/Sydney', 'Australia/Lord_Howe', 'Pacific/Auckland',
  'America/Santiago', 'Africa/Cairo', 'Asia/Jerusalem', 'America/Havana', 'Pacific/Chatham', 'America/St_Johns', 'Asia/Beirut',
];
const SHIFTS = [['09:00', '17:00'], ['22:00', '06:00'], ['23:30', '07:00'], ['18:00', '02:00'], ['02:30', '10:00']];

test('DST sweep: isWorkingNow, window and nextWindow match an independent Intl reference (13 zones)', () => {
  const bad = [];
  let samples = 0;
  for (const tz of ZONES) {
    for (const tr of transitions(tz, 2026)) {
      for (const [start, end] of SHIFTS) {
        for (const workDays of [ALL, MON_FRI]) {
          for (let t = tr - 2 * 86400e3; t < tr + 2 * 86400e3; t += 30 * 60e3) {
            samples++;
            const r = getOverlap({ timeZone: tz, start, end, workDays, viewerTimeZone: 'UTC', now: new Date(t) });
            const working = refIsWorking(t, tz, start, end, workDays);
            const next = refNextStart(t, tz, start, end, workDays);
            if (r.isWorkingNow !== working || (r.window !== null) !== working || r.nextWindow?.start.getTime() !== next) {
              bad.push(`${tz} ${start}-${end} wd=${workDays.length} at ${new Date(t).toISOString()}: working ${r.isWorkingNow} vs ${working}, next ${r.nextWindow?.start.toISOString()} vs ${next && new Date(next).toISOString()}`);
            }
          }
        }
      }
    }
  }
  assert.ok(samples > 20_000, `only ${samples} samples`);
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} mismatches of ${samples}`);
});

test('DST sweep: overlapMinutes matches an independent reference (13 zones, several viewers)', () => {
  const bad = [];
  let samples = 0;
  for (const tz of ZONES) {
    for (const tr of transitions(tz, 2026)) {
      for (const [start, end] of [['09:00', '17:00'], ['22:00', '06:00']]) {
        for (const viewer of [tz, 'UTC', 'Asia/Kolkata', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
          for (let t = tr - 2 * 86400e3; t < tr + 2 * 86400e3; t += 2 * 3600e3) {
            samples++;
            const r = getOverlap({ timeZone: tz, start, end, workDays: ALL, viewerTimeZone: viewer, now: new Date(t) });
            const want = refOverlap(t, tz, start, end, ALL, viewer);
            if (r.overlapMinutes !== want) bad.push(`${tz} ${start}-${end} viewer ${viewer} at ${new Date(t).toISOString()}: ${r.overlapMinutes} vs ${want}`);
          }
        }
      }
    }
  }
  assert.ok(samples > 5_000, `only ${samples} samples`);
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} mismatches of ${samples}`);
});
