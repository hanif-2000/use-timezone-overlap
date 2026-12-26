import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getOverlap } from '../src/core.js';
import { refreshDelay } from '../src/schedule.js';

// Regressions for the December 2026 review. The core and scheduling tests need
// no dependencies; the hook test at the end needs React and is skipped without it.

const ALL = [0, 1, 2, 3, 4, 5, 6];
const india = { timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', locale: 'en-US' };

// --- nextWindow when a DST gap moves a start past midnight ---------------------

for (const tz of ['America/Nuuk', 'America/Scoresbysund']) {
  test(`${tz}: Saturday's 23:30 shift, moved to Sunday 00:30 by the gap, is the next window at 00:10`, () => {
    // Clocks go 23:00 → 00:00 on Sat 28 Mar 2026, so 23:30 Saturday is 00:30 Sunday (01:30Z).
    const night = { timeZone: tz, start: '23:30', end: '07:00', viewerTimeZone: 'UTC' };
    const at = (iso, workDays) => getOverlap({ ...night, workDays, now: new Date(iso) });

    const before = at('2026-03-29T00:50:00Z', ALL); // Sat 22:50
    assert.equal(before.nextWindow.start.toISOString(), '2026-03-29T01:30:00.000Z');

    for (const now of ['2026-03-29T01:10:00Z', '2026-03-29T01:29:59Z']) { // Sun 00:10 and 00:29
      const r = at(now, ALL);
      assert.equal(r.isWorkingNow, false);
      assert.equal(r.window, null);
      assert.equal(r.nextWindow.start.toISOString(), '2026-03-29T01:30:00.000Z', now); // 0.2.3: 2026-03-30T00:30Z
      assert.equal(r.nextWindow.end.toISOString(), '2026-03-29T08:00:00.000Z');
    }
    assert.equal(at('2026-03-29T01:10:00Z', ALL).nextWindow.startsInMinutes, 20); // 0.2.3: 1400

    // Saturdays only: the shift belongs to Saturday even though it starts on Sunday.
    const satOnly = at('2026-03-29T01:10:00Z', [6]);
    assert.equal(satOnly.nextWindow.start.toISOString(), '2026-03-29T01:30:00.000Z'); // 0.2.3: a week later

    // Once it starts it is the current window and the next one is the following night.
    const started = at('2026-03-29T01:30:00Z', ALL);
    assert.equal(started.window.start.toISOString(), '2026-03-29T01:30:00.000Z');
    assert.equal(started.nextWindow.start.toISOString(), '2026-03-30T00:30:00.000Z');
  });
}

test('an ordinary overnight shift is unchanged: yesterday\'s running shift is never the next window', () => {
  const r = getOverlap({ timeZone: 'America/New_York', start: '22:00', end: '06:00', workDays: ALL, viewerTimeZone: 'UTC', now: new Date('2026-11-17T08:00:00Z') });
  assert.equal(r.window.start.toISOString(), '2026-11-17T03:00:00.000Z');
  assert.equal(r.nextWindow.start.toISOString(), '2026-11-18T03:00:00.000Z');
});

// --- Shifts inside a DST gap ----------------------------------------------------

test('a shift inside the skipped hour is not returned as a window that ends before it starts', () => {
  const cases = [
    // [zone, start, end, now, next real start]
    ['America/New_York', '02:30', '03:00', '2026-03-08T05:00:00Z', '2026-03-09T06:30:00.000Z'], // 0.2.3: 07:30Z..07:00Z
    ['America/New_York', '02:00', '03:00', '2026-03-08T05:00:00Z', '2026-03-09T06:00:00.000Z'], // 0.2.3: 07:00Z..07:00Z
    ['America/New_York', '02:30', '03:00', '2026-03-08T07:10:00Z', '2026-03-09T06:30:00.000Z'],
    ['Africa/Cairo', '00:30', '01:00', '2026-04-23T20:00:00Z', '2026-04-24T21:30:00.000Z'], // 0.2.3: 22:30Z..22:00Z
  ];
  for (const [timeZone, start, end, now, want] of cases) {
    const r = getOverlap({ timeZone, start, end, workDays: ALL, viewerTimeZone: 'UTC', now: new Date(now) });
    const label = `${timeZone} ${start}-${end} at ${now}`;
    assert.equal(r.nextWindow.start.toISOString(), want, label);
    assert.ok(r.nextWindow.end > r.nextWindow.start, label);
    assert.equal(r.isWorkingNow, false, label);
  }
});

test('a shift that only partly falls in the gap keeps its real part', () => {
  // 02:00–02:30 on the spring-forward day becomes 03:00–03:30 EDT.
  const r = getOverlap({ timeZone: 'America/New_York', start: '02:00', end: '02:30', workDays: ALL, viewerTimeZone: 'UTC', now: new Date('2026-03-08T05:00:00Z') });
  assert.equal(r.nextWindow.start.toISOString(), '2026-03-08T07:00:00.000Z');
  assert.equal(r.nextWindow.end.toISOString(), '2026-03-08T07:30:00.000Z');
});

test('a skipped shift adds nothing to overlapMinutes, and the next window is a week later', () => {
  // Sundays only, viewer works around the clock: on 8 Mar the 02:30–03:00 shift does not exist.
  const base = { timeZone: 'America/New_York', start: '02:30', end: '03:00', workDays: [0], viewerTimeZone: 'America/New_York', viewerHours: { start: '00:00', end: '24:00' } };
  const gapDay = getOverlap({ ...base, now: new Date('2026-03-08T05:00:00Z') });
  assert.equal(gapDay.overlapMinutes, 0);
  assert.equal(gapDay.nextWindow.start.toISOString(), '2026-03-15T06:30:00.000Z');
  // Seen from the Friday before, the next real shift is nine days away — still found, not null.
  const friday = getOverlap({ ...base, now: new Date('2026-03-06T17:00:00Z') });
  assert.equal(friday.nextWindow.start.toISOString(), '2026-03-15T06:30:00.000Z');
  const normal = getOverlap({ ...base, now: new Date('2026-03-15T05:00:00Z') });
  assert.equal(normal.overlapMinutes, 30);
});

// --- startsInMinutes ------------------------------------------------------------

test('startsInMinutes is 0, never -0, during the first minute after the start', () => {
  const start = Date.parse('2026-11-16T04:30:00Z');
  for (const ms of [0, 1, 30_000, 59_999]) {
    const r = getOverlap({ ...india, viewerTimeZone: 'UTC', now: new Date(start + ms) });
    assert.ok(Object.is(r.window.startsInMinutes, 0), `+${ms} ms: ${Object.is(r.window.startsInMinutes, -0) ? '-0' : r.window.startsInMinutes}`);
  }
  assert.equal(getOverlap({ ...india, viewerTimeZone: 'UTC', now: new Date(start + 60_000) }).window.startsInMinutes, -1);
  assert.equal(getOverlap({ ...india, viewerTimeZone: 'UTC', now: new Date(start - 1) }).nextWindow.startsInMinutes, 1);
});

// --- Hook refresh timing --------------------------------------------------------

test('refresh: a refreshMs that is not a positive, finite number means off', () => {
  const now = Date.parse('2026-11-16T16:29:30Z');
  const r = getOverlap({ ...india, viewerTimeZone: 'UTC', now: new Date(now) });
  for (const refreshMs of [0, -1, -5, -60_000, NaN, Infinity, -Infinity, null, undefined, '1000']) {
    assert.equal(refreshDelay(r, now, { refreshMs, fixedNow: false }), null, String(refreshMs)); // 0.2.3: -5 → -5 (a tight loop)
  }
  assert.equal(refreshDelay(r, now, { refreshMs: 60_000, fixedNow: false }), 30_050);
  assert.equal(refreshDelay(r, now, { refreshMs: 1, fixedNow: false }), 1);
});

test('refresh: the wait never exceeds a minute, whatever refreshMs is', () => {
  const now = Date.parse('2026-11-16T10:00:00Z'); // window end is hours away
  const r = getOverlap({ ...india, viewerTimeZone: 'UTC', now: new Date(now) });
  assert.equal(refreshDelay(r, now + 12_345, { refreshMs: 2 ** 40, fixedNow: false }), 47_705);
  assert.equal(refreshDelay(r, now, { refreshMs: 2 ** 40, fixedNow: false }), 60_050);
});

// --- Hook -----------------------------------------------------------------------

test('hook: called with no options, it returns { error } instead of throwing', async (t) => {
  let createElement; let renderToString; let useTimezoneOverlap;
  try {
    ({ createElement } = await import('react'));
    ({ renderToString } = await import('react-dom/server'));
    ({ useTimezoneOverlap } = await import('../src/index.js'));
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    t.skip('react is not installed');
    return;
  }
  function Banner() {
    const o = useTimezoneOverlap();
    return createElement('p', null, o.error ? o.error.message : 'ok');
  }
  assert.match(renderToString(createElement(Banner)), /timeZone is required/); // 0.2.3: TypeError during render
});
