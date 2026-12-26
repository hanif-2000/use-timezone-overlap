import { useEffect, useMemo, useState } from 'react';
import { getOverlap } from './core.js';
import { refreshDelay } from './schedule.js';

export {
  getOverlap, offsetMinutes, zonedTimeToDate, wallClock, viewerTimeZone, isValidTimeZone, parseHm,
} from './core.js';

/**
 * React / React Native hook: a host's working hours seen from the viewer's time zone.
 * Re-computes when the next window starts or ends and at each minute boundary
 * (never waiting longer than `refreshMs`, default 60 s). Passing a fixed `now` turns refreshing off,
 * and so does a `refreshMs` that is not a positive, finite number.
 *
 * Returns `null` before mount when `ssr: true`, `{ error }` for invalid options, otherwise the overlap.
 *
 * @param {Parameters<typeof getOverlap>[0] & {refreshMs?: number, ssr?: boolean}} options
 */
export function useTimezoneOverlap(options) {
  const { refreshMs = 60_000, ssr = false, ...rest } = options ?? {};
  const fixedNow = rest.now != null;
  const [mounted, setMounted] = useState(!ssr);
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    if (!mounted) {
      setTick(Date.now());
      setMounted(true);
    }
  }, [mounted]);

  const key = JSON.stringify(rest);
  const result = useMemo(() => {
    if (!mounted) return null;
    try {
      // Without a fixed `now`, read the clock at the moment of computing: `tick`
      // only says when to re-compute. Otherwise an options change would be
      // computed for the time of the last tick (the mount time when refreshMs is 0).
      return { ...getOverlap({ ...rest, now: rest.now ?? new Date() }), error: null };
    } catch (error) {
      return { error };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick, mounted]);

  useEffect(() => {
    const delay = refreshDelay(result, Date.now(), { refreshMs, fixedNow });
    if (delay === null) return undefined;
    const id = setTimeout(() => setTick(Date.now()), delay);
    return () => clearTimeout(id);
  }, [result, fixedNow, refreshMs]);

  return result;
}
