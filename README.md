# Time & Productivity Tools

Nine free time and productivity tools, built as a static site for GitHub Pages. No backend, no database, no paid APIs, no tracking — everything runs in the visitor's browser using their device clock and the browser's built-in IANA time-zone data (so daylight saving time is handled automatically).

## Tools

| Page | What it does |
|---|---|
| `index.html` | Home page with a card linking to every tool |
| `timezone-converter.html` | Convert a date/time between any two IANA time zones |
| `world-clock.html` | Live times for major cities, with add/remove and localStorage persistence |
| `countdown-timer.html` | Countdown to any date/time, with a shareable link (target in the URL query string) and copy-link button |
| `christmas-countdown.html` | Live countdown to the next 25 December |
| `new-year-countdown.html` | Live countdown to the next 1 January |
| `pomodoro-timer.html` | Pomodoro timer (25 min focus / 5 min break, customisable) with a task list stored in localStorage |
| `stopwatch.html` | Stopwatch with start/stop/reset and lap times |
| `meeting-planner.html` | Pick 2–4 time zones and a date; shows overlapping 9–5 working hours |
| `unix-timestamp-converter.html` | Unix timestamp ↔ human date, seconds and milliseconds, local + UTC |

## Files

- `index.html` — home page
- `styles.css` — shared styles (system fonts, responsive card layout)
- `tools.js` — shared logic as pure functions, exported with a UMD pattern so it works in the browser (`window.TimeTools`) and in node (`require`)
- `test.js` — node tests for the core logic (not shipped in the ZIP)
- `sitemap.xml` — every page under `https://aatir125.github.io/time-productivity-tools/`
- One HTML file per tool (listed above)

## How to deploy to GitHub Pages

1. Create a public GitHub repository named `time-productivity-tools` under the `aatir125` account.
2. Upload the contents of this folder (all files except `test.js`) to the repository's default branch.
3. In the repository, go to **Settings → Pages**, set the source to **Deploy from a branch**, pick the default branch and the `/ (root)` folder, and save.
4. The site will be live at `https://aatir125.github.io/time-productivity-tools/` within a few minutes.

## Testing

Run the node tests (from inside this folder):

```bash
node test.js
```

All tests must pass. The tests cover countdown math, Unix timestamp conversion both ways, time-zone conversion in winter and summer (including DST offsets), the next-Christmas / next-New-Year logic, meeting-planner overlap (including a no-overlap case), and stopwatch/Pomodoro formatting.

## Notes

- Every tool page includes a how-it-works section, a worked example, and a short FAQ.
- Times come only from the visitor's own clock and the browser's `Intl` API — no live data or external services.
