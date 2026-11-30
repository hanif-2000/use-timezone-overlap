import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { getOverlap, parseHm, isValidTimeZone } from '../src/core.js';
import { useTimezoneOverlap } from '../src/index.js';
import { refreshDelay } from '../src/schedule.js';

const india = { timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', locale: 'en-US' };
const n = (s) => s.replace(/[  ]/g, ' ');

test('parseHm accepts 00:00–23:59 and exactly 24:00', () => {
  assert.equal(parseHm('00:00'), 0);
  assert.equal(parseHm('9:05'), 545);
  assert.equal(parseHm('23:59'), 1439);
  assert.equal(parseHm('24:00'), 1440);
  for (const bad of ['24:01', '24:30', '24:59', '25:00', '12:60', '9am', '', '1:2']) {
    assert.throws(() => parseHm(bad), /Invalid time/, bad);
  }
  assert.throws(() => getOverlap({ ...india, start: '24:00' }), /cannot start at "24:00"/);
});

test('end "24:00" means midnight at the end of the day', () => {
  const r = getOverlap({ timeZone: 'UTC', start: '18:00', end: '24:00', viewerTimeZone: 'UTC', now: new Date('2026-11-16T23:30:00Z') });
  assert.equal(r.isWorkingNow, true);
  assert.equal(r.window.end.toISOString(), '2026-11-17T00:00:00.000Z');
});

test('invalid time zones throw an Error naming the value', () => {
  assert.equal(isValidTimeZone('Asia/Kolkata'), true);
  assert.equal(isValidTimeZone('Asia/Calcuta'), false);
  assert.equal(isValidTimeZone(''), false);
  assert.equal(isValidTimeZone(undefined), false);
  assert.throws(() => getOverlap({ timeZone: 'Asia/Calcuta' }), /Invalid timeZone "Asia\/Calcuta"/);
  assert.throws(() => getOverlap({ ...india, viewerTimeZone: 'Mars/Olympus' }), /Invalid viewerTimeZone "Mars\/Olympus"/);
  assert.throws(() => getOverlap({ ...india, workDays: [1, 7] }), /workDays/);
});

test('window is the shift in progress, or null; nextWindow skips days off', () => {
  // Monday 23:00 IST: after hours → window null, next = Tuesday 10:00 IST.
  const late = getOverlap({ ...india, viewerTimeZone: 'America/New_York', now: new Date('2026-11-16T17:30:00Z') });
  assert.equal(late.isWorkingNow, false);
  assert.equal(late.isWorkDay, true);
  assert.equal(late.window, null);
  assert.equal(late.nextWindow.start.toISOString(), '2026-11-17T04:30:00.000Z');
  assert.equal(n(late.nextWindow.startInViewer), '11:30 PM');
  assert.equal(late.nextWindow.startDayInViewer, 'Mon'); // Monday evening in New York
  assert.equal(late.nextWindow.startsInMinutes, 660);
  // Saturday in India: window null, next = Monday 10:00 IST.
  const sat = getOverlap({ ...india, viewerTimeZone: 'Asia/Kolkata', now: new Date('2026-11-21T08:00:00Z') });
  assert.equal(sat.isWorkDay, false);
  assert.equal(sat.window, null);
  assert.equal(sat.nextWindow.start.toISOString(), '2026-11-23T04:30:00.000Z');
  assert.equal(sat.nextWindow.startDayInViewer, 'Mon');
  // While working, nextWindow is the following shift.
  const on = getOverlap({ ...india, viewerTimeZone: 'Asia/Kolkata', now: new Date('2026-11-20T06:00:00Z') }); // Fri 11:30
  assert.equal(on.window.start.toISOString(), '2026-11-20T04:30:00.000Z');
  assert.equal(on.nextWindow.start.toISOString(), '2026-11-23T04:30:00.000Z');
  // No work days at all.
  assert.equal(getOverlap({ ...india, workDays: [], viewerTimeZone: 'UTC' }).nextWindow, null);
});

test('45-minute and +14/-11 zones', () => {
  // Kiritimati (UTC+14) host, Pago Pago (UTC-11) viewer. Viewer Mon 09–17 = Mon 20:00Z–Tue 04:00Z;
  // host Tue 09–17 +14 = Mon 19:00Z–Tue 03:00Z → 7 h overlap.
  const k = getOverlap({ timeZone: 'Pacific/Kiritimati', viewerTimeZone: 'Pacific/Pago_Pago', now: new Date('2026-11-17T09:30:00Z'), locale: 'en-US' });
  assert.equal(k.overlapMinutes, 420);
  // Kathmandu (UTC+5:45) 09–17 seen from UTC: 03:15–11:15.
  const ktm = getOverlap({ timeZone: 'Asia/Kathmandu', viewerTimeZone: 'UTC', now: new Date('2026-11-16T05:00:00Z'), locale: 'en-US' });
  assert.equal(n(ktm.window.startInViewer), '3:15 AM');
  assert.equal(n(ktm.window.endInViewer), '11:15 AM');
});

test('hook: ssr: true renders nothing on the server', () => {
  function Banner() {
    const o = useTimezoneOverlap({ ...india, ssr: true });
    return createElement('p', null, o === null ? 'pending' : 'rendered');
  }
  assert.equal(renderToString(createElement(Banner)), '<p>pending</p>');
});

test('hook: invalid options return { error } instead of throwing', () => {
  function Banner() {
    const o = useTimezoneOverlap({ timeZone: 'Asia/Calcuta', refreshMs: 0 });
    return createElement('p', null, o.error ? o.error.message : 'ok');
  }
  assert.match(renderToString(createElement(Banner)), /Invalid timeZone &quot;Asia\/Calcuta&quot;/);
});

test('refresh: at the next boundary, capped, and off for a fixed `now`', () => {
  const now = Date.parse('2026-11-16T16:29:30Z');
  const r = getOverlap({ ...india, viewerTimeZone: 'UTC', now: new Date(now) }); // window ends 16:30:00Z
  assert.equal(refreshDelay(r, now, { refreshMs: 60_000, fixedNow: false }), 30_050);
  assert.equal(refreshDelay(r, now, { refreshMs: 10_000, fixedNow: false }), 10_000);
  const early = Date.parse('2026-11-16T16:29:59.990Z');
  assert.equal(refreshDelay(r, early, { refreshMs: 60_000, fixedNow: false }), 60); // 10 ms + 50 ms
  assert.equal(refreshDelay(r, now, { refreshMs: 60_000, fixedNow: true }), null);
  assert.equal(refreshDelay(r, now, { refreshMs: 0, fixedNow: false }), null);
  assert.equal(refreshDelay({ error: new Error('x') }, now, { refreshMs: 60_000, fixedNow: false }), null);
  assert.equal(refreshDelay(null, now, { refreshMs: 60_000, fixedNow: false }), null);
});
