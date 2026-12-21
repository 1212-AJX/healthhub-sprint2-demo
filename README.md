# HealthHub · Sprint 2 — integrated front-end

Integrated Sprint 2 front-end. **Current user story: US02 [#IL4S8T](https://edu.gitee.com/CDUT-Sino-British/projects/925393/kanban?issue=IL4S8T) — Respond to habit reminders after meals and workouts** (Jimmy). The original #IL46X7 was split into four independently reviewable stories; the old card and history remain. Task #IL4DCP is now a child of #IL4S8T. Plain HTML + CSS + ES modules — **no build step, no npm dependencies**: serve this folder and it runs.

**Old → new mapping:** #IL46X7 Habit Creation and Tracking (historical umbrella) → US02 **#IL4S8T**. Old **AC2 → US02-AC1** (Dismiss a workout reminder); old **AC3 → US02-AC2** (Check in after lunch); **BR07–BR09 → new US02-AC3** (Avoid duplicate reminders). US01 (Dave) / US03 (Alex) / US04 (Jackson) Gitee links are pending team association. The complete US02 story, evidence table, demo script and Q&A are in [`../Task-Jimmy/US02.md`](../Task-Jimmy/US02.md); historical reports keep the old AC names and old commit numbers.

## Live demo — GitHub Pages

- **Clean app (real browser storage):** https://1212-ajx.github.io/healthhub-sprint2-demo/
- **Tests page:** https://1212-ajx.github.io/healthhub-sprint2-demo/tests/ → `446/446 tests passed`
- **Workbench (dev switches / reset):** https://1212-ajx.github.io/healthhub-sprint2-demo/?dev=1
- **Fixed history sample:** https://1212-ajx.github.io/healthhub-sprint2-demo/?demo=sample
- **Legacy `?demo=ac` sandbox (old AC1 + AC3 naming):** https://1212-ajx.github.io/healthhub-sprint2-demo/?demo=ac&dev=1
- **Deployment repo:** https://github.com/1212-AJX/healthhub-sprint2-demo
- **Team source:** Gitee `feature/Jimmy_HomeAndReminders` → `sprint2/frontend/`

A fresh browser at `/` starts with **no habits, meals or check-ins** — the normal entry uses the real `localStorage` adapter. Use `?demo=sample` to see the 19 Dec 2026 example, or press **Reset sample data** in `?dev=1` to seed today's sample.

## Integration status (updated 21 December 2026)

| Piece | Where it came from | State |
| --- | --- | --- |
| Team frontend with Day/Week/Month progress, diary, habit calendar, habit & meal forms, big illustrations | supplied `HealthHub-Sprint2-Frontend-for-Jimmy` package (256/256 baseline) | installed as the integration base |
| Real browser storage adapter + 73 assertions | Lan (Alex) `feature/Alex_StorageAndRecoveryTask` @ `827f4d4` → `src/real-store.js`, `tests/real-store.test.js` | wired into `app.js` / `tests/run.mjs`; normal entry uses `getRealStore()` |
| `0 left` stays visible after reaching target (BR05 / AC5) | Jimmy `feature/Jimmy_HomeAndReminders` @ `e5616be` | restored in `habitCard`; regression tests added |
| Habit calendar — browsing other months must not change Today | Jimmy's previous fix | verified: month switch reads that month, the Today control still returns to actual today and today's two records |
| Per-habit failed check-in Retry | integration fix (20 Dec) | `src/pending-checkins.js` — each habit keeps its own failed operationId; another habit's success no longer clears it |
| Plan completion entry | integration fix with Jackson's diary/training module | today's planned card offers **Log actual**; saving reuses the record ID, one record, difference −10 min, only first completion can prompt |
| QA **B-06** follow-up (21 Dec) | Jackson He's independent QA on `0a3b185` | completed workouts now offer **Edit actual**; editing reuses the same ID, keeps one row, updates the difference, and never prompts. Save failure leaves the record unchanged. |
| QA **B-01** follow-up (21 Dec) | Jackson He's independent QA on `0a3b185` | Check in now enters a real in-flight **Saving…** state: the clicked button and all check-in / Undo / Retry controls are disabled, repeated taps in that window create no extra operation, and a new tap after completion is a deliberate new check-in. |
| QA **BR15** follow-up (21 Dec) | Lan's US03 evidence on `03cb04a`; frontend gap | a failed **Undo** keeps the original check-in record ID in `ui.pendingUndos`, shows a persistent named **Retry undo** banner, and retries that exact ID by `undoById` — even after a new check-in B is added. Retry/generic Undo for that habit resolves A and leaves B; unchanged records/totals until success. |
| Real date / day rollover | Lan's adapter | device date via `dateKey(new Date())`; `refreshDay()` runs on minute tick, focus and `visibilitychange`; a new day starts at zero, history stays on original dates |

**Automated tests:** `node tests/run.mjs` → **446/446 passed**
(Shared rules 60 · Habit and meal forms 74 · Habit history and local dates 69 · Weekly and monthly progress 25 · Diet and training history 28 · Real storage adapter 73 · Jimmy final integration 87 · **US02 reminders 30**).

The automated suite proves logic/adapters only; the original AC1–AC5 walkthrough, the US02-AC1–AC3 rerun and QA follow-ups are recorded in [`../Task-Jimmy/`](../Task-Jimmy/).

## Run locally

```powershell
cd sprint2/frontend
node tests/run.mjs                      # 446/446
python -m http.server 8765 --bind 127.0.0.1
# open http://127.0.0.1:8765/
```

`start-demo.cmd` starts Python on port 8000 and opens the browser. `file://` won't load ES modules — use a local server or GitHub Pages.

## Entry points and storage

| URL | Storage key | Behaviour |
| --- | --- | --- |
| `/` | `healthhub.sprint2.storage.v1` (real adapter) | Clean phone-only view. Device local date + greeting; fresh browser starts empty; reload / reopen restores all saved records. |
| `/?dev=1` | same as `/` | Same real records plus workbench: screen switcher, live state readout, fail next check-in / habit / meal save, reset seed, tips. Writes here are visible in `/`. |
| `/?demo=ac` or `?demo=ac&dev=1` | `healthhub.sprint2.ac.v1` (demo mock) | Fixed 19 Dec 2026 acceptance seed: no habits, one 350 kcal breakfast. Does not touch real records. |
| `/?demo=sample` | `healthhub.sprint2.sample.v1` (demo mock) | Fixed 19 Dec 2026 history sample: Drink Water 2/3, Stretch 1/1, 850 kcal, two workouts. For calendar, diary & progress screenshots. |
| `/tests/` | isolated test keys | Browser test page running the same suites as `node tests/run.mjs`. |

Only `real-store.js` writes the real key. The demo modes use `createMockStore` from `store.js` with separate keys, so opening a demo can never overwrite real data. Reset in `?dev=1` affects the active mode only.

## What is implemented

- **Today** — sunrise hero (habits on target), habit cards with count / target / remaining, **0 left** kept at/above target, reminder cue, Check in above plain-text Undo, segmented bar, goal-day chips, illustrations.
- **Habit calendar** — click a habit name: month calendar with met/partial/empty/future/before states, days selectable, selected-day ribbon illustration, records with times, Today jump, previous/next month, week/month goal-day counts, check-in/undo only for today.
- **New habit** — trimmed name, empty/duplicate (case-insensitive), positive integer target, one of `none / meal / workout`; request reuse on retry; disabled controls while saving; busy/error states with focus.
- **Diet** — calorie total, meals by type, edit (replace confirm) with same record ID, optional positive decimal/blank calories, over-target warning allowed, date browsing (past read-only), meal attempt persisted on failure & retried with same operationId.
- **Training** — planned/completed/skipped cards, signed difference only when completed with a plan, plan-only save (no reminder), complete a plan in place (**Log actual**, same record ID), edit a completed result in place (**Edit actual**, same record ID, no reminder), skip confirm dialog (cancel keeps input; confirm saves Skipped, no reminder), past days read-only, date browsing.
- **Progress** — week/month aggregates from the same check-in rows, week & month navigation, accessible bars with readout; habit history from the same rows.
- **Reminders** — after saving a **new** meal: only linked after-meal habits still under target are queued; after **first completion** of a planned/completed workout: linked after-workout habits still under target; shown one at a time; Not now closes only the current sheet; edit / plan only / skip / failure never prompt.
- **Check-in & retry** — shared by Home, reminder sheet and habit calendar; a check-in immediately enters a visible **Saving…** state (~600 ms), disables the triggering Check in, other Check in / Undo / Retry controls and repeated taps in that window create only one operation; success increments and shows Undo; failure keeps count, shows per-habit error with Retry; retry reuses original `habitId` + `operationId` + `localDate`; per-habit pending state survives other habits' successes; retry never resaves the meal.
- **Undo** — `undoLast(habitId)` / `undoById(recordId)`; latest today only; disabled at zero; recalcs today/week/month from remaining rows; failed storage write leaves records untouched and keeps the original record ID in `ui.pendingUndos`. A persistent `Couldn’t undo… [Retry undo]` banner retries that exact record on every retry; a later check-in B for the same habit does not steal it (its toast Undo is suppressed until the failed undo resolves, generic Undo for that habit routes to the pending target). Success clears the pending target; repeated undo of an already-removed record is harmless.
- **Day rollover** — `refreshDay()` in the real adapter; app checks on minute tick / focus / visibility; old records stay on original date; a retry may complete for its original date; new day starts at 0.
- **States** — workbench page describing Empty / Loading / Success / Warning / Error copy; validation never colour-only; focus return after renders.

## Files

```
index.html                 app entry — loads tokens/components/screens/history/progress/diary CSS then src/app.js
src/app.js                 app shell: store selection, state, events, render, demo modes, workbench
src/real-store.js          Lan's localStorage adapter (Habit, CheckIn, Meal, Workout)
src/store.js               shared selectors/helpers + createMockStore for fixed demo/test seeds
src/pending-checkins.js    per-habit failed check-in operation map + pending banner helper
src/pending-undos.js       per-habit failed undo target (original check-in ID) + Retry undo banner
src/form-rules.js          validation, meal preview, calorie formatting (Dave)
src/form-save.js           entry request lifecycle and store write mapping
src/screens.js             screen compositions + Today/Diet/Training/States routing
src/habit-history.js       habit calendar screen + greeting + monthStep
src/diary.js               diary date navigation, activity card, meals helpers
src/progress.js            weekly / monthly progress screen
src/components.js          shared components (Button, HabitCard, ReminderSheet, SkipDialog, Toast, ...)
src/icons.js / sprite.js   SVG icon sprite
styles/                    tokens.css · components.css · screens.css · history.css · progress.css · diary.css
assets/                    3 Unsplash photos + 2 illustrated habit ribbons (habit-water.png / habit-stretch.png)
tests/                     8 suites, 446 assertions (includes `us02.test.js`); tests/run.mjs for Node or /tests/ in the browser
docs/                      AC1-AC3, HISTORY, API-CONTRACT, COMPONENTS, design notes, GROUP-MESSAGE
```

## Known limitations / open items

- Real storage is **browser localStorage only**: no cross-device / cross-browser sync, no server backup, no multi-tab concurrency coordination. Clearing site data loses records. A shared service is a later step.
- `undoLast` / `undoById` only accept **today's** check-ins. Undoing a previous date is rejected (existing UI contract); the PO/rules note about original-date undo remains to confirm.
- Completed-workout editing is now exposed in the UI (**Edit actual** → same record ID → `workout_edited` → no reminder). The QA follow-ups B-01 and B-06 are closed in this build.
- Training write-failure is covered by the real-store tests; the workbench failure switches for training are not exposed as UI toggles (habit + meal save + check-in are).
- Fixed demo modes (`?demo=ac`, `?demo=sample`) stay pinned to 19 Dec 2026 on purpose; only the normal `/` uses the device date.
- No frontend router library: route is app state. No service worker.

## Credits

- Dave — habit creation and meal form rules / diary (form-rules, form-save paths)
- Alex (Lan) — real localStorage adapter, retry/undo/day rollover (`src/real-store.js`, tests)
- Jackson (He) — weekly/monthly progress, training diary module and history UI
- Jimmy (An) — Home, shared components, reminders, clean presentation view, habit calendar follow-up, final integration & release
- Leader — supplied integrated total frontend package and `Jimmy-Frontend-Integration.md` standard (20 Dec 2026)

Photo credits (Unsplash License): hero sunrise `hwLI8K9zcq0`; workout tile `photo-1549298916-b41d501d3772`; meal bowl `photo-1546069901-ba9599a7e63c`. Notes: `docs/design-v3-notes.md`.

## Sprint context

- **Current user story (Jimmy): US02 #IL4S8T** — Respond to habit reminders after meals and workouts · Sprint 2 · priority high · **5 SP proposal (team to confirm)**
- Original umbrella story (historical, not current reporting): #IL46X7 Habit Creation and Tracking · 8 SP
- Jimmy Task #IL4DCP (now child of #IL4S8T) — “Build Home, check-ins and reminders, and integrate the app”
- Branch: `feature/Jimmy_HomeAndReminders` · Gitee team source · MR !12
- Course: CHC5056 · L5C3-T2 · Oxford Brookes partnership · 2026-27
