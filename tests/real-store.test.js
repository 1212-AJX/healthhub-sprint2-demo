// AC4 storage tests: persistence, operation-id retry, undo, dates, meal/workout kinds.
// Runs in both the browser test page and `node tests/run.mjs`.
import { createRealStore } from '../src/real-store.js';
import {
  todayCount, todayCalories, qualifyingHabits, SAVE_KIND, checkInsFor,
} from '../src/store.js';

const DAY = '2026-12-19';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

function blockableStorage() {
  const map = new Map();
  const storage = {
    blocked: false,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      if (storage.blocked) throw new Error('Storage is blocked');
      map.set(key, String(value));
    },
  };
  return storage;
}

export function runRealStoreTests() {
  const out = [];
  const eq = (name, actual, expected) => out.push({ name, pass: Object.is(actual, expected), actual, expected });
  const ok = (name, cond, actual = null) => out.push({ name, pass: !!cond, actual, expected: 'truthy' });

  const make = (storage = memoryStorage()) =>
    createRealStore({ storageKey: 'real-test', today: DAY, storage });

  /* ---------- initial state is empty, not the sample seed ---------- */
  {
    const s = make();
    eq('real: starts with no habits', s.getState().habits.length, 0);
    eq('real: starts with no check-ins', s.getState().checkIns.length, 0);
    eq('real: starts with no meals', s.getState().meals.length, 0);
    eq('real: today comes from the injected clock', s.getState().today, DAY);
    eq('real: debug flag defaults off', s.getState().debug.failNextCheckIn, false);
  }

  /* ---------- createHabit, validation, operation-id duplicate ---------- */
  {
    const s = make();
    const h = s.createHabit({ name: '  Drink Water ', dailyTarget: 3, reminder: 'meal', operationId: 'habit-op-1' });
    ok('real: createHabit accepts dailyTarget', h.ok && h.habit.name === 'Drink Water'
      && h.habit.dailyTarget === 3 && h.habit.reminder === 'meal');
    eq('real: createHabit stores one habit', s.getState().habits.length, 1);
    const d = s.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal', operationId: 'habit-op-1' });
    ok('real: createHabit duplicate operation is idempotent', d.ok && d.duplicate === true);
    eq('real: duplicate operation adds no habit', s.getState().habits.length, 1);
    eq('real: empty name rejected', s.createHabit({ name: ' ', dailyTarget: 1 }).error, 'name_empty');
    eq('real: duplicate name ignoring case rejected', s.createHabit({ name: ' drink WATER ', dailyTarget: 1 }).error, 'name_duplicate');
    eq('real: target 0 rejected', s.createHabit({ name: 'Stretch', dailyTarget: 0 }).error, 'target_invalid');
    eq('real: decimal target rejected', s.createHabit({ name: 'Stretch', dailyTarget: '1.5' }).error, 'target_invalid');
    const st = s.addHabit({ name: 'Stretch', target: '1', reminder: 'workout' });
    ok('real: addHabit target alias still works', st.ok && st.habit.dailyTarget === 1);
  }

  /* ---------- AC4: failed check-in, retry with same op id, duplicate, undo ---------- */
  {
    const storage = memoryStorage();
    const s = make(storage);
    const h = s.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal' }).habit;
    const first = s.checkIn({ habitId: h.id, operationId: 'ci-1', localDate: DAY });
    ok('real: first check-in succeeds', first.ok);
    eq('real: count becomes 1', todayCount(s.getState(), h.id), 1);

    s.setDebug({ failNextCheckIn: true });
    const failed = s.checkIn({ habitId: h.id, operationId: 'ci-2', localDate: DAY });
    ok('real: failed check-in is reported', failed.ok === false && failed.error === 'checkin_save_failed');
    eq('real: failed check-in changes nothing', todayCount(s.getState(), h.id), 1);
    eq('real: failure consumes the test switch', s.getState().debug.failNextCheckIn, false);

    const retried = s.checkIn({ habitId: h.id, operationId: 'ci-2', localDate: DAY });
    ok('real: retry with the same operationId succeeds', retried.ok);
    eq('real: retry adds exactly one record', todayCount(s.getState(), h.id), 2);
    const replay = s.checkIn({ habitId: h.id, operationId: 'ci-2', localDate: DAY });
    ok('real: replay returns duplicate without adding', replay.ok && replay.duplicate === true);
    eq('real: replay leaves the count at 2', todayCount(s.getState(), h.id), 2);

    const reopened = make(storage);
    eq('real: a new store instance reopens the same saved records', todayCount(reopened.getState(), h.id), 2);

    const undone = reopened.undoLast(h.id);
    ok('real: undoLast removes the latest record', undone.ok);
    eq('real: undo brings the count to 1', todayCount(reopened.getState(), h.id), 1);
    const again = reopened.undoById(undone.record.id);
    ok('real: undoing the same record twice is harmless', again.ok === false);

    const stretch = reopened.addHabit({ name: 'Stretch', target: '1', reminder: 'workout' }).habit;
    reopened.checkIn({ habitId: stretch.id, operationId: 'stretch-1', localDate: DAY });
    const stretchBefore = todayCount(reopened.getState(), stretch.id);
    reopened.undoLast(h.id);
    eq('real: undoing water does not remove a stretch check-in',
      todayCount(reopened.getState(), stretch.id), stretchBefore);
    eq('real: undo also recalculates the water count', todayCount(reopened.getState(), h.id), 0);
  }

  /* ---------- invalid check-in requests are rejected ---------- */
  {
    const s = make();
    const h = s.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal' }).habit;
    const noOp = s.checkIn({ habitId: h.id, localDate: DAY });
    ok('real: missing operationId is invalid', noOp.ok === false && noOp.error === 'invalid_checkin');
    const noHabit = s.checkIn({ habitId: 'missing-habit', operationId: 'no-habit', localDate: DAY });
    ok('real: unknown habit is invalid', noHabit.ok === false && noHabit.error === 'invalid_checkin');
    const newPast = s.checkIn({ habitId: h.id, operationId: 'manual-past', localDate: '2026-12-18' });
    ok('real: new past-day check-in is invalid', newPast.ok === false && newPast.error === 'invalid_checkin');
    const newFuture = s.checkIn({ habitId: h.id, operationId: 'manual-future', localDate: '2026-12-20' });
    ok('real: new future check-in is invalid', newFuture.ok === false && newFuture.error === 'invalid_checkin');
    eq('real: invalid requests write nothing', s.getState().checkIns.length, 0);
  }

  /* ---------- failed retry across midnight, day rollover, past-day guard ---------- */
  {
    let day = DAY;
    const roll = createRealStore({
      storageKey: 'real-roll-test', today: () => day, storage: memoryStorage(),
    });
    const rh = roll.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal' }).habit;
    roll.setDebug({ failNextCheckIn: true });
    const failed = roll.checkIn({ habitId: rh.id, operationId: 'midnight-op', localDate: DAY });
    ok('real: pre-midnight check-in fails', failed.ok === false && failed.error === 'checkin_save_failed');
    eq('real: failed attempt writes nothing', roll.getState().checkIns.length, 0);
    const wrongDate = roll.checkIn({ habitId: rh.id, operationId: 'midnight-op', localDate: '2026-12-18' });
    ok('real: a failed request cannot be retried with a different date',
      wrongDate.ok === false && wrongDate.error === 'invalid_checkin');
    day = '2026-12-20';
    ok('real: refreshDay reports a new local day', roll.refreshDay() === true);
    eq('real: today advances', roll.getState().today, '2026-12-20');
    const retry = roll.checkIn({ habitId: rh.id, operationId: 'midnight-op', localDate: DAY });
    ok('real: retry of the failed attempt succeeds after midnight', retry.ok && retry.record.localDate === DAY);
    eq('real: retry writes to the original local day', checkInsFor(roll.getState(), rh.id, DAY).length, 1);
    eq('real: retry does not count toward the new day', todayCount(roll.getState(), rh.id), 0);
    const manualPast = roll.checkIn({ habitId: rh.id, operationId: 'manual-past-2', localDate: DAY });
    ok('real: a new past-day check-in is still invalid',
      manualPast.ok === false && manualPast.error === 'invalid_checkin');
    const future = roll.checkIn({ habitId: rh.id, operationId: 'future-op', localDate: '2026-12-21' });
    ok('real: a future check-in is invalid', future.ok === false && future.error === 'invalid_checkin');
    const pastUndo = roll.undoById(retry.record.id);
    ok('real: past-day undo is rejected like the UI contract',
      pastUndo.ok === false && pastUndo.error === 'past_day_not_supported');
    ok('real: refreshDay is false while the day is unchanged', roll.refreshDay() === false);
  }

  /* ---------- meals: save-result kinds, operation id, storage failure ---------- */
  {
    const s = make();
    const h = s.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal' }).habit;
    const added = s.saveMeal({ type: 'lunch', name: 'Rice', calories: '500', operationId: 'meal-1' });
    ok('real: new meal returns meal_added', added.ok && added.kind === SAVE_KIND.meal_added);
    eq('real: meal total is 500', todayCalories(s.getState()), 500);
    const duplicate = s.saveMeal({ type: 'lunch', name: 'Rice', calories: '500', operationId: 'meal-1' });
    ok('real: repeated meal operation is a duplicate', duplicate.ok && duplicate.duplicate === true);
    eq('real: duplicate meal adds no record', s.getState().meals.length, 1);
    const edited = s.saveMeal({ type: 'lunch', name: 'Rice', calories: '450', operationId: 'meal-2' });
    ok('real: same meal type is an edit', edited.ok && edited.kind === SAVE_KIND.meal_edited);
    eq('real: edit replaces the total', todayCalories(s.getState()), 450);
    ok('real: only meal_added qualifies for a reminder', qualifyingHabits(s.getState(), SAVE_KIND.meal_added).includes(h.id));
    eq('real: meal_edited never qualifies for a reminder', qualifyingHabits(s.getState(), SAVE_KIND.meal_edited).length, 0);

    const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    const bad = createRealStore({ storageKey: 'real-fail-test', today: DAY, storage: full });
    const failedHabit = bad.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal' });
    ok('real: storage failure is surfaced', failedHabit.ok === false && failedHabit.error === 'storage_failed');
    eq('real: storage failure adds no habit', bad.getState().habits.length, 0);
    ok('real: storageOK reports the failure', bad.storageOK() === false);
  }

  /* ---------- workouts: plan, skip, first completion, edit ---------- */
  {
    const s = make();
    const planned = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '' });
    ok('real: plan-only workout returns workout_planned', planned.ok && planned.kind === SAVE_KIND.workout_planned);
    const needSkip = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '0' });
    ok('real: zero actual minutes asks for skip confirmation', needSkip.ok === false && needSkip.error === 'skip_confirm_required');
    const skipped = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '0', skipConfirmed: true });
    ok('real: confirmed skip returns workout_skipped', skipped.ok && skipped.kind === SAVE_KIND.workout_skipped);
    const first = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '20' });
    ok('real: first completion returns workout_first_completed', first.ok && first.kind === SAVE_KIND.workout_first_completed);
    const edited = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '25', id: first.record.id });
    ok('real: edit after completion returns workout_edited', edited.ok && edited.kind === SAVE_KIND.workout_edited);
  }

  /* ---------- workout write failure and past-day read-only ---------- */
  {
    const storage = blockableStorage();
    const s = createRealStore({ storageKey: 'real-workout-failure', today: DAY, storage });
    const h = s.createHabit({ name: 'Drink Water', dailyTarget: 3, reminder: 'meal' }).habit;
    s.checkIn({ habitId: h.id, operationId: 'warmup-check', localDate: DAY });
    const saved = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '20' });
    ok('real: workout saved before failure', saved.ok && saved.kind === SAVE_KIND.workout_first_completed);
    const before = JSON.stringify(s.getState());
    storage.blocked = true;
    const failedNew = s.saveWorkout({ type: 'aerobic', name: 'Walk', planned: '10', actual: '5' });
    ok('real: failed new workout returns storage_failed', failedNew.ok === false && failedNew.error === 'storage_failed');
    ok('real: failed new workout has no save kind', failedNew.kind === undefined);
    eq('real: failed new workout leaves workout count unchanged', s.getState().workouts.length, 1);
    eq('real: failed new workout leaves check-in count unchanged', todayCount(s.getState(), h.id), 1);
    eq('real: failed new workout leaves state unchanged', JSON.stringify(s.getState()), before);
    const failedEdit = s.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '25', id: saved.record.id });
    ok('real: failed workout edit returns storage_failed', failedEdit.ok === false && failedEdit.error === 'storage_failed');
    eq('real: failed workout edit keeps the old actual value', s.getState().workouts[0].actual, 20);
    storage.blocked = false;

    let day = DAY;
    const past = createRealStore({ storageKey: 'real-workout-past', today: () => day, storage: memoryStorage() });
    const old = past.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '20' });
    day = '2026-12-20';
    past.refreshDay();
    const editOld = past.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '25', id: old.record.id });
    ok('real: past-day workout edit is rejected', editOld.ok === false && editOld.error === 'past_day_not_supported');
    eq('real: past-day workout keeps its actual value', past.getState().workouts[0].actual, 20);
    eq('real: past-day workout keeps its date', past.getState().workouts[0].date, DAY);
  }

  return {
    total: out.length,
    passed: out.filter((t) => t.pass).length,
    failed: out.filter((t) => !t.pass),
    results: out,
  };
}
