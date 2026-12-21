# Habit creation and meal logging

> **Story-split note (updated 21 Dec 2026):** this page preserves the original #IL46X7 / AC1–AC3 scope as history. The umbrella is split into US01–US04. Dave's old AC1 belongs to US01; **old AC2 → US02-AC1 (Jimmy, current story #IL4S8T)** and **old AC3 → US02-AC2**; BR07–BR09 is new US02-AC3. US01/US03/US04 Gitee numbers are pending team association. Current US02 record: `US02.md` under `sprint2/Task-Jimmy/`.
>
> The normal `/` entry uses Lan's `src/real-store.js` and starts empty on a fresh browser. The legacy `/?demo=ac` path name is retained (or `&dev=1` for fail switches). The current complete test suite is 446/446; manual results (including the B-01/B-06 QA, BR15 undo-failure and US02 rerun) are in `sprint2/Task-Jimmy/evidence/`.

Historical original scope: Dave · Sprint 2 · #IL46X7 · AC1 and the meal entry part of AC3 (now US01 + US02-AC2)

## Run locally

Serve the frontend directory with `python3 -m http.server 8765 --bind 127.0.0.1`.
Open the following paths on that server. There is no build step.

| Path | Purpose |
| --- | --- |
| `/` | Device date, real browser storage: fresh browser starts empty; saved records persist across reloads/days |
| `/?demo=sample` | Fixed history sample, including an existing lunch and Drink Water |
| `/?demo=ac` | Start with no habits and a 350 kcal breakfast. Reload to reopen saved records. |
| `/?demo=ac&dev=1` | Use the same records with failure switches and **Reset AC1 & AC3**. |
| `/tests/` | Run the original and new tests in the browser. |

The two explicit demo modes use 19 December 2026. All three modes have separate local storage keys. Resetting the acceptance example leaves the live records and the history sample intact. The tests also run with `node tests/run.mjs` on Node 24.

## Reproduce the two scenarios

1. Open the acceptance example. Save **Drink Water** with a daily target of **3** and **After a meal**. Reload. Today should show one habit at 0/3 with the reminder still selected. Try a blank name, ` drink WATER ` or a target of 1.5. Each attempt should leave the draft open with an error.
2. On the workbench, select **Fail next meal save**. In Diet, enter **Lunch**, **Chicken and rice**, **500**. After the failure, the form should keep all three values. Breakfast should still be the only record, totalling 350 kcal.
3. Choose **Retry**. One lunch brings the total to 850 kcal. The reminder shows 0/3. **Check in** changes the count to 1/3 with 2 left. **Not now** keeps the count unchanged.
4. Edit lunch to 450 kcal. **Keep editing** preserves the saved record. **Replace lunch** keeps its ID, changes the total to 800 kcal and produces no new reminder. With that total, a 1,200 kcal dinner reaches the target. A 1,300 kcal dinner shows a 100 kcal warning and can still be saved.
5. Leave calories blank to exclude that entry from the sum. A positive decimal is valid. Zero, negative and non-numeric values must be corrected before saving.

## Handoff

`src/form-save.js` maps the form fields to the [draft storage contract](API-CONTRACT.md). These are example requests for `createHabit` and `saveMeal`, followed by the receipt for the reminder handler. The IDs here are illustrative.

```json
{
  "createHabit": {"name":"Drink Water","dailyTarget":3,"reminder":"meal","operationId":"habit-1"},
  "saveMeal": {"type":"lunch","name":"Chicken and rice","calories":500,"operationId":"meal-1"},
  "receipt": {"ok":true,"meal":{"id":"m-1","change":"created","totalKcal":850},"duplicate":false}
}
```

The local mock calls `addHabit` with `target`. The proposed `createHabit` method takes `dailyTarget`. Reminders are `none` by default, `meal` or `workout`. Omitted calories are sent as `null`. Retrying an unchanged entry reuses its operation ID. Editing the draft starts a new request.

The adapter must make the saved record available in `getState()` before returning success. Only a fresh `meal_added` result can prompt eligible habits. An edit produces `updated`. Duplicate responses and failures never trigger a prompt. The existing reminder handler owns the check-in.

The integrated build uses Lan's real browser-storage adapter for the normal entry and separate demo keys for `?demo=ac` / `?demo=sample`. The scenarios above were repeated against the final adapter; see `sprint2/Task-Jimmy/evidence/verification.md`.
