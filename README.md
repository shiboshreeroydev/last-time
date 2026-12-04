<p align="center">
  <a href="https://last-time-ot21.netlify.app/"><strong>▶ Try it live — Last Time</strong></a>
</p>

<p align="center">
  <img src="logo.png" width="128" height="128" alt="Last Time logo — a teal clock with a green checkmark">
</p>

# Last Time — when did I last do this?

A calm log for everyday things, built for the ADHD / "I forgot when I last
did that" problem: *"is there an app that you can just remember stuff?? … I
want something like the normal calender but if I put it on a specific date, I
can search for the last time I did something."*

Reminder apps nag with notifications. A calendar can't answer "when did I last
do X?" This app does exactly one thing: **log it once, and the answer is
always here.**

## Open it

No build step, no account, no backend. Works offline.

- **Double-click** `index.html`, or
- Serve it: `python3 -m http.server 8000` in this folder, then open
  http://localhost:8000/

Installable as a PWA (manifest + service worker + icon) — "Add to Home Screen"
in your phone browser.

## What it does

- **Log an event** — "washed my hair", "changed bedsheets", "watered plants"
  — with a date/time (defaults to now, editable). Each thing shows
  "Last time: 3 days ago (Dec 2)" with days-since in big type.
- **Search** — type "hair" and see the last time, full history, and days
  since. Fuzzy matching: "whr" finds "washed hair".
- **"Did it now"** — one tap to log right now.
- **Starter things** (one-tap add): washed hair, brushed teeth, changed
  bedsheets, cleaned bathroom, watered plants, took medication, laundry,
  vacuumed, changed oil, backed up files. Add any custom thing; rename,
  edit, or delete a thing or a single log entry.
- **Gently-overdue hints, not notifications** — a thing turns soft amber when
  due and soft red when overdue, based on your target ("every 7 days") or
  your learned usual gap (median of your history). No push, no alarms.
- **Stats** — total logs, this-week count, longest day streak, most
  consistent thing.
- **Your data stays yours** — localStorage only, nothing uploaded. Export
  JSON / CSV, import JSON, clear-all with confirm.
- **Design** — calm, warm, big tap targets, no clutter, dark/light mode,
  mobile-first, keyboard accessible.

## Files

| File | What it is |
|---|---|
| `index.html` | The app shell (search, stats, things, dialogs) |
| `app.js` | UI + storage (localStorage) |
| `core.js` | Pure logic: days-since, relative time, last-time, median gap, overdue status, fuzzy search, stats, CSV/import validation — shared by app and tests |
| `styles.css` | Calm warm theme, dark/light, mobile-first |
| `manifest.webmanifest`, `sw.js` | PWA: installable, works offline |
| `icons/` | App icon (SVG + 192/512 PNG) |
| `tests/core.test.mjs` | 12 tests for the core logic |

## Tests

```bash
node --test tests/core.test.mjs   # 12/12 pass
```

Covers days-since, relative time, last-time lookup, median gap, overdue
status, fuzzy search + ranking, stats (streak, most consistent), and
export/import round-trip + CSV.
