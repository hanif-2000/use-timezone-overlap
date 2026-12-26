import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { getOverlap } from '../src/core.js';
import { refreshDelay } from '../src/schedule.js';

// `now` as a Date, epoch milliseconds or an ISO string. The hook tests at the
// end need React and are skipped without it.

const india = { timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', viewerTimeZone: 'America/New_York', locale: 'en-US' };
const ISO = '2026-11-16T17:30:00Z';
const viaDate = getOverlap({ ...india, now: new Date(ISO) });

test('now accepts epoch milliseconds and ISO strings, with the same result as a Date', () => {
  for (const now of [Date.parse(ISO), ISO, '2026-11-16T17:30:00.000Z', '2026-11-16T17:30Z', '2026-11-16T23:00:00+05:30', '2026-11-16T12:30:00-05:00', ` ${ISO} `]) {
    assert.deepEqual(getOverlap({ ...india, now }), viaDate, JSON.stringify(now));
  }
});

test('now: 0 is 1 January 1970, not "use the current time"', () => {
  const r = getOverlap({ ...india, now: 0 });
  assert.equal(r.nextWindow.start.toISOString(), '1970-01-01T04:30:00.000Z'); // Thu 10:00 IST
  assert.deepEqual(r, getOverlap({ ...india, now: new Date(0) }));
});

test('a date alone is midnight UTC', () => {
  assert.deepEqual(getOverlap({ ...india, now: '2026-11-16' }), getOverlap({ ...india, now: new Date('2026-11-16T00:00:00Z') }));
});

test('null or undefined now means the current time', () => {
  for (const now of [null, undefined]) {
    const before = Date.now();
    const r = getOverlap({ ...india, start: '00:00', end: '24:00', workDays: [0, 1, 2, 3, 4, 5, 6], now });
    const left = r.window.end.getTime() - before;
    assert.ok(Math.abs(r.window.endsInMinutes - left / 60_000) <= 1.1, String(now));
  }
});

test('anything that is not a valid date throws a clear Error naming the value', () => {
  const bad = [NaN, Infinity, -Infinity, new Date(NaN), new Date('nope'), '', 'nope', 'tomorrow', 'March 7, 2026', '11/16/2026', '1794850200000', '2026-13-45', '2026-11-16T25:00:00Z', true, false, {}, [], () => 0];
  for (const now of bad) {
    assert.throws(() => getOverlap({ ...india, now }), (error) => {
      assert.equal(error.constructor, Error, String(now));
      assert.match(error.message, /^Invalid now "/, String(now));
      assert.match(error.message, /ISO date string/);
      return true;
    }, String(now));
  }
  assert.throws(() => getOverlap({ ...india, now: 'nope' }), /Invalid now "nope"/);
});

test('a Date still works, including on a DST day and with the result unchanged from 0.2.4', () => {
  const now = new Date('2026-03-08T07:10:00Z'); // New York 03:10 EDT, just after the gap
  const base = { timeZone: 'America/New_York', start: '22:00', end: '06:00', workDays: [0, 1, 2, 3, 4, 5, 6], viewerTimeZone: 'Asia/Kolkata', locale: 'en-US' };
  const r = getOverlap({ ...base, now });
  assert.equal(r.window.start.toISOString(), '2026-03-08T03:00:00.000Z');
  assert.deepEqual(getOverlap({ ...base, now: now.getTime() }), r);
  assert.deepEqual(getOverlap({ ...base, now: '2026-03-08T03:10:00-04:00' }), r);
  assert.equal(now.toISOString(), '2026-03-08T07:10:00.000Z'); // the caller's Date is not modified
});

test('refresh stays off for a fixed now of any accepted kind', () => {
  for (const now of [Date.parse(ISO), ISO, 0]) {
    const r = getOverlap({ ...india, now });
    assert.equal(refreshDelay(r, Date.parse(ISO), { refreshMs: 60_000, fixedNow: now != null }), null, String(now));
  }
});

test('the README "Real output" block is exactly what the code returns', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const block = /Real output:\s+```json\r?\n([\s\S]*?)\r?\n```/.exec(readme);
  assert.ok(block, 'block not found');
  const actual = JSON.parse(JSON.stringify(viaDate).replace(/[\u202f\u00a0]/g, ' '));
  assert.deepEqual(JSON.parse(block[1]), actual);
});

// --- Hook -----------------------------------------------------------------------

async function loadHook(t) {
  try {
    const { createElement } = await import('react');
    const { renderToString } = await import('react-dom/server');
    const { useTimezoneOverlap } = await import('../src/index.js');
    return { createElement, renderToString, useTimezoneOverlap };
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    t.skip('react is not installed');
    return null;
  }
}

test('hook: a number or ISO string now gives the same render as a Date', async (t) => {
  const h = await loadHook(t);
  if (!h) return;
  const html = (now) => h.renderToString(h.createElement(() => {
    const o = h.useTimezoneOverlap({ ...india, now });
    return h.createElement('p', null, o.error ? `error: ${o.error.message}` : `${o.hostNow} ${o.nextWindow.startInHost} ${o.nextWindow.startsInMinutes}`);
  }));
  const want = html(new Date(ISO));
  assert.match(want, /660/);
  assert.equal(html(Date.parse(ISO)), want);
  assert.equal(html(ISO), want);
});

test('hook: an invalid now returns { error } instead of throwing', async (t) => {
  const h = await loadHook(t);
  if (!h) return;
  for (const now of ['nope', NaN, new Date(NaN)]) {
    const html = h.renderToString(h.createElement(() => {
      const o = h.useTimezoneOverlap({ ...india, now });
      return h.createElement('p', null, o.error ? o.error.message : 'ok');
    }));
    assert.match(html, /Invalid now/, String(now));
  }
});
