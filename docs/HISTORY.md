# HealthHub · Habit and activity history

This integrated build extends Jimmy's frontend and the earlier AC1/AC3 form changes, and now runs on Lan's real localStorage adapter (`src/real-store.js`). Run `python3 -m http.server 8765 --bind 127.0.0.1` from the frontend folder. No build step is needed.

## Choose a view

| Path | Behaviour |
| --- | --- |
| `/` | Uses the device's local day and greeting with real browser storage. A fresh browser starts empty; later visits preserve saved records and original dates. |
| `/?demo=sample` | Fixed reproducible calendar on 19 Dec 2026 (separate demo key). Water starts at 2/3. The previous day has three check-ins, three meals and two workouts. |
| `/?demo=ac` | Separate acceptance example with no habits and one 350 kcal breakfast. |
| `/tests/` | Runs all the logic checks in the browser. Alternatively, run `node tests/run.mjs` on Node 24. |

Append `&dev=1` to either demo URL to enable the test switches and reset that example. The device-date view has its own controls at `/?dev=1`. Resetting it replaces its local records.

## Walkthrough

1. In the history sample, select **Drink Water** in Today. Pick **18 Dec**. The calendar shows 3/3 and the times 08:15, 12:30 and 18:20. Earlier dates are read-only. Return to **Today** to record or undo a check-in.
2. Go from 2/3 to 3/3 and 4/3. The week gains just one goal day. Undo twice and the weekly and monthly counts return to their earlier values.
3. In **Progress**, switch between Week and Month. Use the arrows to browse earlier periods, select a bar to inspect the count and open a habit's name for that day’s history. Back restores the selected period.
4. In **Diet** or **Training**, use the date picker or arrows to view **18 Dec**. The known calories add up to 930. One meal has no calorie value. The two workouts total 50 actual minutes with differences of +5 and −5 minutes. Today's draft remains available when you return.
5. In the device-date view, a new local day starts at zero. Weeks begin on Monday. Months follow the calendar. A check-in retried after midnight while the app is open retains the original date, time and operation ID.

## Module handoff

The table follows the team's division of responsibilities for review. The new history work is a shared, AI-assisted integration draft. The existing commits identify the original authors. Each teammate can review the changes to their area before merging.

| Area | Review with | Files to check |
| --- | --- | --- |
| Home, navigation, clock, reminders and check-in controls | Jimmy | `src/app.js`, `src/components.js` and `src/screens.js` |
| Habit creation, habit details and meal entry | Dave | `src/habit-history.js`, `src/form-rules.js`, `src/form-save.js` and the Diet form |
| Local dates, record storage and retry | Alex | `src/store.js` and the [adapter contract](API-CONTRACT.md) |
| Week/month progress, training history and integrated tests | Jackson | `src/progress.js`, `src/diary.js` and the Training screen |

The shared date controls serve Diet and Training. The calendar and charts read the same check-in records. Lan's real adapter preserves each record's habit ID, local date, time and operation ID and keeps previous dates available. The integrated build is verified against it — see `sprint2-Task-Jimmy/evidence/` and `integration.md`.
