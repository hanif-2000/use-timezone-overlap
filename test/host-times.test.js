import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getOverlap } from '../src/core.js';

// startInHost / endInHost / startDayInHost: the window in the host's own time zone.

const ALL = [0, 1, 2, 3, 4, 5, 6];
// Some ICU versions format "11:30 PM" with a narrow no-break space.
const n = (s) => s.replace(/[\u202f\u00a0]/g, ' ');
const HOST_KEYS = ['startInHost', 'endInHost', 'startDayInHost'];

test('host-side times sit next to the viewer-side ones on window and nextWindow', () => {
  // Mon 16 Nov 2026 11:47 IST, seen from New York (Mon 01:17 EST).
  const r = getOverlap({ timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', viewerTimeZone: 'America/New_York', locale: 'en-US', now: new Date('2026-11-16T06:17:42Z') });
  for (const w of [r.window, r.nextWindow]) {
    for (const key of HOST_KEYS) assert.equal(typeof w[key], 'string', key);
    assert.equal(n(w.startInHost), '10:00 AM');
    assert.equal(n(w.endInHost), '10:00 PM');
    assert.equal(n(w.startInViewer), '11:30 PM');
    assert.equal(n(w.endInViewer), '11:30 AM');
  }
  // Host and viewer are on different calendar days at the start of each window.
  assert.deepEqual([r.window.startDayInHost, r.window.startDayInViewer], ['Mon', 'Sun']);
  assert.deepEqual([r.nextWindow.startDayInHost, r.nextWindow.startDayInViewer], ['Tue', 'Mon']);
});

test('across the date line: the host\'s Monday morning is the viewer\'s Sunday', () => {
  // Auckland (UTC+12) Mondays only, seen from Honolulu (UTC-10).
  const r = getOverlap({ timeZone: 'Pacific/Auckland', workDays: [1], viewerTimeZone: 'Pacific/Honolulu', locale: 'en-US', now: new Date('2026-06-14T22:00:00Z') });
  assert.deepEqual([r.window.startDayInHost, n(r.window.startInHost), n(r.window.endInHost)], ['Mon', '9:00 AM', '5:00 PM']);
  assert.deepEqual([r.window.startDayInViewer, n(r.window.startInViewer), n(r.window.endInViewer)], ['Sun', '11:00 AM', '7:00 PM']);
  assert.equal(r.nextWindow.startDayInHost, 'Mon');
  assert.equal(r.nextWindow.startDayInViewer, 'Sun');
});

test('the host is a day behind the viewer: Honolulu Friday seen from Kiritimati', () => {
  const r = getOverlap({ timeZone: 'Pacific/Honolulu', workDays: [5], viewerTimeZone: 'Pacific/Kiritimati', locale: 'en-US', now: new Date('2026-06-13T02:00:00Z') });
  assert.deepEqual([r.window.startDayInHost, n(r.window.startInHost)], ['Fri', '9:00 AM']);
  assert.deepEqual([r.window.startDayInViewer, n(r.window.startInViewer)], ['Sat', '9:00 AM']);
});

test('DST days: host times are the wall-clock times of the shift', () => {
  // New York 23:30–07:00 over the spring-forward night (Sat 7 → Sun 8 Mar 2026): 6.5 real hours.
  const ny = getOverlap({ timeZone: 'America/New_York', start: '23:30', end: '07:00', workDays: ALL, viewerTimeZone: 'UTC', locale: 'en-US', now: new Date('2026-03-08T05:00:00Z') });
  assert.deepEqual([ny.window.startDayInHost, n(ny.window.startInHost), n(ny.window.endInHost)], ['Sat', '11:30 PM', '7:00 AM']);
  assert.deepEqual([ny.window.startDayInViewer, n(ny.window.startInViewer), n(ny.window.endInViewer)], ['Sun', '4:30 AM', '11:00 AM']);
  // A start inside the gap shows the time it really starts: 02:30 on 8 Mar → 3:30 AM.
  const gap = getOverlap({ timeZone: 'America/New_York', start: '02:30', end: '10:00', workDays: ALL, viewerTimeZone: 'UTC', locale: 'en-US', now: new Date('2026-03-08T05:00:00Z') });
  assert.equal(n(gap.nextWindow.startInHost), '3:30 AM');
  assert.equal(n(gap.nextWindow.endInHost), '10:00 AM');
  // Greenland: Saturday's 23:30 start is moved past midnight, so it shows as Sunday 12:30 AM.
  const nuuk = getOverlap({ timeZone: 'America/Nuuk', start: '23:30', end: '07:00', workDays: [6], viewerTimeZone: 'UTC', locale: 'en-US', now: new Date('2026-03-29T01:10:00Z') });
  assert.deepEqual([nuuk.nextWindow.startDayInHost, n(nuuk.nextWindow.startInHost), n(nuuk.nextWindow.endInHost)], ['Sun', '12:30 AM', '7:00 AM']);
});

test('host times use the same locale and format as the viewer times', () => {
  // With the viewer in the host's zone, the two sets must be identical in every locale.
  for (const locale of ['en-US', 'en-GB', 'de-DE', 'fr-FR', 'hi-IN', 'ja-JP', 'ar-EG', undefined]) {
    const r = getOverlap({ timeZone: 'Asia/Kathmandu', start: '09:15', end: '17:45', viewerTimeZone: 'Asia/Kathmandu', locale, now: new Date('2026-11-16T05:00:00Z') });
    for (const w of [r.window, r.nextWindow]) {
      assert.equal(w.startInHost, w.startInViewer, String(locale));
      assert.equal(w.endInHost, w.endInViewer, String(locale));
      assert.equal(w.startDayInHost, w.startDayInViewer, String(locale));
    }
  }
  const de = getOverlap({ timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', viewerTimeZone: 'Europe/Berlin', locale: 'de-DE', now: new Date('2026-11-17T06:00:00Z') });
  assert.deepEqual([de.window.startInHost, de.window.endInHost], ['10:00', '22:00']);
  assert.match(de.window.startInViewer, /^0?5:30$/);
  assert.equal(de.window.endInViewer, '17:30');
  assert.match(de.window.startDayInHost, /^Di\.?$/);
});

test('the existing window fields are unchanged', () => {
  const r = getOverlap({ timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', viewerTimeZone: 'America/New_York', locale: 'en-US', now: new Date('2026-11-16T17:30:00Z') });
  assert.equal(r.window, null);
  assert.deepEqual(Object.keys(r.nextWindow), ['start', 'end', 'startInViewer', 'endInViewer', 'startDayInViewer', 'startInHost', 'endInHost', 'startDayInHost', 'startsInMinutes']);
  assert.equal(r.nextWindow.start.toISOString(), '2026-11-17T04:30:00.000Z');
  assert.equal(r.nextWindow.startsInMinutes, 660);
});
