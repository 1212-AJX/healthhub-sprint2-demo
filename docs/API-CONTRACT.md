# API contract — what Jimmy's Home / check-ins / reminders need from Lan

**Status:** draft v1 (2026-12-19) — for 兰 Alex to confirm / rename to his real API.
The app is already running against `src/store.js` (mock). When Lan's interface is ready, map his shape
onto this contract in one adapter — no screen edits needed.

Source of truth for behaviour: `rules.docx` BR01–BR18 (attached to **#IL46X7**) and the leader's 详细分工.

## 1. Data shapes (minimum fields the front end reads)

```ts
type Reminder = 'none' | 'meal' | 'workout';

interface Habit {
  id: string;
  name: string;
  dailyTarget: number;              // positive integer (3 for Drink Water)
  reminder: Reminder;               // ★ ONE of three — not two independent booleans (BR03)
  createdAt: string;                // 'YYYY-MM-DD' (local date)
}

interface CheckIn {
  id: string;                       // record id — Undo removes by this id (BR13–BR15)
  habitId: string;
  localDate: string;                // 'YYYY-MM-DD' of the original attempt (BR12)
  time: string;                     // 'HH:mm' shown on the progress timeline
  operationId: string;              // same on retry; a repeated request writes once (BR12)
}

interface Meal {
  id: string;
  date: string;                     // 'YYYY-MM-DD'
  type: 'breakfast' | 'lunch' | 'dinner';
  name: string;
  calories: number | null;          // null = blank → contributes 0 to total
}

interface Workout {
  id: string;
  date: string;
  type: 'aerobic' | 'anaerobic';
  name: string;
  planned: number | null;           // minutes
  actual: number | null;            // 0 with a plan = Skipped (after confirm)
  status: 'planned' | 'completed' | 'skipped';
}
```

## 2. Outcome enum — this is what decides whether a reminder appears

```ts
type SaveKind =
  | 'meal_added'               // → may prompt after-meal habits
  | 'meal_edited'              // same-day same meal-type replace = edit → NO reminder (BR07)
  | 'workout_planned'          // plan only → NO reminder
  | 'workout_first_completed'  // first save with actual > 0 → may prompt workout habits (BR08)
  | 'workout_skipped'          // 0 min → Skipped → NO reminder
  | 'workout_edited';          // edit after completion → NO reminder (BR08)
```

Rules in one line (BR09): `prompt each linked habit once per qualifying activity, only when its reminder
setting matches and today's count < target`. Each habit answers independently (`Check in` / `Not now`).
`Not now` only closes that prompt. `Undo` itself never triggers a prompt.

## 3. Methods

| purpose | call (suggested) | returns |
|---|---|---|
| read habits | `listHabits()` | `Habit[]` |
| read today's records | `listToday(date)` | `{ habits, checkIns, meals, workouts }` (or separate reads) |
| create habit | `createHabit({ name, dailyTarget, reminder })` | `{ ok:true, habit }` or `{ ok:false, error:'name_empty'\|'name_duplicate'\|'target_invalid' }` |
| save meal | `saveMeal({ type, name, calories })` | `{ ok:true, kind:'meal_added'\|'meal_edited', record:Meal }` |
| save workout | `saveWorkout({ id?, type, name, planned, actual })` | `{ ok:true, kind:SaveKind, record:Workout }` **or** `{ ok:false, error:'skip_confirm_required' }` when actual=0 with a plan |
| first check-in | `checkIn({ habitId, operationId, localDate })` | `{ ok:true, record:CheckIn, duplicate?:true }` or `{ ok:false, error:'checkin_save_failed' }` |
| retry check-in | `checkIn(<same payload>)` | **reuse the same operationId + localDate** → either returns the same record or creates exactly once |
| undo latest today | `undoLast(habitId)` → `undoCheckIn(checkInId)` | `{ ok:true, record }` / `{ ok:false, error:'nothing_to_undo' }` |
| test hook (mock only) | `setDebug({ failNextCheckIn })` | for the Error + Retry state |

### What I do with each field

- `kind` → **only** `meal_added` / `workout_first_completed` can create a prompt.
- `checkIn().record.id` → passed back to `undoCheckIn(id)`; one record can only be removed once (BR15).
- `checkIn().record.localDate` → displayed on the timeline; undo must recalc that date.
- Failure → keep input, saved records and totals unchanged; offer **Retry for that operation only**.
  Don't re-submit the meal/workout (BR11).
- When a retry succeeds after midnight, the record counts on the **original** localDate (BR12).

## 4. My adapter boundary (`src/store.js`)

`createMockStore()` exposes exactly the methods the screens call:

`getState() · subscribe() · addHabit() · checkIn() · undoLast() · undoById() · saveMeal() · saveWorkout() · setDebug() · reset()`

Selectors (read-only helpers) live in the same file:
`habitStats(state,id) → {count,target,remaining,met,weekDays,monthDays}`, `todayCalories`, `qualifyingHabits(state,kind)`, `weekKeys`, `goalDaysBetween`.

### Lan's integration TODO checklist

- [ ] confirm field names / enum names (`SaveKind`) — if different, write a `toUIKind()` map in the adapter.
- [ ] confirm `checkIn` accepts an **operationId** and `localDate` (retry semantics BR12).
- [ ] confirm `undoCheckIn(recordId)` and that it recalculates daily/weekly/monthly.
- [ ] confirm `saveWorkout` returns the **first completion vs edit** distinction.
- [ ] confirm the "only next check-in fails" test switch shape.
- [ ] replace `getMockStore()` in `src/app.js` with the real adapter; keep the UI methods unchanged.
- [ ] **Real local date + cross-day refresh (do not forget at integration):** derive `today` from the device's local date (`dateKey(new Date())`), not the fixed `DEMO_TODAY`. On minute tick / `focus` / `visibilitychange`, call the day-rollover refresh: a new day starts at 0 counts, existing records stay on their original `localDate`, and retries keep the original `operationId` + `localDate` (BR06/BR12). Today's counters and the habit-calendar "today" card must always read `state.today` directly, never the month being browsed. Use fixed seeds only for tests / explicit demo modes.

## 5. Not from Lan (owned elsewhere)

- **贺 / stats** — `weekDays`, `monthDays`, `remaining` values come from his progress calculation; if
  he exposes the stats card, my `habitStats()` can call it instead of the mock selector.
- **潘 / rules** — validation wording and edge cases follow `rules.docx`.
