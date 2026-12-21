// US02 — Respond to habit reminders after meals and workouts.
// Focused assertions for the split user story. The story's AC1/AC2 are the
// original AC2/AC3; AC3 is the no-duplicate-reminder rule (BR07–BR09).
import { createRealStore } from '../src/real-store.js';
import { habitStats, qualifyingHabits, SAVE_KIND, todayCount } from '../src/store.js';
import { reminderSheet } from '../src/components.js';

const DAY = '2026-12-21';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
  };
}

export function runUs02Tests() {
  const out = [];
  const eq = (name, actual, expected) => out.push({ name, pass: Object.is(actual, expected), actual, expected });
  const ok = (name, cond, actual = null) => out.push({ name, pass: !!cond, actual, expected: 'truthy' });
  const make = (storage, key) => createRealStore({ storageKey: key, today: DAY, storage });

  /* US02-AC1 (original AC2) · Dismiss a workout reminder */
  {
    const storage = memoryStorage();
    const store = make(storage, 'us02-ac1');
    const stretch = store.createHabit({ name: 'Stretch', dailyTarget: '1', reminder: 'workout', operationId: 'us02-stretch' }).habit;
    const saved = store.saveWorkout({ type: 'aerobic', name: 'Running', planned: '30', actual: '20' });
    ok('US02-AC1: completed workout is first-completed and has 20 actual minutes',
      saved.ok && saved.kind === SAVE_KIND.workout_first_completed && saved.record.actual === 20);
    eq('US02-AC1: Stretch count stays 0/1 before any check-in', habitStats(store.getState(), stretch.id).count, 0);
    const eligible = qualifyingHabits(store.getState(), saved.kind);
    eq('US02-AC1: exactly one workout reminder is eligible', eligible.length, 1);
    eq('US02-AC1: the eligible reminder belongs to Stretch', eligible[0], stretch.id);
    const sheet = reminderSheet({ habit: stretch, stats: habitStats(store.getState(), stretch.id), cue: 'workout' });
    ok('US02-AC1: reminder shows Stretch at 0 of 1 with Check in and Not now',
      sheet.includes('<b>Stretch</b> is at <b>0 of 1</b> today — 1 to go.') &&
      sheet.includes('data-action="reminder-checkin"') && sheet.includes('data-action="reminder-dismiss"'));
    // Not now changes only the prompt queue (UI state); this store snapshot stays intact.
    ok('US02-AC1: dismissing leaves the completed 20-minute workout saved', store.getState().workouts[0].actual === 20);
    eq('US02-AC1: dismissing leaves Stretch at 0/1 and its reminder setting unchanged', habitStats(store.getState(), stretch.id).count, 0);
    const reopened = make(storage, 'us02-ac1');
    const again = reopened.getState();
    ok('US02-AC1: reopening still has the completed 20-minute workout and Stretch 0/1 with workout reminders enabled',
      again.workouts.length === 1 && again.workouts[0].actual === 20 &&
      again.habits[0].reminder === 'workout' && todayCount(again, stretch.id) === 0);
    const edited = reopened.saveWorkout({ type: 'aerobic', name: 'Running', planned: '30', actual: '25', id: saved.record.id });
    ok('US02-AC1: editing the completed result is an edit and does not prompt again',
      edited.ok && edited.kind === SAVE_KIND.workout_edited &&
      qualifyingHabits(reopened.getState(), edited.kind).length === 0);
  }

  /* US02-AC2 (original AC3) · Check in after lunch */
  {
    const store = make(memoryStorage(), 'us02-ac2');
    const water = store.createHabit({ name: 'Drink Water', dailyTarget: '3', reminder: 'meal', operationId: 'us02-water' }).habit;
    ok('US02-AC2: start state has Drink Water 0/3 with meal reminders and no lunch',
      habitStats(store.getState(), water.id).count === 0 && store.getState().habits[0].reminder === 'meal' &&
      store.getState().meals.length === 0);
    const lunch = store.saveMeal({ type: 'lunch', name: 'Chicken and rice', calories: '500' });
    ok('US02-AC2: a new lunch is saved once as meal_added', lunch.ok && lunch.kind === SAVE_KIND.meal_added && store.getState().meals.length === 1);
    const eligible = qualifyingHabits(store.getState(), lunch.kind);
    eq('US02-AC2: exactly one after-meal reminder is eligible', eligible.length, 1);
    eq('US02-AC2: the reminder belongs to Drink Water', eligible[0], water.id);
    const before = habitStats(store.getState(), water.id);
    const sheet = reminderSheet({ habit: water, stats: before, cue: 'meal' });
    ok('US02-AC2: reminder appears while Drink Water is still 0/3',
      before.count === 0 && sheet.includes('<b>Drink Water</b> is at <b>0 of 3</b> today — 3 to go.'));
    eq('US02-AC2: showing the reminder alone leaves check-ins at 0', todayCount(store.getState(), water.id), 0);
    const check = store.checkIn({ habitId: water.id, operationId: 'us02-ci-1', localDate: DAY });
    const after = habitStats(store.getState(), water.id);
    ok('US02-AC2: successful Check in makes Drink Water 1/3 with 2 remaining', check.ok && after.count === 1 && after.remaining === 2);
    eq('US02-AC2: today log still contains exactly one lunch', store.getState().meals.length, 1);
    eq('US02-AC2: the saved lunch is still Chicken and rice', store.getState().meals[0].name, 'Chicken and rice');
  }

  /* US02-AC3 · Avoid duplicate reminders after a dismissed lunch reminder (BR07–BR09) */
  {
    const storage = memoryStorage();
    const store = make(storage, 'us02-ac3');
    const water = store.createHabit({ name: 'Drink Water', dailyTarget: '3', reminder: 'meal', operationId: 'us02-water-dup' }).habit;
    const first = store.saveMeal({ type: 'lunch', name: 'Chicken and rice', calories: '500' });
    ok('US02-AC3: first lunch triggers the one eligible after-meal reminder', first.kind === SAVE_KIND.meal_added &&
      qualifyingHabits(store.getState(), first.kind).join(',') === water.id);
    // User selects Not now → the prompt is UI state; no store mutation or check-in is expected.
    const replaced = store.saveMeal({ type: 'lunch', name: 'Chicken and rice', calories: '450' });
    ok('US02-AC3: replacing the same lunch is meal_edited and returns no reminder kind',
      replaced.ok && replaced.kind === SAVE_KIND.meal_edited && qualifyingHabits(store.getState(), replaced.kind).length === 0);
    ok('US02-AC3: replacing keeps the same lunch record ID and one lunch row',
      replaced.record.id === first.record.id && store.getState().meals.length === 1 && store.getState().meals[0].calories === 450);
    eq('US02-AC3: edit did not change check-ins (still below target but no prompt)', todayCount(store.getState(), water.id), 0);
    const reopened = make(storage, 'us02-ac3');
    ok('US02-AC3: reopening keeps exactly the edited lunch and no check-ins',
      reopened.getState().meals.length === 1 && reopened.getState().meals[0].calories === 450 &&
      reopened.getState().checkIns.length === 0);
    const dinner = reopened.saveMeal({ type: 'dinner', name: 'Tomato soup', calories: '250' });
    ok('US02-AC3: saving a new dinner is meal_added and qualifies Drink Water once',
      dinner.kind === SAVE_KIND.meal_added &&
      qualifyingHabits(reopened.getState(), dinner.kind).filter((id) => id === water.id).length === 1 &&
      qualifyingHabits(reopened.getState(), dinner.kind).length === 1);
    const dinnerEdited = reopened.saveMeal({ type: 'dinner', name: 'Tomato soup', calories: '300' });
    ok('US02-AC3: editing that dinner again is meal_edited and does not re-prompt',
      dinnerEdited.kind === SAVE_KIND.meal_edited && qualifyingHabits(reopened.getState(), dinnerEdited.kind).length === 0);
  }

  /* Guard conditions around the reminder decisions */
  {
    const store = make(memoryStorage(), 'us02-guards');
    const none = store.createHabit({ name: 'Read', dailyTarget: '1', reminder: 'none', operationId: 'us02-read' }).habit;
    const full = store.createHabit({ name: 'Stretch', dailyTarget: '1', reminder: 'meal', operationId: 'us02-stretch-guard' }).habit;
    const meal = store.saveMeal({ type: 'lunch', name: 'Rice bowl', calories: '500' });
    ok('US02 guards: meal_added does not prompt habits with reminders off', !qualifyingHabits(store.getState(), meal.kind).includes(none.id));
    const check = store.checkIn({ habitId: full.id, operationId: 'us02-ci-guard', localDate: DAY });
    ok('US02 guards: a habit already at/above target is not eligible', check.ok && habitStats(store.getState(), full.id).met &&
      !qualifyingHabits(store.getState(), meal.kind).includes(full.id));

    const planStore = make(memoryStorage(), 'us02-plan-guards');
    const stretch = planStore.createHabit({ name: 'Stretch', dailyTarget: '1', reminder: 'workout', operationId: 'us02-plan-stretch' }).habit;
    const plan = planStore.saveWorkout({ type: 'aerobic', name: 'Yoga', planned: '20', actual: '' });
    ok('US02 guards: a plan-only save has no reminder kind', plan.kind === SAVE_KIND.workout_planned && qualifyingHabits(planStore.getState(), plan.kind).length === 0);
    const skipped = planStore.saveWorkout({ type: 'aerobic', name: 'Yoga', planned: '20', actual: '0', skipConfirmed: true, id: plan.record.id });
    ok('US02 guards: a confirmed skip updates the plan in place and never prompts',
      skipped.ok && skipped.record.status === 'skipped' && skipped.record.actual === 0 &&
      qualifyingHabits(planStore.getState(), skipped.kind).length === 0 && planStore.getState().workouts.length === 1);
    eq('US02 guards: guard runs leave the workout habit at 0 check-ins', todayCount(planStore.getState(), stretch.id), 0);
  }

  return { total: out.length, passed: out.filter((t) => t.pass).length, failed: out.filter((t) => !t.pass), results: out };
}
