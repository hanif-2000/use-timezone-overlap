# Changelog

## 0.3.0

### Added
- `window.endsInMinutes`: minutes until the working window in progress ends, rounded up to a whole minute (so at least `1`), for "online for another 45 min". Only on `window`; `nextWindow` does not have it.
- `startInHost`, `endInHost` and `startDayInHost` on `window` and `nextWindow`: the same times as the `…InViewer` fields, formatted in your own time zone with the same locale, so "10:00 AM – 10:00 PM my time = 11:30 PM – 11:30 AM your time" needs no second formatter.
- `now` also accepts milliseconds since 1970 or an ISO 8601 string (`"2026-11-16T17:30:00Z"`). In the hook, either one turns refreshing off, like a `Date`.
- TypeScript: `CurrentWindow` (an `OverlapWindow` plus `endsInMinutes`) is the type of `window`.

### Changed
- An invalid `now` (an invalid `Date`, `NaN`, a string that is not an ISO date, or another type) now throws a clear `Error` — `Invalid now "…"` — instead of a `RangeError` or `TypeError` from inside. The hook returns it as `{ error }`.

### Internal
- CI also runs on Node 24.

## 0.2.4

### Fixed
- **`nextWindow` skipped a shift about to start on Greenland's spring-forward night.** In `America/Nuuk` and `America/Scoresbysund` the clocks jump from 23:00 to 00:00, so a shift starting at 23:00–23:59 on that Saturday really starts just after midnight on Sunday. Between midnight and that start, `nextWindow` pointed at the following night (or the following week). Example: Nuuk 23:30–07:00 at 00:10 on Sun 29 Mar 2026 said the next shift was 1400 minutes away instead of 20.
- **Windows that end before they start.** A shift that falls entirely inside a skipped hour (e.g. New York 02:30–03:00 on 8 Mar 2026) was returned as `nextWindow` with `end` earlier than `start`, or with zero length. Such a shift is now left out for that day and `nextWindow` moves on to the next real one.
- **`startsInMinutes` could be `-0`** during the first minute after a window started (printed as "-0" by `toFixed` and `Intl.NumberFormat`). It is now `0`.
- Hook: a negative `refreshMs` made the hook re-render in a tight loop. A `refreshMs` that is `0`, negative, `NaN` or `Infinity` now turns refreshing off.
- Hook: when the options changed, the result was computed for the time of the last refresh — the mount time when `refreshMs` was `0`. It now uses the current time. A fixed `now` and `ssr: true` behave as before.
- Hook: calling `useTimezoneOverlap()` with no options returns `{ error }` instead of throwing.

### Docs
- README and types now say that `startsInMinutes` is `0` during the first minute after the start, that `refreshMs` values above one minute have no extra effect, and list the known limits for historical dates (calendar days skipped or repeated across midnight, UTC offsets with seconds).

## 0.2.3

### Docs

- README links to lightcode.in and hanif-2000.github.io now carry `utm_source=npm` tags, so visits that come from the README can be counted. No code changes.

## 0.2.2

### Docs

- npm homepage now points to the package's card on [hanif-2000.github.io/open-source](https://hanif-2000.github.io/open-source/).
- More search keywords.
- README links to the other packages by the same author. No code changes.

## 0.2.1

- npm homepage and README now link to [LightCode](https://lightcode.in). No code changes.

## 0.2.0

### Fixed
- **Wrong "online now" around DST changes.** Days were stepped by adding 24 hours, which lands on the wrong date on 23- and 25-hour days. Now uses calendar-date arithmetic.
  - An overnight shift starting after 23:00 on the night before clocks spring forward ran until the following day (31.5 h), so `isWorkingNow` was `true` all day (e.g. New York 23:30–07:00 on Sun 8 Mar 2026).
  - Between 00:00 and 01:00 on the day after clocks spring forward, a running overnight shift showed as offline (e.g. New York 22:00–06:00 at Mon 9 Mar 2026 00:30).
- **`overlapMinutes` doubled on a DST fall-back day** (e.g. Cairo host, Riyadh viewer, Thu 29 Oct 2026: 960 instead of 480). Each host day is now counted once.
- **Nonexistent local times** (inside a spring-forward gap) now move forward by the gap, like Temporal's `"compatible"`: 02:30 New York on 8 Mar 2026 → 03:30 EDT (was 01:30 EST). Santiago's skipped midnight no longer jumps to the day before. Repeated times (fall-back) still resolve to the earlier occurrence.
- **Time validation**: `start` / `end` accept `00:00`–`23:59` and exactly `"24:00"` (end only). `"24:30"`, `"24:59"` etc. are rejected.

### Added
- `nextWindow`: the next working window to start, skipping days off, with `startInViewer`, `endInViewer`, `startDayInViewer` and `startsInMinutes` (also on `window`).
- TypeScript types for both entry points (`types` in the exports map).
- Up-front time zone validation: `getOverlap` throws an `Error` naming the bad `timeZone` / `viewerTimeZone`; `isValidTimeZone()` and `parseHm()` are exported. `workDays` is validated too.
- Hook: `ssr: true` returns `null` until mounted, avoiding hydration mismatches in Next.js.
- Hook: invalid options return `{ error }` instead of throwing during render. Successful results carry `error: null`.

### Changed (breaking)
- `window` is now the working window **in progress**, or `null` when you're off (before or after hours, or a day off). Previously it was always today's hours, even on days off or after they had ended. Use `o.window ?? o.nextWindow` for "my hours" text.
- Hook refresh: re-computes at the next window start/end and each minute boundary, capped by `refreshMs` (default now `60000`, was a fixed 30 s interval). No refresh when `now` is passed.

## 0.1.0

- First release.
