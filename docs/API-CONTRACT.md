# API / adapter contract — after Sprint 2 integration

**Status:** integrated 20 December 2026. The normal app (`/`) now writes through **`src/real-store.js`** (Lan's `Task-Alex` handover @ `827f4d4`, branch `feature/Alex_StorageAndRecoveryTask`). `src/store.js` is kept for pure helpers/selectors and for the fixed demo/test seeds. This file describes the contract actually consumed by the frontend now.

## 1. State shape read by the UI

`store.getState()` returns the same shape for the real adapter and mock seeds:

```ts
type Reminder = 'none' | 'meal' | 'workout';

interface Habit {
  id: string;
  name: string;
  dailyTarget: number;   // positive integer
  reminder: Reminder;    // one of three — never two booleans (BR03)
  icon: 'drop' | 'stretch' | 'spark';
  createdAt: string;     // YYYY-MM-DD local
  operationId?: string;  // create idempotency
}
interface CheckIn { id: string; habitId: string; localDate: string; time: string; operationId: string; }
interface Meal { id: string; date: string; type: 'breakfast' | 'lunch' | 'dinner'; name: string; calories: number | null; operationId?: string; }
interface Workout { id: string; date: string; type: 'aerobic' | 'anaerobic'; name: string; planned: number | null; actual: number | null; status: 'planned' | 'completed' | 'skipped'; }
```

`state.today` is the local date (`YYYY-MM-DD`). `state.checkIns` is the source of truth for Today counts, habit calendars and the week/month progress screens.

## 2. Save outcomes that drive reminders

```ts
type SaveKind =
  | 'meal_added'               // new meal → may queue after-meal habits still under target
  | 'meal_edited'              // same-day same-type replace → NO reminder (BR07)
  | 'workout_planned'          // plan only → NO reminder
  | 'workout_first_completed'  // first completion / plan completed with actual > 0 → may queue after-workout habits
  | 'workout_skipped'          // 0 actual with plan → NO reminder
  | 'workout_edited';          // editing a completed result → NO reminder
```

Only a **successful new meal** or **successful first completion** can prompt. Reminder eligibility is also filtered by matching `reminder` and `todayCount < dailyTarget`. Not now closes the current prompt only. Edits, plan-only, skip and failed saves never prompt. (BR08/BR09)

## 3. Methods on the real adapter (`src/real-store.js`)

`createRealStore({ storageKey?, today?, storage? })` / `getRealStore()` expose:

| Method | Behaviour |
| --- | --- |
| `getState()` | current state object; reads come from here |
| `refreshDay()` | compares device date to `state.today`; new local day updates today and returns true; history is kept |
| `createHabit({ name, dailyTarget, reminder, operationId? })` (alias `addHabit` accepting `target` too) | validates via `form-rules`; duplicate operationId returns existing habit; returns `{ok, habit}` or validation errors |
| `saveMeal({ type, name, calories, operationId? })` | validates; same-day same-type = edit; commit only after storage accepts; returns `{ok, record, kind: meal_added \| meal_edited}` or `{ok:false, error:'storage_failed'\|...}` |
| `saveWorkout({ id?, type, name, planned, actual, skipConfirmed? })` | plan / skip / first-completed / edited; past-day edit → `past_day_not_supported`; **pass `id` to complete an existing planned session in place**; storage failure returns no kind |
| `checkIn({ habitId, operationId, localDate? })` | new check-in only for today; idempotent by operationId; failed attempt is remembered in memory so same operationId + localDate can be retried, including after midnight; invalid requests → `invalid_checkin`; failed write → `checkin_save_failed` |
| `undoLast(habitId)` / `undoById(checkInId)` | removes that saved record today, recalculates from remaining rows; failed storage write returns `storage_failed` and leaves records; today only |
| `setDebug({ failNextCheckIn })` | makes only the next check-in fail (consumed by test); used by workbench |
| `reset()` | reseeds the active mode (used by **Reset sample data**; in real mode this replaces real records with today's sample) |
| `subscribe(fn)` / `storageOK()` | reserved helpers; current UI re-renders after actions |

`real-store` storage key: **`healthhub.sprint2.storage.v1`**.

### Error/semantics the UI relies on

- **Retry reuses** original `habitId` + `operationId` + `localDate`; repeated success returns the existing record as `duplicate: true` and never adds a second row.
- **Storage failure** leaves counts/records/inputs unchanged; UI shows failure and offers Retry for that operation only.
- **Undo** is by record ID; one record can be removed once; failure does not decrement. The UI keeps a failed undo target in `ui.pendingUndos` (habit → original `checkinId`) and retries that exact ID via `undoById`; it does not fall back to `undoLast` and does not lose the target when a new check-in B is added.
- **Day rollover / real date** is implemented: app calls `refreshDay()` on a minute tick, `focus`, `visibilitychange` and before actions; `today` comes from the device local date. Retrying after midnight keeps the original `localDate`; the new day starts at 0.
- A failed check-in belongs to its habit: the app keeps one pending failed operation per habit (`src/pending-checkins.js`). Another habit's success must not clear it.
- A failed undo belongs to its habit and original record ID (`src/pending-undos.js`): persistent `Retry undo` banner, Retry uses `undoById(originalId)`, generic Undo / toast Undo for that habit resolves the pending target first, and a new B toast suppresses its own Undo until the original failed undo is resolved. Success clears it; repeated undo of an already removed record is harmless.

## 4. Demo modes and separations

| Entry | Store | Storage key |
| --- | --- | --- |
| `/`, `/?dev=1` | real adapter | `healthhub.sprint2.storage.v1` |
| `/?demo=ac`, `?demo=ac&dev=1` | `createMockStore({seed: acceptanceSeed})` | `healthhub.sprint2.ac.v1` |
| `/?demo=sample` | `createMockStore()` fixed seed | `healthhub.sprint2.sample.v1` |

Demo stores use `getMockStore`/`createMockStore` only. They never write the real key. A fixed sample stays pinned to 19 Dec 2026; only the normal entry uses the device date.

## 5. Remaining limits / follow-ups

- No server/shared database: real adapter is browser localStorage only (same device/browser; no cross-device sync; clearing site data loses records).
- Multi-tab writes are not coordinated.
- Past-day undo is still rejected by `undoById` (today-only contract) — rules/PO confirmation outstanding.
- Completed workout editing is exposed through **Edit actual** → `saveWorkout({id})` → `workout_edited` (same record ID, no reminder). QA B-06 closed 21 Dec 2026.
- Check-in saves have an in-flight UI state (`Saving…`, buttons disabled, 600 ms window, state guard). QA B-01 closed 21 Dec 2026; the adapter remains synchronous and retry still reuses the original operation.
- Failed undo keeps the original record ID + shows Retry undo; verified after adding B that retry removes A, leaves B, and repeated undo is harmless. BR15 frontend gap closed 21 Dec 2026.
- Training storage-failure UI switch is not exposed; covered in `tests/real-store.test.js`.

*For the detailed AC4 architecture, options, limitations and evidence see Lan's `sprint2/Task-Alex/` on branch `feature/Alex_StorageAndRecoveryTask` @ `827f4d4`.*
