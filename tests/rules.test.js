// Pure logic tests for the Sprint 2 mock store / rule helpers.
// Run: open tests/index.html via the local server, or:
//   node --input-type=module -e "import('./tests/rules.test.js').then(m=>console.log(m.runTests()))"
import {
  seedState, createMockStore, habitStats, habitsOnTarget, todayCalories,
  todayCount, goalDaysBetween, qualifyingHabits, SAVE_KIND, REMINDER,
} from '../src/store.js';
import { habitCard, progressSegments } from '../src/components.js';
import { historyScreen } from '../src/screens.js';

export function runTests() {
  const out = [];
  const eq = (name, actual, expected) => out.push({ name, pass: Object.is(actual, expected), actual, expected });
  const ok = (name, cond, actual = null) => out.push({ name, pass: !!cond, actual, expected: 'truthy' });

  /* ---------- seed & derived stats ---------- */
  {
    const s = seedState();
    eq('seed: Drink Water today', todayCount(s, 'h-water'), 2);
    eq('seed: Drink Water week goal days', habitStats(s, 'h-water').weekDays, 3);
    eq('seed: Drink Water month goal days', habitStats(s, 'h-water').monthDays, 10);
    eq('seed: Stretch today', todayCount(s, 'h-stretch'), 1);
    eq('seed: Stretch week goal days', habitStats(s, 'h-stretch').weekDays, 5);
    eq('seed: Stretch month goal days', habitStats(s, 'h-stretch').monthDays, 13);
    eq('seed: habits on target', habitsOnTarget(s).met, 1);
    eq('seed: total habits', habitsOnTarget(s).total, 2);
    eq('seed: calories today', todayCalories(s), 850);
    const s2 = seedState();
    s2.checkIns.push({ id: 'x', habitId: 'h-water', localDate: s2.today, operationId: 'x' });
    eq('seed: reaching 3/3 adds today as a goal day', habitStats(s2, 'h-water').weekDays, 4);
    const s3 = seedState();
    s3.checkIns.push({ id: 'x1', habitId: 'h-water', localDate: s3.today, operationId: 'x1' });
    s3.checkIns.push({ id: 'x2', habitId: 'h-water', localDate: s3.today, operationId: 'x2' });
    eq('seed: 4/3 still counts as one goal day', goalDaysBetween(s3, 'h-water', s3.today, s3.today), 1);
  }

  /* ---------- check-in: success, operation id dedupe, failure + retry ---------- */
  {
    const store = createMockStore({ storageKey: `test-${Math.random()}` });
    const today = store.getState().today;
    const a = store.checkIn({ habitId: 'h-water', operationId: 'op-A', localDate: today });
    ok('checkIn: success', a.ok);
    eq('checkIn: count 3', todayCount(store.getState(), 'h-water'), 3);
    eq('checkIn: goal day gains today', habitStats(store.getState(), 'h-water').weekDays, 4);

    const b = store.checkIn({ habitId: 'h-water', operationId: 'op-A', localDate: today });
    ok('checkIn: duplicate is idempotent', b.ok && b.duplicate === true);
    eq('checkIn: duplicate adds no record', todayCount(store.getState(), 'h-water'), 3);

    store.setDebug({ failNextCheckIn: true });
    const c = store.checkIn({ habitId: 'h-water', operationId: 'op-B', localDate: today });
    ok('checkIn: failed save is false', c.ok === false && c.error === 'checkin_save_failed');
    eq('checkIn: failed save changes nothing', todayCount(store.getState(), 'h-water'), 3);
    const d = store.checkIn({ habitId: 'h-water', operationId: 'op-B', localDate: today });
    ok('retry: same operationId succeeds once', d.ok === true);
    eq('retry: count 4', todayCount(store.getState(), 'h-water'), 4);
    eq('retry: 4/3', habitStats(store.getState(), 'h-water').count, 4);
    eq('retry: remaining floors at 0', habitStats(store.getState(), 'h-water').remaining, 0);

    const e = store.undoLast('h-water');
    ok('undo: removes the latest', e.ok);
    eq('undo: count back to 3', todayCount(store.getState(), 'h-water'), 3);
    eq('undo: week goal day back to 4', habitStats(store.getState(), 'h-water').weekDays, 4);
  }

  /* ---------- undo guard ---------- */
  {
    const store = createMockStore({ storageKey: `test-${Math.random()}` });
    // remove the only Stretch check-in today, then undo again → nothing to undo
    const r1 = store.undoLast('h-stretch');
    ok('undo: last Stretch check-in', r1.ok);
    const r2 = store.undoLast('h-stretch');
    ok('undo: zero → nothing to undo', r2.ok === false);
    eq('undo: stretch week days drop to 4', habitStats(store.getState(), 'h-stretch').weekDays, 4);
  }

  /* ---------- habit validation (BR01, BR02) ---------- */
  {
    const store = createMockStore({ storageKey: `test-${Math.random()}` });
    eq('habit: empty name rejected', store.addHabit({ name: '   ', target: '2', reminder: 'none' }).error, 'name_empty');
    eq('habit: duplicate ignoring case rejected', store.addHabit({ name: ' drink water ', target: '2', reminder: 'none' }).error, 'name_duplicate');
    for (const bad of ['0', '-1', '1.5', 'abc', '']) {
      eq(`habit: target ${JSON.stringify(bad)} rejected`, store.addHabit({ name: 'Test ' + bad, target: bad, reminder: 'none' }).error, 'target_invalid');
    }
    const r = store.addHabit({ name: '  Read  ', target: '2', reminder: 'meal' });
    ok('habit: valid trims and saves', r.ok && r.habit.name === 'Read' && r.habit.dailyTarget === 2);
    eq('habit: default reminder is none', store.addHabit({ name: 'Walk', target: '1' }).habit.reminder, 'none');
  }

  /* ---------- meals: add / edit + reminder eligibility (BR07, BR09) ---------- */
  {
    const store = createMockStore({ storageKey: `test-${Math.random()}` });
    const s0 = store.getState();
    ok('meal: no Dinner yet → qualifies for reminder', qualifyingHabits(s0, SAVE_KIND.meal_added).includes('h-water'));
    eq('meal: empty name rejected', store.saveMeal({ type: 'dinner', name: ' ', calories: '' }).error, 'food_name_empty');
    eq('meal: zero calories rejected', store.saveMeal({ type: 'dinner', name: 'Rice', calories: '0' }).error, 'calories_invalid');
    const add = store.saveMeal({ type: 'dinner', name: 'Salad', calories: '100' });
    ok('meal: new meal is meal_added', add.ok && add.kind === SAVE_KIND.meal_added);
    eq('meal: total becomes 950', todayCalories(store.getState()), 950);
    ok('meal: added new meal triggers eligible habit', qualifyingHabits(store.getState(), SAVE_KIND.meal_added).includes('h-water'));

    const edit = store.saveMeal({ type: 'lunch', name: 'Chicken & rice', calories: '500' });
    ok('meal: replacing same meal type is an edit', edit.ok && edit.kind === SAVE_KIND.meal_edited);
    eq('meal: edits never qualify for a reminder', qualifyingHabits(store.getState(), SAVE_KIND.meal_edited).length, 0);
    const stBlank = createMockStore({ storageKey: `test-${Math.random()}` });
    eq('meal: blank calories are allowed', stBlank.saveMeal({ type: 'dinner', name: 'Soup', calories: '' }).ok, true);
    eq('meal: blank calories add 0 to total', todayCalories(stBlank.getState()), 850);
  }

  /* ---------- workouts: plan / skip / first completion / edit (BR08) ---------- */
  {
    const store = createMockStore({ storageKey: `test-${Math.random()}` });
    const zero = store.saveWorkout({ type: 'aerobic', name: 'Evening walk', planned: '30', actual: '0' });
    ok('workout: 0 minutes asks to skip', zero.ok === false && zero.error === 'skip_confirm_required');
    const skipped = store.saveWorkout({ type: 'aerobic', name: 'Evening walk', planned: '30', actual: '0', skipConfirmed: true });
    ok('workout: skip confirmed', skipped.ok && skipped.kind === SAVE_KIND.workout_skipped);
    eq('workout: skip does not prompt', qualifyingHabits(store.getState(), SAVE_KIND.workout_skipped).length, 0);

    const planned = store.saveWorkout({ type: 'aerobic', name: 'Swim', planned: '30', actual: '' });
    ok('workout: plan only → planned', planned.ok && planned.kind === SAVE_KIND.workout_planned);
    eq('workout: plan does not prompt', qualifyingHabits(store.getState(), SAVE_KIND.workout_planned).length, 0);

    // Stretch is already 1/1 → no prompt. Undo it → 0/1 → first completion qualifies.
    store.undoLast('h-stretch');
    const first = store.saveWorkout({ type: 'aerobic', name: 'Jog', planned: '20', actual: '15' });
    ok('workout: first completed → first completed kind', first.ok && first.kind === SAVE_KIND.workout_first_completed);
    ok('workout: first completion prompts the workout habit', qualifyingHabits(store.getState(), SAVE_KIND.workout_first_completed).includes('h-stretch'));
    eq('workout: first completion does not add check-ins', todayCount(store.getState(), 'h-stretch'), 0);

    const edited = store.saveWorkout({ type: 'aerobic', name: 'Jog2', planned: '20', actual: '16', id: first.record.id });
    ok('workout: edit after completion → workout_edited', edited.ok && edited.kind === SAVE_KIND.workout_edited);
    eq('workout: edit does not prompt', qualifyingHabits(store.getState(), SAVE_KIND.workout_edited).length, 0);
  }

  /* ---------- date / stats edges ---------- */
  {
    const s = seedState();
    eq('stats: week == Mon14..Sun20 goal days (Drink Water)', goalDaysBetween(s, 'h-water', '2026-12-14', '2026-12-20'), 3);
    eq('stats: 4 check-ins still one goal day', (() => {
      const t = seedState();
      for (let i = 0; i < 4; i++) t.checkIns.push({ id: '4x' + i, habitId: 'h-water', localDate: t.today, operationId: '4x' + i });
      return goalDaysBetween(t, 'h-water', t.today, t.today);
    })(), 1);
    eq('stats: undo below target leaves goal days unchanged (2 -> 1 still below 3)', (() => {
      const st = createMockStore({ storageKey: `test-${Math.random()}` });
      const b4 = habitStats(st.getState(), 'h-water').monthDays;
      st.undoLast('h-water'); // 2 -> 1, still below target
      return habitStats(st.getState(), 'h-water').monthDays === b4;
    })(), true);
  }

  /* ---------- revised Home card bits (ported from the integrated revision) ---------- */
  {
    const s = seedState();
    const h = s.habits[0];
    const card = (canUndo, stats = { count: 2, weekDays: 3, monthDays: 10 }) =>
      habitCard({ habit: h, stats, canUndo });
    const html = card(true);
    eq('Home: Check in comes before plain-text Undo', /Check in<\/button>\s*<button[^>]*data-action="undo"[^>]*>Undo<\/button>/.test(html), true);
    eq('Home: Undo is disabled at zero', /data-action="undo"[^>]* disabled>Undo/.test(card(false)), true);
    eq('Home: habit card shows its reminder cue', html.includes('class="habit-cue" aria-label="Reminder">After a meal'), true);
    eq('Home: habit title opens the calendar', html.includes('data-action="habit-detail"'), true);
    eq('Home: goal met still shows 0 left + Goal met (BR05 / AC5)', card(true, { count: 3, weekDays: 4, monthDays: 11 }).includes('3 of 3 · <b>0 left</b> · Goal met'), true);
    eq('progress: 12/24 fills half of the 12 visible segments', (progressSegments(12, 24).match(/class="on"/g) || []).length, 6);
    eq('progress: 1/4 fills one of four segments', (progressSegments(1, 4).match(/class="on"/g) || []).length, 1);
    eq('progress: 5/3 caps at all three segments', (progressSegments(5, 3).match(/class="on"/g) || []).length, 3);

    // Reviewer feedback: browsing another month must not zero the "today" summary.
    const state = seedState();
    const otherMonth = historyScreen({ state, ui: { history: { id: 'h-water', month: '2026-11' } } });
    eq('calendar: November view shows no November goal days', (otherMonth.match(/class="hcell met"/g) || []).length, 0);
    ok('calendar: today summary still reads 2 / 3 while viewing November', otherMonth.includes('<b>2 / 3</b><span>today · in progress</span>'));
    const thisMonth = historyScreen({ state, ui: { history: { id: 'h-water', month: '2026-12' } } });
    ok('calendar: December view still shows today summary 2 / 3', thisMonth.includes('<b>2 / 3</b><span>today · in progress</span>'));
  }

  return { total: out.length, passed: out.filter((t) => t.pass).length, failed: out.filter((t) => !t.pass), results: out };
}

// When opened as tests/index.html
if (typeof document !== 'undefined' && document.getElementById('test-output')) {
  const run = runTests();
  const host = document.getElementById('test-output');
  host.textContent = `${run.passed}/${run.total} passed\n\n` +
    run.results.map((r) => `${r.pass ? 'PASS' : 'FAIL'}  ${r.name}` + (r.pass ? '' : `  (actual=${JSON.stringify(r.actual)} expected=${JSON.stringify(r.expected)})`)).join('\n');
  document.title = `${run.passed}/${run.total} tests passed`;
}
