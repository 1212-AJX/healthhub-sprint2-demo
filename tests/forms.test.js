// AC1 / AC3. Run from tests/index.html or with node tests/run.mjs.
// A separate in-memory copy models reload and failed writes without touching user data.
import { createMockStore, todayCalories, todayCount, qualifyingHabits, SAVE_KIND } from '../src/store.js';
import { checkHabit, checkMeal, mealPreview, sumCalories } from '../src/form-rules.js';
import { acceptanceSeed, prepareEntry, writeEntry } from '../src/form-save.js';
import { dietScreen, newHabitScreen, entryActions } from '../src/screens.js';

export async function runFormTests() {
  const results = [];
  const eq = (name, actual, expected) => {
    results.push({ name, actual, expected, pass: Object.is(actual, expected) });
  };
  const water = { name: '  Drink Water  ', target: '3', reminder: 'meal' };
  const lunch = { foodName: 'Chicken and rice', mealType: 'lunch', calories: '500' };
  const storage = {
    data: null, fail: false,
    getItem() { return this.data; },
    setItem(key, value) {
      if (this.fail) throw new Error('Simulated write failure');
      this.data = value;
    },
  };
  const open = () => createMockStore({ storage, seed: acceptanceSeed });
  let store = open();
  const state = () => store.getState();
  const total = () => todayCalories(state());
  const rows = () => state().meals.filter(m => m.type === 'lunch');
  const newHabit = draft => prepareEntry('habit', draft, state());
  const newMeal = draft => prepareEntry('meal', draft, state());

  eq('AC1 starts with no habits', state().habits.length, 0);
  for (const name of ['', '  ']) {
    eq(`Reject name ${JSON.stringify(name)}`, newHabit({ ...water, name }).error, 'name_empty');
  }
  for (const target of ['', ' ', '0', '-1', '1.5', 'abc', '1e3', '9007199254740992']) {
    eq(`Reject daily target ${JSON.stringify(target)}`, newHabit({ ...water, target }).error, 'target_invalid');
  }
  eq('Invalid entries cause no writes', storage.data, null);
  eq('Default reminder is off', checkHabit({ name: 'Stretch', target: 1 }, []).value.reminder, 'none');
  eq('Reject unknown reminder', newHabit({ ...water, reminder: 'unknown' }).error, 'reminder_invalid');
  eq('After a workout is allowed', newHabit({ ...water, reminder: 'workout' }).ok, true);
  eq('Typed daily target is not silently capped at 99', newHabit({ ...water, target: '120' }).request.input.dailyTarget, 120);
  const form = newHabitScreen({ ui: { forms: { habit: { ...water, name: '"<b>Read</b>' } } } });
  eq('Habit name is escaped in the input', form.includes('&quot;&lt;b&gt;Read&lt;/b&gt;'), true);
  const habitOp = newHabit(water).request;
  storage.fail = true;
  eq('A failed habit write is reported', (await writeEntry(store, habitOp)).error, 'storage_failed');
  eq('A failed habit write adds no cards', state().habits.length, 0);
  storage.fail = false;
  const created = await writeEntry(store, habitOp);
  eq('Retry trims the name', created.habit.name, 'Drink Water');
  await writeEntry(store, habitOp);
  store = open();
  const habit = state().habits[0];
  eq('Reopen after replay shows one habit', state().habits.length, 1);
  eq('Saved name survives reload', habit.name, 'Drink Water');
  eq('Saved target survives reload', habit.dailyTarget, 3);
  eq('Saved reminder survives reload', habit.reminder, 'meal');
  eq('Starts at zero', todayCount(state(), habit.id), 0);
  eq('Reject duplicate after trimming and case folding', newHabit({ ...water, name: ' drink WATER ' }).error, 'name_duplicate');

  const captured = [];
  const api = {
    async createHabit(input) {
      captured.push(input);
      if (captured.length === 1) throw new Error('Offline');
      return { ok: true, habit };
    },
  };
  eq('Catch a rejected adapter promise', (await writeEntry(api, habitOp)).ok, false);
  eq('Retry works with the proposed async interface', (await writeEntry(api, habitOp)).ok, true);
  eq('The retry sends the original operation ID', captured[1].operationId, captured[0].operationId);
  eq('The proposed createHabit interface receives dailyTarget', captured[1].dailyTarget, 3);
  eq('Editing starts a new request', newMeal(lunch).request.input.operationId !== newMeal(lunch).request.input.operationId, true);

  eq('AC3 starts with breakfast only', total(), 350);
  eq('Reject an unknown meal type', newMeal({ ...lunch, mealType: 'other' }).error, 'meal_type_invalid');
  eq('Reject a blank food name', newMeal({ ...lunch, foodName: '   ' }).error, 'food_name_empty');
  for (const calories of ['0', '-1', 'abc', '0.0', 'Infinity', '1e5', '3,2']) {
    eq(`Reject calories ${JSON.stringify(calories)}`, newMeal({ ...lunch, calories }).error, 'calories_invalid');
  }
  eq('Trim food names', checkMeal({ type: 'dinner', name: '  Soup  ' }).value.name, 'Soup');
  eq('Saving disables the submit button', entryActions('meal', { phase: 'saving' }).includes(' disabled'), true);
  const mealOp = newMeal(lunch).request;
  storage.fail = true;
  const before = storage.data;
  eq('Reject first failed lunch save', (await writeEntry(store, mealOp)).ok, false);
  eq('Retry can also fail', (await writeEntry(store, mealOp)).ok, false);
  eq('Failed saves do not alter storage', storage.data, before);
  eq('Failed lunch leaves 350 kcal', total(), 350);
  eq('Failed lunch leaves no lunch row', rows().length, 0);
  eq('The input survives the failed attempt', mealOp.input.name, lunch.foodName);
  storage.fail = false;
  const result = await writeEntry(store, mealOp);
  eq('Handoff contains the stored meal ID', result.meal.id, rows()[0].id);
  eq('A new lunch is marked created', result.meal.change, 'created');
  eq('Handoff total is 850 kcal', result.meal.totalKcal, 850);
  eq('Replaying the same save returns a duplicate receipt', (await writeEntry(store, mealOp)).duplicate, true);
  store = open();
  eq('Lunch is stored exactly once', rows().length, 1);
  eq('Reopen shows 850 kcal', total(), 850);
  eq('An eligible habit is available for the prompt', qualifyingHabits(state(), SAVE_KIND.meal_added)[0], habit.id);
  eq('A saved meal never checks a habit in', todayCount(state(), habit.id), 0);

  const edit = newMeal({ ...lunch, calories: '450.5' }).request;
  eq('Same-day lunch needs confirmation', edit.phase, 'confirm');
  eq('Preview excludes the old lunch', mealPreview(state(), 'lunch', '450.5').projected, 800.5);
  eq('Reviewing the change does not write', total(), 850);
  storage.fail = true;
  eq('A failed edit is reported', (await writeEntry(store, edit)).ok, false);
  eq('Failed edit preserves the old calories', rows()[0].calories, 500);
  storage.fail = false;
  const edited = await writeEntry(store, edit);
  eq('Replacement retains its record ID', edited.meal.id, result.meal.id);
  eq('Replacement is marked updated', edited.meal.change, 'updated');
  eq('Decimal calories count once', total(), 800.5);
  eq('An edit is ineligible for reminders', qualifyingHabits(state(), SAVE_KIND.meal_edited).length, 0);
  await writeEntry(store, newMeal({ ...lunch, calories: '  ' }).request);
  eq('Blank calories stay null', rows()[0].calories, null);
  eq('Blank calories remove the old value from the total', total(), 350);

  const sample = { ...state(), meals: [
    { type: 'breakfast', name: 'Oats', date: state().today, calories: 1600 },
    { type: 'dinner', name: 'Yesterday', date: '2026-12-18', calories: 500 },
  ] };
  const screen = calories => dietScreen({ state: sample, ui: { forms: { meal: { ...lunch, calories } } } });
  eq('Exactly 2000 has no warning', screen('400').includes('warnbar'), false);
  eq('Projected 2100 shows excess before saving', screen('500').includes('100 kcal over'), true);
  eq('Invalid calories have no projection', mealPreview(sample, 'lunch', '-1').projected, null);
  eq('Decimal sum avoids a spurious warning', sumCalories([{ calories: 0.1 }, { calories: 0.2 }, { calories: 1999.7 }]), 2000);
  await writeEntry(store, newMeal({ ...lunch, calories: '1750' }).request);
  store = open();
  const savedScreen = dietScreen({ state: state(), ui: { forms: { meal: { ...lunch, calories: '' } } } });
  eq('After reload the saved excess remains visible', savedScreen.includes('100 kcal over'), true);
  eq('An edit projected at the target does not add the old lunch', mealPreview(state(), 'lunch', '1650').projected, 2000);

  const failed = results.filter(r => !r.pass);
  return { total: results.length, passed: results.length - failed.length, failed, results };
}
