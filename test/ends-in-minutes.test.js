import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getOverlap } from '../src/core.js';

// window.endsInMinutes: minutes until the window in progress ends, rounded up.

const ALL = [0, 1, 2, 3, 4, 5, 6];
const india = { timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', viewerTimeZone: 'UTC', locale: 'en-US' };
const START = Date.parse('2026-11-16T04:30:00Z'); // Mon 10:00 IST
const END = Date.parse('2026-11-16T16:30:00Z'); // Mon 22:00 IST

test('endsInMinutes counts down to the end of the window in progress, rounded up', () => {
  const at = (ms) => getOverlap({ ...india, now: new Date(ms) }).window.endsInMinutes;
  assert.equal(at(START), 720);
  assert.equal(at(START + 1), 720); // 719 min 59.999 s left
  assert.equal(at(END - 45 * 60_000), 45);
  assert.equal(at(END - 60_001), 2);
  assert.equal(at(END - 60_000), 1);
  assert.equal(at(END - 20_000), 1); // 20 seconds left still reads "1 min", never 0
  assert.equal(at(END - 1), 1);
});

test('endsInMinutes is a positive integer for every moment of a window, never 0 or -0', () => {
  for (let ms = START; ms < END; ms += 7 * 60_000 + 13_337) {
    const v = getOverlap({ ...india, now: new Date(ms) }).window.endsInMinutes;
    assert.ok(Number.isInteger(v) && v >= 1 && v <= 720, `${new Date(ms).toISOString()}: ${v}`);
  }
});

test('there is no window, and so no endsInMinutes, once the window has ended', () => {
  const r = getOverlap({ ...india, now: new Date(END) });
  assert.equal(r.window, null);
  assert.equal(r.isWorkingNow, false);
});

test('nextWindow does not carry endsInMinutes', () => {
  const working = getOverlap({ ...india, now: new Date(START + 60_000) });
  assert.equal('endsInMinutes' in working.window, true);
  assert.equal('endsInMinutes' in working.nextWindow, false);
  const off = getOverlap({ ...india, now: new Date(END + 60_000) });
  assert.equal('endsInMinutes' in off.nextWindow, false);
});

test('DST days: an overnight shift is an hour shorter or longer in real minutes', () => {
  const night = { timeZone: 'America/New_York', start: '22:00', end: '06:00', workDays: ALL, viewerTimeZone: 'UTC' };
  // Sat 7 Mar 2026 22:00 EST → Sun 06:00 EDT: clocks spring forward, 7 hours.
  const spring = getOverlap({ ...night, now: new Date('2026-03-08T03:00:00Z') });
  assert.equal(spring.window.end.toISOString(), '2026-03-08T10:00:00.000Z');
  assert.equal(spring.window.endsInMinutes, 420);
  // Sat 31 Oct 2026 22:00 EDT → Sun 06:00 EST: clocks fall back, 9 hours.
  const fall = getOverlap({ ...night, now: new Date('2026-11-01T02:00:00Z') });
  assert.equal(fall.window.end.toISOString(), '2026-11-01T11:00:00.000Z');
  assert.equal(fall.window.endsInMinutes, 540);
  // During the repeated 01:30 (the second one, EST) there are 4.5 hours left.
  assert.equal(getOverlap({ ...night, now: new Date('2026-11-01T06:30:00Z') }).window.endsInMinutes, 270);
  // An ordinary night is 8 hours.
  assert.equal(getOverlap({ ...night, now: new Date('2026-11-17T03:00:00Z') }).window.endsInMinutes, 480);
});

test('endsInMinutes and startsInMinutes agree with the window length', () => {
  const r = getOverlap({ ...india, now: new Date(START + 100 * 60_000) });
  assert.equal(r.window.startsInMinutes, -100);
  assert.equal(r.window.endsInMinutes, 620);
});
