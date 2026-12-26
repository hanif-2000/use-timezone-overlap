# use-timezone-overlap
---

> ### 💼 Built by Hanif Mohammad — React Native & full-stack developer
> **Top Rated Plus on Upwork · 100% Job Success.** Need a React Native / Expo app built, fixed, or shipped reliably?
>
> **[→ Hire me on Upwork](https://www.upwork.com/freelancers/~01b46f78c173c3ba9b)**  ·  **[→ Portfolio](https://hanif-2000.github.io?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap)**  ·  **[→ LightCode](https://lightcode.in?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap)**
>
> **🛠 Need it built for you?** I can add this (or any React / React Native feature) to your app at a fixed price. **[Message me on Upwork](https://www.upwork.com/freelancers/~01b46f78c173c3ba9b)**.
>
> Found this tool useful? Please **⭐ the repo** or **[sponsor on GitHub ❤](https://github.com/sponsors/hanif-2000)** — it keeps these tools maintained.

---

A React / React Native hook that shows **your working hours in the visitor's time zone** — whether you're online now, your current or next working window in their local time, and how many hours your working days overlap.

Built for freelancers, agencies and remote teams: _"I'm online 11:30 PM – 11:30 AM your time · 2.5 h overlap with your day."_

- Correct across **daylight saving time** (including DST-change days in both zones, northern and southern hemisphere), **half-hour and 45-minute offsets** (India, Nepal, Newfoundland, Chatham…) and **overnight shifts** (22:00–06:00)
- Detects the visitor's time zone automatically
- TypeScript types included
- Works in React and React Native; the pure function works anywhere
- No dependencies — just `Intl.DateTimeFormat`

```bash
npm install use-timezone-overlap
```

## Usage

```jsx
import { useTimezoneOverlap } from 'use-timezone-overlap';

export function Availability() {
  const o = useTimezoneOverlap({
    timeZone: 'Asia/Kolkata', // your time zone
    start: '10:00',           // your working day, in your time zone
    end: '22:00',
  });

  if (o.error) return null; // e.g. a mistyped time zone
  if (o.sameTimeZone) return <p>We're in the same time zone.</p>;

  const w = o.window ?? o.nextWindow; // the shift in progress, else the next one
  return (
    <p>
      {o.isWorkingNow ? '🟢 Online now. ' : `Back ${w.startDayInViewer} ${w.startInViewer} your time. `}
      My working hours are {w.startInViewer} – {w.endInViewer} your time
      {o.overlapMinutes > 0 && ` · ${(o.overlapMinutes / 60).toFixed(1)} h overlap with your day`}.
    </p>
  );
}
```

The hook re-computes when your current window ends or the next one starts, and at each minute boundary (so `hostNow` / `viewerNow` stay current) — never waiting longer than `refreshMs`. Because of the minute boundary, the wait is never longer than about a minute, whatever `refreshMs` is. If you pass a fixed `now`, it doesn't refresh at all. When the options change, the result is computed with the current time (unless `now` is fixed), even with refreshing off.

### Next.js / server rendering

The server doesn't know the visitor's time zone, and its clock differs from the browser's, so rendering the result on the server causes a hydration mismatch. Pass `ssr: true`: the hook returns `null` on the server and on the first client render, then the real result after mount.

```jsx
'use client';
import { useTimezoneOverlap } from 'use-timezone-overlap';

export function Availability() {
  const o = useTimezoneOverlap({ timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00', ssr: true });
  if (!o || o.error) return null; // or a placeholder of the same size
  return <p>{o.isWorkingNow ? 'Online now' : `Back at ${o.nextWindow.startInViewer} your time`}</p>;
}
```

Alternatively, render on the server with an explicit `now` and `viewerTimeZone` (for example from a cookie) and pass the same values on the client.

### Without React

```js
import { getOverlap } from 'use-timezone-overlap/core';

getOverlap({
  timeZone: 'Asia/Kolkata', start: '10:00', end: '22:00',
  viewerTimeZone: 'America/New_York',
  now: new Date('2026-11-16T17:30:00Z'), // 11:00 PM in India: after hours
  locale: 'en-US',
});
```

Real output:

```json
{
  "hostTimeZone": "Asia/Kolkata",
  "viewerTimeZone": "America/New_York",
  "sameTimeZone": false,
  "hostNow": "11:00 PM",
  "viewerNow": "12:30 PM",
  "isWorkingNow": false,
  "isWorkDay": true,
  "window": null,
  "nextWindow": {
    "start": "2026-11-17T04:30:00.000Z",
    "end": "2026-11-17T16:30:00.000Z",
    "startInViewer": "11:30 PM",
    "endInViewer": "11:30 AM",
    "startDayInViewer": "Mon",
    "startInHost": "10:00 AM",
    "endInHost": "10:00 PM",
    "startDayInHost": "Tue",
    "startsInMinutes": 660
  },
  "overlapMinutes": 150,
  "offsetDifferenceMinutes": -630
}
```

`getOverlap` throws an `Error` for an invalid time zone, time, `workDays` or `now`; the hook returns `{ error }` instead of throwing (also when it is called with no options).

## Options

| Option | Default | Description |
| --- | --- | --- |
| `timeZone` | — (required) | Your IANA time zone, e.g. `"Asia/Kolkata"` |
| `start` / `end` | `"09:00"` / `"17:00"` | Your working day in your time zone, `"00:00"`–`"23:59"`; `end` may also be `"24:00"` (midnight). `end` earlier than (or equal to) `start` means an overnight shift |
| `workDays` | `[1,2,3,4,5]` | Your working weekdays (0 = Sunday). An overnight shift belongs to the day it starts on |
| `viewerTimeZone` | device time zone | The visitor's time zone |
| `viewerHours` | `{ start: "09:00", end: "17:00" }` | The visitor's working day, used for `overlapMinutes` |
| `locale` | runtime default | Locale for the formatted times |
| `now` | current time | Fix the time (tests, SSR): a `Date`, milliseconds since 1970, or an ISO 8601 string such as `"2026-11-16T17:30:00Z"`. Anything else is an error. Turns the hook's refresh off |
| `refreshMs` (hook only) | `60000` | Longest wait between re-computations, in ms. Values above one minute have no extra effect, because the hook also re-computes at each minute boundary. `0`, a negative number, `NaN` or `Infinity` turns refreshing off |
| `ssr` (hook only) | `false` | Return `null` until mounted, for server rendering |

## Returns

| Field | Description |
| --- | --- |
| `isWorkingNow` | A working window is in progress right now |
| `isWorkDay` | Today (your calendar day, in your time zone) is one of `workDays` |
| `window` | The working window in progress — `null` when you're off (after hours, before hours, or a day off) |
| `nextWindow` | The next working window to start, skipping days off. `null` only if `workDays` is empty. `end` is always after `start` (see Notes for shifts inside a skipped hour) |
| `…start` / `…end` | The window as `Date`s |
| `…startInViewer` / `…endInViewer` | The same, formatted as times in the visitor's time zone |
| `…startDayInViewer` | Weekday of the start in the visitor's time zone, e.g. `"Mon"` |
| `…startInHost` / `…endInHost` | The same times in your own time zone, e.g. `"10:00 AM"` / `"10:00 PM"` |
| `…startDayInHost` | Weekday of the start in your time zone. It can differ from `startDayInViewer` |
| `…startsInMinutes` | Minutes from `now` until the start, rounded up to a whole minute: `0` during the first minute after the start, negative after that |
| `window.endsInMinutes` | Minutes from `now` until the window in progress ends, rounded up to a whole minute, so at least `1` ("online for another 45 min"). Only on `window`, not on `nextWindow` |
| `overlapMinutes` | Minutes your working windows overlap the visitor's working window on the visitor's current date (whatever weekday it is for them) |
| `hostNow` / `viewerNow` | Current time in each zone, formatted |
| `sameTimeZone` | Both zones have the same offset right now |
| `offsetDifferenceMinutes` | Visitor offset minus host offset |
| `error` (hook only) | `null`, or the `Error` for invalid options (then no other fields) |

Also exported (from both entry points): `offsetMinutes(date, timeZone)`, `zonedTimeToDate({year, month, day, hour, minute}, timeZone)`, `wallClock(date, timeZone)`, `viewerTimeZone()`, `isValidTimeZone(timeZone)` and `parseHm("09:30")`.

`zonedTimeToDate` resolves a local time that happens twice (when DST ends) to the earlier occurrence, and a local time that doesn't exist (when DST starts) by moving it forward by the gap — 02:30 on a US spring-forward day becomes 03:30, like Temporal's `"compatible"`. Out-of-range fields roll over like `Date.UTC`, which also means years 0–99 are read as 1900–1999.

## Notes

- Needs `Intl.DateTimeFormat` with time zone support, including `formatToParts` and the `hourCycle` option — available in Node and modern browsers. **Not yet tested on React Native's Hermes engine**: check that your Hermes version's `Intl` supports `timeZone`, `formatToParts` and `hourCycle` before relying on it.
- A shift that falls entirely inside a skipped hour (for example 02:30–03:00 on a US spring-forward day) has no real length that day, so it is left out: it is never returned as `window` or `nextWindow`, and adds nothing to `overlapMinutes`.
- Limits: results are checked against current time zone rules. Two kinds of historical date are not handled: days where the calendar itself skips or repeats across midnight (Samoa's missing 30 Dec 2011, Newfoundland's 00:01 changes before 2011) can give a wrong `isWorkingNow`, `nextWindow` or `overlapMinutes`, and UTC offsets with seconds (for example Liberia before 1972, −0:44:30) are rounded to the minute, so `zonedTimeToDate` can be up to 30 seconds off.
- A `now` string must be ISO 8601. With no offset (`"2026-11-16T17:30"`) JavaScript reads it as the device's local time, and a date alone (`"2026-11-16"`) as midnight UTC, so include `Z` or an offset to be exact.
- The package is ESM-only. With TypeScript `"moduleResolution": "bundler"` the types work as is; with `"node16"` / `"nodenext"`, import it from an ES module (`.mts` or `"type": "module"`).

## More packages by Hanif Mohammad

- [rn-firebase-notifications-kit](https://www.npmjs.com/package/rn-firebase-notifications-kit) — Firebase push notifications for React Native in two calls, plus a doctor command that checks your native setup.
- [rn-16kb-check](https://www.npmjs.com/package/rn-16kb-check) — Check APK/AAB builds for Google Play's 16 KB page size requirement and name the package behind each failing library. Also [runs in the browser](https://lightcode.in/tools/16kb-check?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap).
- [rn-privacy-manifest-check](https://www.npmjs.com/package/rn-privacy-manifest-check) — Find which packages use Apple's required-reason APIs and check your PrivacyInfo.xcprivacy declares them.
- [eas-config-check](https://www.npmjs.com/package/eas-config-check) — Catch Expo / EAS config mismatches (projectId, bundle IDs, updates URL) before they break a build. Also [runs in the browser](https://lightcode.in/tools/eas-config-check?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap).
- [react-native-step-loader](https://www.npmjs.com/package/react-native-step-loader) — A blocking modal for multi-step async work, with progress, slow-step warnings and retry from the failed step.

All packages, with download counts: [hanif-2000.github.io/open-source](https://hanif-2000.github.io/open-source/?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap). Built by [LightCode](https://lightcode.in?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap).

## Sponsors

This tool is free and MIT-licensed. Sponsorship pays for keeping it up to date with new store rules and new React Native / Expo versions.

**[Become the first sponsor →](https://github.com/sponsors/hanif-2000)**

<!-- sponsors -->
<!-- Sponsor names and logos are listed here. -->
<!-- /sponsors -->

## License

MIT © [Hanif Mohammad](https://hanif-2000.github.io?utm_source=npm&utm_medium=readme&utm_campaign=use-timezone-overlap)
