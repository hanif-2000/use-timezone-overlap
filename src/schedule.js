// Internal: when the hook should re-compute. Not part of the public API.

/**
 * Milliseconds until the hook should next re-compute, or null for "don't".
 * The result can change at the next minute boundary (`hostNow` / `viewerNow`)
 * and when the current window ends or the next one starts; `refreshMs` caps the wait.
 */
export function refreshDelay(result, nowMs, { refreshMs, fixedNow }) {
  // refreshMs must be a positive, finite number; anything else means "off".
  if (!result || result.error || fixedNow || !Number.isFinite(refreshMs) || refreshMs <= 0) return null;
  const candidates = [60_000 - (nowMs % 60_000)];
  for (const d of [result.window?.end, result.nextWindow?.start]) {
    if (d && d.getTime() > nowMs) candidates.push(d.getTime() - nowMs);
  }
  // +50 ms so the timer fires just after the boundary, not just before it.
  return Math.min(Math.min(...candidates) + 50, refreshMs);
}
