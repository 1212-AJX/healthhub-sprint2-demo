// Jimmy's final integration checks: the two carried-over UI fixes, the
// real-store wiring at the data level, and per-habit pending Retry state.
import {
  seedState, habitStats, todayCount, SAVE_KIND,
} from '../src/store.js';
import { createRealStore } from '../src/real-store.js';
import { habitCard, reminderSheet, errorBanner, toastView } from '../src/components.js';
import { historyFor, historyScreen } from '../src/habit-history.js';
import { todayScreen, trainingScreen } from '../src/screens.js';
import {
  withPending, withoutPending, pendingFor, pendingMessage, pendingBanners,
} from '../src/pending-checkins.js';
import {
  withPendingUndo, withoutPendingUndo, pendingUndoFor, pendingUndoMessage, pendingUndoBanners,
} from '../src/pending-undos.js';

export function runIntegrationTests() {
  const out = [];
  const eq = (name, actual, expected) => out.push({ name, pass: Object.is(actual, expected), actual, expected });
  const ok = (name, cond, actual = null) => out.push({ name, pass: !!cond, actual, expected: 'truthy' });

  /* ---------- BR05 / AC5: remaining is always shown, including 0 left ---------- */
  {
    const data = seedState();
    const water = data.habits.find((h) => h.id === 'h-water');
    const card = (count, canUndo = true) => habitCard({
      habit: water, stats: { count, weekDays: 0, monthDays: 0 }, canUndo,
    });
    ok('Home 2/3 shows 1 left', card(2).includes('2 of 3 · <b>1 left</b>'));
    ok('Home 3/3 keeps 0 left and Goal met', card(3).includes('3 of 3 · <b>0 left</b> · Goal met'));
    ok('Home 4/3 keeps 0 left and Goal met', card(4).includes('4 of 3 · <b>0 left</b> · Goal met'));
  }

  /* ---------- B-01: in-flight check-in shows Saving… and blocks repeat taps ---------- */
  {
    const data = seedState();
    const water = data.habits.find((h) => h.id === 'h-water');
    const stats = { count: 1, weekDays: 0, monthDays: 0 };
    const savingCard = habitCard({ habit: water, stats, canUndo: true, busyHabitId: 'h-water' });
    ok('Saving card shows Saving… on its Check in button', savingCard.includes('data-action="checkin" data-habit="h-water" disabled>Saving…</button>'));
    ok('Saving card marks itself aria-busy', savingCard.includes('aria-busy="true"'));
    ok('Saving card disables Undo too', /data-action="undo"[^>]*disabled/.test(savingCard));
    const otherSaving = habitCard({ habit: water, stats, canUndo: true, busyHabitId: 'h-stretch' });
    ok('Another habit saving disables this Check in without changing its label', otherSaving.includes('data-action="checkin" data-habit="h-water" disabled>Check in</button>') && otherSaving.includes('data-action="undo" data-habit="h-water" aria-label="Undo the latest check-in today" disabled>Undo</button>'));
    const readyCard = habitCard({ habit: water, stats, canUndo: true });
    ok('Ready card keeps an enabled Check in button', readyCard.includes('data-action="checkin" data-habit="h-water">Check in</button>') && !readyCard.includes('disabled>Check in'));

    const savingSheet = reminderSheet({ habit: water, stats, cue: 'meal', saving: true });
    ok('Reminder saving state disables both actions and says Saving…',
      savingSheet.includes('aria-busy="true"') &&
      /data-action="reminder-checkin"[^>]*disabled>Saving…<\/button>/.test(savingSheet) &&
      /data-action="reminder-dismiss"[^>]*disabled>Not now<\/button>/.test(savingSheet) &&
      savingSheet.includes('Saving your check-in… Please wait.'));
    const readySheet = reminderSheet({ habit: water, stats, cue: 'meal' });
    ok('Reminder without a save in flight is actionable', readySheet.includes('data-action="reminder-checkin" data-habit="h-water">Check in</button>') && readySheet.includes('data-action="reminder-dismiss">Not now</button>'));

    const op = { habitId: 'h-water', operationId: 'op-busy', localDate: data.today };
    const retryWhileBusy = pendingBanners(data, { pendingChecks: { 'h-water': op }, checkinBusy: { habitId: 'h-water', operationId: 'op-busy', localDate: data.today } });
    ok('Retry shows Retrying… and is disabled during the in-flight retry', retryWhileBusy.includes('Retrying…') && /data-action="retry-checkin"[^>]*disabled/.test(retryWhileBusy));
    const otherBusy = pendingBanners(data, { pendingChecks: { 'h-water': op }, checkinBusy: { habitId: 'h-stretch', operationId: 'op-other', localDate: data.today } });
    ok('Other pending Retry is disabled while any check-in is saving', /data-action="retry-checkin"[^>]*disabled>Retry</.test(otherBusy));
    const readyBanner = pendingBanners(data, { pendingChecks: { 'h-water': op } });
    ok('Pending Retry is enabled again once saving ends', readyBanner.includes('data-action="retry-checkin" data-habit="h-water">Retry</button>'));
  }

  /* ---------- Calendar: browsing other months must not redefine Today ---------- */
  {
    const data = seedState();
    const nov = historyFor(data, 'h-water', '2026-11-19');
    eq('Previous-month view is in November', nov.date.slice(0, 7), '2026-11');
    eq('Previous-month view uses November goal days', nov.month, 0);
    const novHtml = historyScreen({ state: data, ui: { history: { id: 'h-water', date: '2026-11-19' } } });
    ok('Other-month view keeps an enabled jump to the real today', novHtml.includes('aria-label="Jump to today"') && !/aria-label="Jump to today"[^>]*disabled/.test(novHtml));
    ok('Other-month view targets 19 Dec (today), not the browsed month', novHtml.includes('data-date="2026-12-19"'));
    ok('Today label is not shown while looking at November', novHtml.includes('19 Nov') && !novHtml.includes('Today · 19 Nov'));
    const backToday = historyFor(data, 'h-water', data.today);
    eq('Today still reads two water check-ins after browsing', backToday.records.length, 2);
    eq('Today count remains 2 after browsing November', habitStats(data, 'h-water').count, 2);
    eq('Today week/month goal days remain 3 / 10', `${habitStats(data, 'h-water').weekDays}/${habitStats(data, 'h-water').monthDays}`, '3/10');
  }

  /* ---------- Per-habit pending Retry state ---------- */
  {
    const a = { habitId: 'h-water', operationId: 'op-A', localDate: '2026-12-20' };
    const b = { habitId: 'h-stretch', operationId: 'op-B', localDate: '2026-12-20' };
    let pending = withPending({}, a.habitId, a);
    ok('Pending A remains after recording it', pendingFor({ pendingChecks: pending }, 'h-water') === a);
    ok('A success for B does not clear pending A', pendingFor({ pendingChecks: withoutPending(pending, b.habitId) }, 'h-water') === a);
    eq('Removing B leaves exactly A', Object.keys(withoutPending(withPending(pending, b.habitId, b), b.habitId)).join(','), 'h-water');
    eq('Pending is empty after only pending habit is removed', Object.keys(withoutPending(pending, 'h-water')).length, 0);
    ok('Original operation object is preserved for Retry', pendingFor({ pendingChecks: pending }, 'h-water').operationId === 'op-A');

    const state = seedState();
    const sameDay = { ...a, localDate: state.today };
    const one = pendingBanners(state, { pendingChecks: { [a.habitId]: sameDay } });
    ok('One failure shows one named Retry banner', one.includes('Couldn’t save Drink Water. Your count is unchanged.') && (one.match(/data-action="retry-checkin"/g) || []).length === 1);
    ok('Retry button carries its habit id', one.includes('data-action="retry-checkin" data-habit="h-water"'));
    const two = pendingBanners(state, { pendingChecks: withPending({ [a.habitId]: sameDay }, 'h-stretch', { ...b, localDate: state.today }) });
    eq('Two failed habits show two independent Retry buttons', (two.match(/data-action="retry-checkin"/g) || []).length, 2);
    ok('Both banners name their own habit', two.includes('Drink Water') && two.includes('Stretch'));
    ok('After midnight the pending message points to the original day', pendingMessage('Drink Water', { ...a, localDate: '2026-12-19' }, '2026-12-20').includes('Retry saves Drink Water for its original day'));
    const legacy = errorBanner({ text: 'Test', retry: true });
    ok('A Retry banner without a habit id still renders', legacy.includes('data-action="retry-checkin"'));
  }

  /* ---------- BR15: a failed undo keeps and retries its ORIGINAL record id ---------- */
  {
    const data = seedState('2026-12-21');
    const water = data.habits.find((h) => h.id === 'h-water');
    const pending = withPendingUndo({}, water.id, 'ci-original-A');
    eq('Failed undo remembers the original record id', pendingUndoFor({ pendingUndos: pending }, water.id).checkinId, 'ci-original-A');
    eq('Failed undo is keyed to its habit', pendingUndoFor({ pendingUndos: pending }, 'h-stretch'), null);
    ok('Another habit keeps its own failed-undo target', pendingUndoFor({ pendingUndos: withPendingUndo(pending, 'h-stretch', 'ci-S') }, 'h-stretch').checkinId === 'ci-S');
    eq('Clearing one failed undo leaves the other habit', Object.keys(withoutPendingUndo(withPendingUndo(pending, 'h-stretch', 'ci-S'), water.id)).join(','), 'h-stretch');
    eq('Repeated retry success can clear the pending undo', Object.keys(withoutPendingUndo(pending, water.id)).length, 0);
    ok('Failed-undo copy names the habit and says the record is still saved',
      pendingUndoMessage('Drink Water').includes('Couldn’t undo. Drink Water’s check-in is still saved.'));
    const bannerUi = { pendingUndos: pending };
    const banner = pendingUndoBanners(data, bannerUi);
    ok('A failed undo shows a persistent Retry undo banner for its original record',
      banner.includes('Couldn’t undo. Drink Water’s check-in is still saved.') &&
      /data-action="retry-undo"[^>]*data-checkin="ci-original-A"[^>]*data-habit="h-water"/.test(banner) &&
      banner.includes('>Retry undo</button>'));
    const busyBanner = pendingUndoBanners(data, { pendingUndos: pending, checkinBusy: { habitId: water.id } });
    ok('Retry undo is disabled while a check-in save is in flight', /data-action="retry-undo"[^>]* disabled>Retry undo<\/button>/.test(busyBanner));
    eq('No failed undo means no undo-error banner', pendingUndoBanners(data, { pendingUndos: {} }), '');
    ok('Today screen includes the persistent undo error + Retry',
      todayScreen({ state: data, ui: { pendingUndos: pending, pendingChecks: {}, checkinBusy: null } }).includes('data-action="retry-undo"'));
    ok('Toast Undo carries both the check-in id and its habit id',
      toastView({ message: 'Saved', undoCheckInId: 'ci-original-A', undoHabitId: 'h-water' })
        .includes('data-action="toast-undo" data-checkin="ci-original-A" data-habit="h-water"'));
  }

  {
    const day = '2026-12-21';
    const mem = new Map();
    let blocked = false;
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { if (blocked) throw new Error('storage blocked'); mem.set(k, String(v)); },
    };
    const store = createRealStore({ storageKey: 'undo-br15-integration', today: day, storage });
    const habit = store.createHabit({ name: 'Drink Water', target: '3', reminder: 'none', operationId: 'h-undo' }).habit;
    const a = store.checkIn({ habitId: habit.id, operationId: 'ci-A', localDate: day }).record;
    eq('Undo fixture starts with one check-in A', store.getState().checkIns.length, 1);

    blocked = true;
    const failed = store.undoById(a.id);
    ok('Failed undo is reported and does not remove A', failed.ok === false && failed.error === 'storage_failed' &&
      store.getState().checkIns.length === 1 && store.getState().checkIns[0].id === a.id);
    let pending = withPendingUndo({}, habit.id, a.id);
    blocked = false;

    const b = store.checkIn({ habitId: habit.id, operationId: 'ci-B', localDate: day }).record;
    ok('After a failed undo a new check-in B can still be added', b.id !== a.id && store.getState().checkIns.length === 2);
    eq('Adding B does not overwrite the failed undo target A', pendingUndoFor({ pendingUndos: pending }, habit.id).checkinId, a.id);
    const retryA = store.undoById(pendingUndoFor({ pendingUndos: pending }, habit.id).checkinId);
    pending = withoutPendingUndo(pending, habit.id);
    ok('Retry undo removes the ORIGINAL record A by id', retryA.ok && retryA.record.id === a.id);
    eq('B is still saved after retrying A', store.getState().checkIns.map((c) => c.id).join(','), b.id);
    eq('After retry A the saved count is one', store.getState().checkIns.length, 1);
    eq('Failed undo Retry is cleared after success', pendingUndoFor({ pendingUndos: pending }, habit.id), null);
    const repeated = store.undoById(a.id);
    ok('Repeated undo of the already removed A is harmless', repeated.ok === false && repeated.error === 'record_missing' && store.getState().checkIns.length === 1);
  }

  /* ---------- Real localStorage adapter + per-habit sequence ---------- */
  {
    const day = '2026-12-20';
    const mem = new Map();
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
    };
    const store = createRealStore({ storageKey: 'integration-suite', today: day, storage });
    ok('Real store starts empty on a fresh browser', store.getState().habits.length === 0 && store.getState().checkIns.length === 0);
    const a = store.createHabit({ name: 'Drink Water', target: '3', reminder: 'meal', operationId: 'h-A' });
    const b = store.createHabit({ name: 'Read', target: '1', reminder: 'meal', operationId: 'h-B' });
    ok('Real store creates both after-meal habits', a.ok && b.ok && store.getState().habits.length === 2);

    const meal = store.saveMeal({ type: 'lunch', name: 'Chicken and rice', calories: '500', operationId: 'meal-1' });
    ok('Real store saves a new meal once', meal.ok && meal.kind === SAVE_KIND.meal_added && store.getState().meals.length === 1);
    ok('Fresh water remains under target (0 of 3)', todayCount(store.getState(), a.habit.id) === 0);

    store.setDebug({ failNextCheckIn: true });
    const opA = { habitId: a.habit.id, operationId: 'op-A', localDate: day };
    const opB = { habitId: b.habit.id, operationId: 'op-B', localDate: day };
    const failA = store.checkIn(opA);
    ok('First habit failed save is reported', failA.ok === false && failA.error === 'checkin_save_failed');
    eq('Failed first habit stays at 0', todayCount(store.getState(), a.habit.id), 0);

    let pending = withPending({}, a.habit.id, opA);
    ok('Success for the second habit writes independently', store.checkIn(opB).ok === true);
    pending = withoutPending(pending, b.habit.id);
    ok('Second habit success leaves first habit pending for Retry', pendingFor({ pendingChecks: pending }, a.habit.id) === opA);
    eq('Second habit count is 1', todayCount(store.getState(), b.habit.id), 1);

    const retryA = store.checkIn(pendingFor({ pendingChecks: pending }, a.habit.id));
    ok('Retry with the original operation succeeds', retryA.ok === true);
    pending = withoutPending(pending, a.habit.id);
    eq('First habit count is 1 after Retry', todayCount(store.getState(), a.habit.id), 1);
    eq('All pending Retry entries are now cleared', Object.keys(pending).length, 0);
    eq('Today has exactly two check-ins (one per habit)', store.getState().checkIns.filter((c) => c.localDate === day).length, 2);
    eq('Retry adds no extra check-in for the first habit', store.getState().checkIns.filter((c) => c.habitId === a.habit.id).length, 1);
    eq('Retry did not save the meal again', store.getState().meals.length, 1);
    eq('Lunch calories stay 500', store.getState().meals[0].calories, 500);
  }

  /* ---------- Existing planned workout: complete it in place (same record id) ---------- */
  {
    const day = '2026-12-20';
    const mem = new Map();
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
    };
    const store = createRealStore({ storageKey: 'plan-integration', today: day, storage });
    const stretch = store.createHabit({ name: 'Stretch', target: '1', reminder: 'workout', operationId: 'h-S' });
    ok('Plan fixture: workout habit saved', stretch.ok);
    const planned = store.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '' });
    ok('Plan-only Run saves as planned', planned.ok && planned.kind === SAVE_KIND.workout_planned);
    eq('A plan alone has no completed minutes', store.getState().workouts[0].actual, null);

    const demoState = seedState(day);
    demoState.workouts = [];
    demoState.workouts.push({ ...planned.record });
    const forms = { workout: { activityType: 'aerobic', name: '', planned: '', actual: '' } };
    const todayView = trainingScreen({ state: demoState, ui: { forms, pendingChecks: {}, logDate: null } });
    ok('Today\'s planned card offers a Log actual entry', todayView.includes('data-action="complete-workout"') && todayView.includes(`data-id="${planned.record.id}"`));
    ok('Planned cards do not offer the completed-edit entry', !todayView.includes('data-action="edit-workout"'));
    const pastView = trainingScreen({ state: demoState, ui: { forms, pendingChecks: {}, logDate: '2026-12-19' } });
    ok('Past days do not offer the completion entry', !pastView.includes('data-action="complete-workout"'));
    ok('Completed cards do not offer a second completion entry', todayView.match(/data-action="complete-workout"/g).length === 1);

    const completed = store.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '20', id: planned.record.id });
    ok('Completing the plan returns first-completed', completed.ok && completed.kind === SAVE_KIND.workout_first_completed);
    eq('Completion keeps the original record ID', completed.record.id, planned.record.id);
    eq('Completion leaves exactly one Run record', store.getState().workouts.filter((w) => w.name === 'Run').length, 1);
    eq('Completion stores actual 20 against plan 30', `${completed.record.planned}/${completed.record.actual}/${completed.record.status}`, '30/20/completed');
    eq('Difference is −10 minutes', completed.record.actual - completed.record.planned, -10);
    demoState.workouts[demoState.workouts.length - 1] = { ...completed.record };
    const completedView = trainingScreen({ state: demoState, ui: { forms, pendingChecks: {}, logDate: null } });
    ok('Completed card offers Edit actual with its original record id',
      completedView.includes('data-action="edit-workout"') && completedView.includes(`data-id="${planned.record.id}"`) &&
      completedView.match(/data-action="edit-workout"/g).length === 1 && !completedView.includes('data-action="complete-workout"'));
    const pastCompletedView = trainingScreen({ state: demoState, ui: { forms, pendingChecks: {}, logDate: '2026-12-19' } });
    ok('Past completed cards stay read-only', !pastCompletedView.includes('data-action="edit-workout"'));

    const edited = store.saveWorkout({ type: 'aerobic', name: 'Run', planned: '30', actual: '25', id: planned.record.id });
    ok('Editing the completed record is an edit, not a new completion', edited.ok && edited.kind === SAVE_KIND.workout_edited);
    eq('Editing still leaves one Run record', store.getState().workouts.filter((w) => w.name === 'Run').length, 1);
    eq('Edited actual is 25 on the same id', `${edited.record.id === planned.record.id}/${edited.record.actual}`, 'true/25');
    demoState.workouts[demoState.workouts.length - 1] = { ...edited.record };
    const editedView = trainingScreen({ state: demoState, ui: { forms, pendingChecks: {}, logDate: null } });
    ok('The completed card now shows Actual 25 and Difference −5', editedView.includes('25 <small>min</small>') && editedView.includes('−5 <small>min</small>'));
    ok('The edited card still shows exactly one Edit actual entry on the same id',
      editedView.match(/data-action="edit-workout"/g).length === 1 && editedView.includes(`data-id="${planned.record.id}"`));
  }

  return { total: out.length, passed: out.filter((t) => t.pass).length, failed: out.filter((t) => !t.pass), results: out };
}
