# HealthHub · Sprint 2 front-end skeleton (Jimmy)

Home, check-ins, reminders and integration. Plain HTML + CSS + ES modules — **no build step, no dependencies**: open the folder through any static server and it runs.

## Live demo — GitHub Pages (public)

- **Clean app (share with group / teacher):** https://1212-ajx.github.io/healthhub-sprint2-demo/
- **Logic tests:** https://1212-ajx.github.io/healthhub-sprint2-demo/tests/ → `71/71 tests passed`
- **Internal workbench (switcher + mock state + TRY THIS):** https://1212-ajx.github.io/healthhub-sprint2-demo/?dev=1
- **Deployment repo:** https://github.com/1212-AJX/healthhub-sprint2-demo (public — its root is this `sprint2/frontend` folder)

The GitHub Pages site is the clean version. Gitee Pages is unavailable (service suspended), so Gitee remains the team's source/evidence repo and GitHub Pages hosts the demo.

## Run

```powershell
cd "E:\deepseek harness\l5c3team-2\sprint2\frontend"
python -m http.server 8000
# then open http://localhost:8000/
# logic tests: http://localhost:8000/tests/
```

> `file://` won't load ES modules in Chrome — use the local server above (same command works from IDEA's terminal).

### Two views, one codebase

| URL | What you see | Who it is for |
|---|---|---|
| `/` (default) | **Clean app only** — just the 390×844 phone screen on a plain paper background. No header, no screen switcher, no MOCK STATE / TRY THIS, no hints. | group, teacher, demo link |
| `/?dev=1` | Internal workbench: the same app plus the 7-screen switcher, live mock-state readout, “fail next check-in” checkbox, reset and the TRY THIS tips. | us while developing / testing |

The workbench chrome is rendered only when `?dev=1` is present (`src/app.js`, `DEV_MODE`); the deployed root is always the clean version.

## What is in here

```
index.html                 app shell: 7 demo routes (Today / New habit / Reminder sheet / Diet / Training / States / Progress)
styles/tokens.css          the single source of truth for colour, radius, spacing, type
styles/components.css      design-system styles lifted from the v3 board
styles/screens.css         app shell + state/overlay/progress additions
styles/history.css         clickable habit title + habit calendar (opened from Today)
src/sprite.js              icon symbols (hidden SVG sprite)
src/icons.js               icon(name) helper
src/components.js          ← public components (Button, HabitCard, ProgressSegments, ReminderSheet, SkipDialog, Toast…)
src/screens.js             six screen compositions + habit calendar
src/store.js              ← mock data layer + rule helpers (BR01–BR18)
src/app.js                 app shell: event delegation, state, render
tests/index.html + rules.test.js   71 logic assertions (pass in the browser)
docs/API-CONTRACT.md       what we need from Lan / the adapter contract
docs/COMPONENTS.md         component catalogue, tokens and usage
docs/design-v3-board.png   the v3 board this is built from
assets/photos/             3 Unsplash photos (see credits below)
```

## What works right now (mock adapter)

- **Today / Home** — hero (1/2 habits on target), habit cards with count / target / remaining, Check in, Undo, segmented target progress, goal-day chips (week + month), illustrated Workout/Meals tiles.
- **New habit** — trim/empty/duplicate name validation (case-insensitive), positive-integer target stepper, one-of-three reminder choice; save → Home.
- **Check-in** — new operation id each attempt; a retry **reuses** the same operation id + local date (dedupe); saves show a toast with **Undo**; Undo removes today's latest check-in only and recalculates.
- **Reminder sheet** — after a *new* meal is saved or a workout is *first completed* (actual > 0) → prompts only matching, under-target habits (one at a time); `Not now` closes only that prompt; an **edit / plan / skip / failed save never prompts** (BR07–BR09).
- **Diet** — calorie total, meal rows, segment meal type, food name + optional positive calories, replace-same-type = edit (no reminder).
- **Training** — planned/done/behind numbers, aerobic/anaerobic form, 0 actual minutes → “Skip this workout?” dialog (cancel keeps input; confirm saves Skipped, no reminder).
- **States** — the five states gallery + demo controls: `fail next check-in` (shows error banner + Retry → success) and `reset sample data`.
- **Progress** — weekly bars + month goal days per habit.
- **Mock state** sidebar — live numbers (habits, check-ins today, calories, fail flag) + tips.

All data lives in `localStorage` under `healthhub.sprint2.jimmy.mock.v1`; **Reset sample data** restores the seed (Sat 19 Dec 2026: Drink Water 2/3, Stretch 1/1 → 3 & 10, 5 & 13 goal days; 850 kcal; 20 min run).

## What is intentionally NOT done yet

- Lan's real storage API is not here yet — `src/store.js` is the mock adapter with the exact shape we asked for in [docs/API-CONTRACT.md](docs/API-CONTRACT.md). When his contract arrives, map it in **one** adapter file and the screens don't change.
- **Real local date & cross-day refresh** — this standalone demo intentionally pins `DEMO_TODAY = '2026-12-19'` for a repeatable sample. On team integration, derive `today` from the device's local date and hook cross-day refresh (minute tick + `focus` / `visibilitychange`) so counts reset at midnight while past records stay on their original dates. Tracked in [docs/API-CONTRACT.md](docs/API-CONTRACT.md).
- Workout edit UI (store supports `saveWorkout({id})` → `workout_edited`), multi-habit prompt queue works behind the scenes but our two seed habits only produce one prompt.
- Notifications / cross-device / analytics are out of scope (rules.docx §10) and not built.
- No router library: `ui.route` is a demo switch. The real app can plug its router into `screenFor(route, ctx)`.

## Design tokens (from the v3 board)

`--paper:#FBF4E8` · `--pine:#123C31` · `--lime:#D5F16A` · sunrise `#FFA381 / #F3776B` · `--serif: Georgia` · card radius 26 · input 16 · pill 999 · space 4-24. See `styles/tokens.css`.

## Photo credits (Unsplash License)

- Hero — “Sunrise over misty mountains with warm orange sky” — https://unsplash.com/photos/sunrise-over-misty-mountains-with-warm-orange-sky-hwLI8K9zcq0
- Workout tile — `photo-1549298916-b41d501d3772` (tan trainer on golden fabric)
- Meals tile — `photo-1546069901-ba9599a7e63c` (chicken & vegetable bowl)

Photos are used only as in-app imagery; no attribution is required by the Unsplash License but it is recorded here and in `docs/design-v3-notes.md`.

## Sprint context

- Story: #IL46X7 — Habit Creation and Tracking · 8 SP · high
- My Task: **#IL4DCP** — “Build Home, check-ins and reminders, and integrate the app” · 安晋贤 Jimmy · Sprint Backlog → Work In Progress
- Branch: `feature/Jimmy_HomeAndReminders` (from master `2ee0845`)
- Leader's plan (`详细分工.docx`): 主讲 AC2、AC3；负责首页和提醒；潘=规则附件，兰=接口，贺=测试数据；公共组件由 Dave / Jackson 复用。
- Rules: `rules.docx` (attached to #IL46X7).
