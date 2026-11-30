// Independent reference for the tests: brute-force wall-clock matching with
// Intl only. Deliberately shares no code with src/.
const F = new Map();
function parts(t, tz) {
  let f = F.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
    F.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute };
}
const wallKey = (t, tz) => { const p = parts(t, tz); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); };

/**
 * Instant of local y-m-d + `mins` in tz, found by scanning UTC instants in order.
 * Repeated time → earliest occurrence. Nonexistent time → shifted forward by
 * the gap (local time read with the offset in force just before the gap).
 * Steps by 15 minutes when the target is on a quarter hour (every UTC offset
 * and transition in the swept zones is), otherwise by 1 minute. Memoised.
 */
const memo = new Map();
export function refLocal(y, mo, d, mins, tz) {
  const target = Date.UTC(y, mo - 1, d, 0, mins);
  const key = `${tz}|${target}`;
  if (memo.has(key)) return memo.get(key);
  const step = target % 900e3 === 0 ? 900e3 : 60e3;
  let t = target - 15 * 3600e3;
  t -= t % step;
  for (; t <= target + 15 * 3600e3; t += step) {
    const w = wallKey(t, tz);
    if (w === target) { memo.set(key, t); return t; }
    if (w > target) {
      const offBefore = wallKey(t - step, tz) - (t - step);
      const r = target - offBefore;
      memo.set(key, r);
      return r;
    }
  }
  throw new Error('not found');
}

const hm = (s) => +s.slice(0, 2) * 60 + +s.slice(3);
function windowsAround(t, tz, start, end, workDays, daysBack, daysFwd) {
  const p = parts(t, tz);
  const out = [];
  for (let k = -daysBack; k <= daysFwd; k++) {
    const base = new Date(Date.UTC(p.y, p.mo - 1, p.d + k));
    if (!workDays.includes(base.getUTCDay())) continue;
    const s = hm(start); const e = hm(end);
    const st = refLocal(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), s, tz);
    const eb = new Date(base.getTime() + (e <= s ? 86400e3 : 0));
    const en = refLocal(eb.getUTCFullYear(), eb.getUTCMonth() + 1, eb.getUTCDate(), e, tz);
    out.push([st, en]);
  }
  return out;
}

export function refIsWorking(t, tz, start, end, workDays) {
  return windowsAround(t, tz, start, end, workDays, 1, 0).some(([s, e]) => t >= s && t < e);
}

export function refNextStart(t, tz, start, end, workDays) {
  const starts = windowsAround(t, tz, start, end, workDays, 0, 8).map(([s]) => s).filter((s) => s > t);
  return starts.length ? Math.min(...starts) : null;
}

/** Overlap minutes between the viewer's window on the viewer's date and host windows (union, minute sampling). */
export function refOverlap(t, hostTz, hs, he, workDays, viewerTz, vs = '09:00', ve = '17:00') {
  const [[vStart, vEnd]] = windowsAround(t, viewerTz, vs, ve, [0, 1, 2, 3, 4, 5, 6], 0, 0);
  const hostWins = windowsAround(vStart, hostTz, hs, he, workDays, 2, 2);
  let n = 0;
  for (let m = vStart; m < vEnd; m += 60e3) if (hostWins.some(([s, e]) => m >= s && m < e)) n++;
  return n;
}

/** Hourly-scanned UTC instants in `year` where tz's offset changes. */
export function transitions(tz, year) {
  const off = (t) => (wallKey(t, tz) - (t - (t % 60e3))) / 60e3;
  const out = [];
  let prev = off(Date.UTC(year, 0, 1));
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 3600e3) {
    const o = off(t);
    if (o !== prev) out.push(t);
    prev = o;
  }
  return out;
}
