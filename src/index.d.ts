import type { OverlapOptions, OverlapResult } from './core.js';

export * from './core.js';

export interface UseTimezoneOverlapOptions extends OverlapOptions {
  /**
   * Longest wait between re-computations, in ms (default 60000). Values above one minute have no
   * extra effect: the hook also re-computes at each minute boundary. 0, a negative number, NaN or
   * Infinity turns refreshing off. Ignored when `now` is set.
   */
  refreshMs?: number;
  // `now` (inherited) may be a Date, epoch milliseconds or an ISO string; any of them turns refreshing off.
  /** Return null until mounted, so server and client render the same markup (default false). */
  ssr?: boolean;
}

export type UseTimezoneOverlapResult =
  | (OverlapResult & { error: null })
  | { error: Error };

/**
 * A host's working hours seen from the viewer's time zone.
 * `null` before mount when `ssr: true`; `{ error }` for invalid options (including none at all).
 * Without a fixed `now`, a change of options is computed with the current time.
 */
export function useTimezoneOverlap(options: UseTimezoneOverlapOptions & { ssr: true }): UseTimezoneOverlapResult | null;
export function useTimezoneOverlap(options: UseTimezoneOverlapOptions & { ssr?: false }): UseTimezoneOverlapResult;
export function useTimezoneOverlap(options: UseTimezoneOverlapOptions): UseTimezoneOverlapResult | null;
