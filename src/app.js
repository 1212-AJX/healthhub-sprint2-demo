// Sprint 2 app shell — wires the design-system components to the mock store.
// Interaction model: one delegated click/input listener, full re-render on change.
import { ensureSprite, icon } from './icons.js';
import {
  getMockStore, makeOperationId, habitStats, qualifyingHabits, todayCalories,
  SAVE_KIND, hhmmNow,
} from './store.js';
import { screenFor } from './screens.js';
import { toastView, reminderSheet, skipDialog } from './components.js';
import { esc } from './components.js';

ensureSprite();
const store = getMockStore();
const app = document.getElementById('app');
// Default "/" is the clean presentation view (phone only). Add ?dev=1 for the
// internal workbench: screen switcher, mock-state readout and testing tips.
const DEV_MODE = new URLSearchParams(location.search).has('dev');

const ROUTES = [['today', 'Today'], ['new-habit', 'New habit'], ['reminder', 'Reminder sheet'],
  ['diet', 'Diet'], ['training', 'Training'], ['states', 'States'], ['progress', 'Progress']];

const defaultForms = () => ({
  habit: { name: '', target: 1, reminder: 'none' },
  meal: { mealType: 'lunch', foodName: '', calories: '' },
  workout: { activityType: 'aerobic', name: '', planned: '', actual: '' },
});

let ui = {
  route: 'today',
  history: null,
  toast: null,
  banner: null,
  queue: [],
  promptHabit: null,
  promptCue: null,
  pendingCheck: null,
  formError: null,
  forms: defaultForms(),
  skipDraft: null,
};
let toastTimer = null;
let toastSeq = 0;

const ERR = {
  name_empty: 'Enter a habit name.',
  name_duplicate: 'You already have a habit with this name.',
  target_invalid: 'Daily target must be a positive whole number.',
  food_name_empty: 'Enter the food name.',
  calories_invalid: 'Calories must be a positive number, or leave the field blank.',
  meal_type_invalid: 'Choose a meal type.',
  activity_name_empty: 'Enter the activity name.',
  planned_invalid: 'Planned minutes must be greater than 0.',
  actual_invalid: 'Actual minutes must be a whole number (0 is allowed only for a plan).',
  duration_missing: 'Add a planned or actual duration.',
  workout_type_invalid: 'Choose aerobic or anaerobic.',
};

function showToast(message, extra = {}) {
  ui.toast = { message, ...extra };
  toastSeq += 1;
  const my = toastSeq;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (my === toastSeq) { ui.toast = null; render(); } }, 6000);
}

function closeToast() { ui.toast = null; toastSeq += 1; clearTimeout(toastTimer); }

/* ------------------------------- render ------------------------------- */
function statusBar() {
  return `<div class="status"><span data-clock>${hhmmNow()}</span><span class="sicons">5G <span class="batt"></span></span></div>`;
}

function switcher() {
  return `<nav class="switcher" aria-label="Demo screens">` + ROUTES.map(([key, label]) =>
    `<button type="button" class="switch-btn${ui.route === key ? ' on' : ''}" data-action="nav" data-to="${key}">${label}</button>`).join('') + `</nav>`;
}

function aside(state) {
  const todays = state.checkIns.filter((c) => c.localDate === state.today).length;
  const fail = !!(state.debug && state.debug.failNextCheckIn);
  return `
  <aside class="app-side">
    <div class="sidecard">
      <div class="sidek">MOCK STATE</div>
      <dl class="statlist">
        <div><dt>Date</dt><dd>${state.today}</dd></div>
        <div><dt>Habits</dt><dd>${state.habits.length}</dd></div>
        <div><dt>Check-ins today</dt><dd>${todays}</dd></div>
        <div><dt>Calories</dt><dd>${todayCalories(state)}</dd></div>
        <div><dt>Fail next check-in</dt><dd>${fail ? 'ON' : 'off'}</dd></div>
      </dl>
      <label class="sidecheck"><input type="checkbox" data-action="toggle-fail" ${fail ? 'checked' : ''}> Fail next check-in</label>
      <button type="button" class="sidebtn" data-action="reset-demo">Reset sample data</button>
    </div>
    <div class="sidecard">
      <div class="sidek">TRY THIS</div>
      <ul class="sidetips">
        <li><b>Today</b> → tap <b>Check in</b> on Drink Water → 3/3, Goal met; the toast offers <b>Undo</b>.</li>
        <li><b>New habit</b> → try a blank name or a duplicate (e.g. “drink water”) → inline error stays in the form.</li>
        <li><b>Diet</b> → choose <b>Dinner</b> and save a new meal (Breakfast/Lunch already exist → those are edits) → after-meal reminder opens; pick Not now or Check in.</li>
        <li><b>Training</b> → add an activity with planned minutes and <b>0 actual</b> minutes → Skip dialog. Cancel keeps the input. For the after-workout reminder, undo Stretch first (0/1), then save actual &gt; 0.</li>
        <li><b>States</b> → tick “Next check-in fails”, come back to Today, tap Check in → error + Retry.</li>
      </ul>
    </div>
    <div class="sidefoot">Sprint 2 front-end skeleton · v3 tokens<br>mock adapter in <code>src/store.js</code> — swap when Lan's API is ready</div>
  </aside>`;
}

function render() {
  const state = store.getState();
  let overlay = '';
  if (ui.promptHabit) {
    const h = state.habits.find((x) => x.id === ui.promptHabit);
    if (h) overlay += reminderSheet({ habit: h, stats: habitStats(state, h.id), cue: ui.promptCue || h.reminder });
  }
  if (ui.skipDraft) overlay += skipDialog({ name: ui.skipDraft.name });

  const phone = `
        <div class="phone" data-testid="phone">
          ${statusBar()}
          ${screenFor(ui.route, { state, ui })}
          ${overlay}
          ${toastView(ui.toast)}
        </div>`;

  if (!DEV_MODE) {
    // What the group / teacher sees: only the HealthHub app screen, no demo chrome.
    document.body.classList.remove('dev-mode');
    document.body.classList.add('clean-mode');
    app.innerHTML = `<main class="app-standalone" data-testid="standalone">${phone}</main>`;
    return;
  }

  document.body.classList.remove('clean-mode');
  document.body.classList.add('dev-mode');
  app.innerHTML = `
  <div class="app-page">
    <div class="app-wrap">
      <header class="app-head">
        <div class="eyebrow">CHC5056 · SPRINT 2 · JIMMY — HOME, CHECK-INS &amp; REMINDERS</div>
        <h1>HealthHub <span>front-end skeleton</span></h1>
        <p>v3 tokens · shared components · mock adapter. All screens below read from the same store — no API needed yet.</p>
      </header>
      ${switcher()}
      <div class="app-main">
        ${phone}
        ${aside(state)}
      </div>
    </div>
  </div>`;
}

/* ------------------------------- actions ------------------------------- */
function doCheckin(habitId, operation = null) {
  const state = store.getState();
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  const op = operation || { habitId, operationId: makeOperationId(), localDate: state.today };
  const res = store.checkIn(op);
  if (res.ok) {
    ui.pendingCheck = null;
    ui.banner = null;
    const st = habitStats(store.getState(), habitId);
    showToast(`${esc(habit.name)} is now <b>${st.count} of ${st.target}</b>.`, { undoCheckInId: res.record.id });
    return true;
  }
  if (res.error === 'checkin_save_failed') {
    ui.pendingCheck = op;
    ui.banner = { text: 'Couldn’t save your check-in. Your count is unchanged.', retry: true };
    closeToast();
    return false;
  }
  return false;
}

function answerReminder(checkedIn) {
  if (!ui.promptHabit) return;
  if (checkedIn) doCheckin(ui.promptHabit);
  if (ui.queue.length) {
    ui.promptHabit = ui.queue.shift();
    if (ui.queue.length === 0 && checkedIn) { /* keep toast from doCheckin */ }
    ui.toast = ui.promptHabit ? null : ui.toast;
  } else {
    ui.promptHabit = null;
    ui.promptCue = null;
  }
  render();
}

function startPrompt(ids, cue) {
  ui.queue = ids.slice();
  ui.promptCue = cue;
  ui.promptHabit = ui.queue.shift() || null;
  ui.toast = null;
}

function saveHabit() {
  const f = ui.forms.habit;
  const res = store.addHabit({ name: f.name, target: String(f.target), reminder: f.reminder });
  if (!res.ok) {
    ui.formError = { field: res.error === 'target_invalid' ? 'target' : 'name', msg: ERR[res.error] || 'Check the form.' };
    render();
    return;
  }
  ui.formError = null;
  ui.forms.habit = { name: '', target: 1, reminder: 'none' };
  ui.route = 'today';
  showToast(`${esc(res.habit.name)} saved. It is on Home at 0 of ${res.habit.dailyTarget}.`);
  render();
}

function saveMeal() {
  const f = ui.forms.meal;
  const res = store.saveMeal({ type: f.mealType, name: f.foodName, calories: f.calories });
  if (!res.ok) {
    ui.formError = { msg: ERR[res.error] || 'Check the form.' };
    render();
    return;
  }
  ui.formError = null;
  ui.forms.meal = { mealType: f.mealType, foodName: '', calories: '' };
  const state = store.getState();
  if (res.kind === SAVE_KIND.meal_added) {
    const q = qualifyingHabits(state, SAVE_KIND.meal_added);
    if (q.length) { startPrompt(q, 'meal'); render(); return; }
    showToast(`${esc(f.foodName.trim())} saved.`);
  } else {
    showToast('Meal updated — edits do not trigger a reminder.');
  }
  render();
}

function saveWorkout() {
  const f = ui.forms.workout;
  const res = store.saveWorkout({ type: f.activityType, name: f.name, planned: f.planned, actual: f.actual });
  if (!res.ok) {
    if (res.error === 'skip_confirm_required') { ui.skipDraft = { ...f }; render(); return; }
    ui.formError = { msg: ERR[res.error] || 'Check the form.' };
    render();
    return;
  }
  ui.formError = null;
  ui.forms.workout = { activityType: f.activityType, name: '', planned: '', actual: '' };
  const state = store.getState();
  if (res.kind === SAVE_KIND.workout_first_completed) {
    const q = qualifyingHabits(state, SAVE_KIND.workout_first_completed);
    if (q.length) { startPrompt(q, 'workout'); render(); return; }
    showToast(`${esc(f.name.trim())} saved.`);
  } else if (res.kind === SAVE_KIND.workout_planned) {
    showToast('Plan saved — no reminder.');
  } else if (res.kind === SAVE_KIND.workout_skipped) {
    showToast('Saved as skipped — no reminder.');
  } else {
    showToast('Workout updated — edits do not trigger a reminder.');
  }
  render();
}

function confirmSkip() {
  const d = ui.skipDraft;
  if (!d) return;
  const res = store.saveWorkout({ type: d.activityType, name: d.name, planned: d.planned, actual: d.actual, skipConfirmed: true });
  ui.skipDraft = null;
  if (res.ok) {
    ui.formError = null;
    ui.forms.workout = { activityType: d.activityType, name: '', planned: '', actual: '' };
    showToast('Saved as skipped — no reminder.');
  } else {
    ui.formError = { msg: ERR[res.error] || 'Check the form.' };
  }
  render();
}

/* ------------------------------- events ------------------------------- */
app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const act = el.dataset.action;

  if (act === 'habit-detail') {
    const state = store.getState();
    if (!state.habits.some((h) => h.id === el.dataset.habit)) return;
    ui.history = { id: el.dataset.habit, month: state.today.slice(0, 7), from: ui.route === 'history' ? 'today' : ui.route };
    ui.route = 'history';
    render();
    return;
  }

  if (act === 'history-back') {
    ui.route = ui.history?.from || 'today';
    ui.history = null;
    render();
    return;
  }

  if (act === 'history-month') {
    if (!ui.history) return;
    const [y, m] = ui.history.month.split('-').map(Number);
    const d = new Date(y, m - 1 + Number(el.dataset.delta), 1);
    ui.history.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    render();
    return;
  }

  if (act === 'nav') {
    ui.route = el.dataset.to;
    ui.history = null;
    ui.formError = null;
    render();
    return;
  }

  if (act === 'step-target') {
    const cur = Number(ui.forms.habit.target) || 1;
    ui.forms.habit.target = Math.max(1, Math.min(99, cur + Number(el.dataset.delta)));
    render();
    return;
  }

  if (act === 'save-habit') { saveHabit(); return; }
  if (act === 'checkin') { doCheckin(el.dataset.habit); render(); return; }

  if (act === 'retry-checkin') {
    if (ui.pendingCheck) { const op = ui.pendingCheck; doCheckin(op.habitId, op); render(); }
    return;
  }

  if (act === 'undo') {
    const habitId = el.dataset.habit;
    const res = store.undoLast(habitId);
    if (res.ok) {
      const st = habitStats(store.getState(), habitId);
      const h = store.getState().habits.find((x) => x.id === habitId);
      showToast(`Undone. ${esc(h.name)} is back to ${st.count} of ${st.target}.`);
    }
    render();
    return;
  }

  if (act === 'toast-undo') {
    const res = store.undoById(el.dataset.checkin);
    closeToast();
    if (res.ok) {
      const st = habitStats(store.getState(), res.record.habitId);
      const h = store.getState().habits.find((x) => x.id === res.record.habitId);
      showToast(`Undone. ${esc(h.name)} is back to ${st.count} of ${st.target}.`);
    }
    render();
    return;
  }

  if (act === 'toast-close') { closeToast(); render(); return; }
  if (act === 'reminder-checkin') { answerReminder(true); return; }
  if (act === 'reminder-dismiss') { answerReminder(false); return; }
  if (act === 'save-meal') { saveMeal(); return; }
  if (act === 'save-workout') { saveWorkout(); return; }
  if (act === 'skip-cancel') { ui.skipDraft = null; render(); return; }
  if (act === 'skip-confirm') { confirmSkip(); return; }

  if (act === 'reset-demo') {
    store.reset();
    ui = { ...ui, route: 'today', history: null, toast: null, banner: null, queue: [], promptHabit: null, promptCue: null,
      pendingCheck: null, formError: null, forms: defaultForms(), skipDraft: null };
    showToast('Sample data restored.');
    render();
    return;
  }
});

app.addEventListener('input', (e) => {
  const bind = e.target.dataset && e.target.dataset.bind;
  if (!bind) return;
  const [kind, key] = bind.split('.');
  if (ui.forms[kind]) ui.forms[kind][key] = e.target.value;
});

app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.action === 'toggle-fail') {
    store.setDebug({ failNextCheckIn: !!t.checked });
    render();
    return;
  }
  if (t.name === 'reminder') ui.forms.habit.reminder = t.value;
  if (t.name === 'mealType') ui.forms.meal.mealType = t.value;
  if (t.name === 'activityType') ui.forms.workout.activityType = t.value;
});

render();
