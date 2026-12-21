// Sprint 2 app shell — wires the design-system components to the real
// localStorage adapter (fixed demo seeds for ?demo=ac / ?demo=sample).
// Interaction model: one delegated click/input listener, full re-render on change.
import { ensureSprite, icon } from './icons.js';
import {
  createMockStore, makeOperationId, habitStats, qualifyingHabits, todayCalories,
  SAVE_KIND, isDayKey, hhmmNow, parseDateKey,
} from './store.js';
import { getRealStore } from './real-store.js';
import { screenFor, entryActions, mealNotice } from './screens.js';
import { formMessage, validTarget, formatKcal } from './form-rules.js';
import { greeting } from './habit-history.js';
import { acceptanceSeed, prepareEntry, writeEntry } from './form-save.js';
import { toastView, reminderSheet, skipDialog } from './components.js';
import { esc } from './components.js';
import { withPending, withoutPending, pendingFor } from './pending-checkins.js';
import { withPendingUndo, withoutPendingUndo, pendingUndoFor } from './pending-undos.js';

ensureSprite();
const params = new URLSearchParams(location.search);
const acceptance = params.get('demo') === 'ac';
const fixedSample = params.get('demo') === 'sample';
const demoStore = acceptance || fixedSample;
const store = acceptance
  ? createMockStore({ storageKey: 'healthhub.sprint2.ac.v1', seed: acceptanceSeed })
  : fixedSample
    ? createMockStore({ storageKey: 'healthhub.sprint2.sample.v1' })
    : getRealStore();
const failNext = { habit: false, meal: false };
const app = document.getElementById('app');
// Default "/" is the clean presentation view (phone only). Add ?dev=1 for the
// internal workbench: screen switcher, live-state readout and testing tips.
const DEV_MODE = params.has('dev');
// The adapter is synchronous, but the UI still shows a real in-flight state.
// This short window makes Saving… visible and lets the delegated click guard
// reject repeated taps before a second operation can be created.
const CHECKIN_SAVING_MS = 600;

const ROUTES = [['today', 'Today'], ['new-habit', 'New habit'], ['reminder', 'Reminder sheet'],
  ['diet', 'Diet'], ['training', 'Training'], ['states', 'States'], ['progress', 'Progress']];

const defaultForms = () => ({
  habit: { name: '', target: 1, reminder: 'none' },
  meal: { mealType: 'lunch', foodName: '', calories: '' },
  workout: { activityType: 'aerobic', name: '', planned: '', actual: '' },
});

let ui = {
  route: 'today',
  logDate: null,
  history: null,
  progress: {},
  toast: null,
  queue: [],
  promptHabit: null,
  promptCue: null,
  pendingChecks: {},
  pendingUndos: {},
  checkinBusy: null,
  formError: null,
  request: null,
  forms: defaultForms(),
  skipDraft: null,
  workoutEditId: null,
};
let toastTimer = null;
let toastSeq = 0;

const ERR = {
  storage_failed: 'Couldn’t save this workout. Check device storage and try again.',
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
  toastTimer = setTimeout(() => { if (my === toastSeq) closeToast(); }, 6000);
}

function closeToast() {
  ui.toast = null;
  toastSeq += 1;
  clearTimeout(toastTimer);
  app.querySelector('.toast')?.remove();
}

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
      <div class="sidek">${demoStore ? 'DEMO DATA' : 'REAL STORAGE'}</div>
      <dl class="statlist">
        <div><dt>Date</dt><dd>${state.today}</dd></div>
        <div><dt>Habits</dt><dd>${state.habits.length}</dd></div>
        <div><dt>Check-ins today</dt><dd>${todays}</dd></div>
        <div><dt>Calories</dt><dd>${todayCalories(state)}</dd></div>
        <div><dt>Fail next check-in</dt><dd>${fail ? 'ON' : 'off'}</dd></div>
      </dl>
      <label class="sidecheck"><input type="checkbox" data-action="toggle-fail" ${fail ? 'checked' : ''}> Fail next check-in</label>
      <label class="sidecheck"><input type="checkbox" data-fail-entry="habit" ${failNext.habit ? 'checked' : ''}> Fail next habit save</label>
      <label class="sidecheck"><input type="checkbox" data-fail-entry="meal" ${failNext.meal ? 'checked' : ''}> Fail next meal save</label>
      <button type="button" class="sidebtn" data-action="reset-demo">${acceptance ? 'Reset AC1 &amp; AC3' : 'Reset sample data'}</button>
      <p class="helper">${acceptance ? 'AC1 &amp; AC3 · fixed date' : fixedSample ? 'History sample · fixed date' : 'Local date · device clock'}</p>
      <p class="helper"><a href="?dev=1">Live</a> · <a href="?dev=1&amp;demo=sample">History sample</a> · <a href="?dev=1&amp;demo=ac">AC1 &amp; AC3</a></p>
      <p class="helper">${demoStore ? 'Fixed demo dataset — does not touch real records.' : 'Writes to <code>healthhub.sprint2.storage.v1</code> via <code>real-store.js</code>.'}</p>
    </div>
    <div class="sidecard">
      <div class="sidek">TRY THIS</div>
      <ul class="sidetips">
        <li>${acceptance ? '<b>New habit</b> → save Drink Water with a target of 3 and <b>After a meal</b>. Reload to check it stays at 0/3.' : fixedSample ? '<b>Today</b> → select a habit to see its calendar. Use <b>Progress</b> to compare weeks and months.' : '<b>Start fresh</b> → create Drink Water (3/day, After a meal), then reload to confirm it is saved. Open a habit name for its calendar.'}</li>
        <li><b>New habit</b> → try blank name, target 0, or a duplicate → inline error stays in form.</li>
        <li><b>Diet</b> → ${acceptance ? 'select <b>Fail next meal save</b> and save a 500 kcal lunch. The total stays at 350. Tap <b>Retry</b> to see 850 and the reminder.' : 'save a new dinner to see the reminder.'}</li>
        <li><b>Training</b> → enter 0 actual minutes → Skip dialog. Cancel keeps the input.</li>
        <li><b>States</b> → checkbox “Next check-in fails” → then Check in → error + Retry.</li>
      </ul>
    </div>
    <div class="sidefoot">Sprint 2 integrated front-end · v3 tokens<br>${demoStore ? 'demo data via mock adapter' : 'real adapter <code>real-store.js</code> → browser localStorage'}</div>
  </aside>`;
}

function render() {
  const state = store.getState();
  let overlay = '';
  if (ui.promptHabit) {
    const h = state.habits.find((x) => x.id === ui.promptHabit);
    if (h) overlay += reminderSheet({
      habit: h, stats: habitStats(state, h.id), cue: ui.promptCue || h.reminder,
      saving: ui.checkinBusy?.habitId === h.id,
    });
  }
  if (ui.skipDraft) overlay += skipDialog({ name: ui.skipDraft.name });

  const phone = `
        <div class="phone" data-testid="phone">
          ${statusBar()}
          ${screenFor(ui.route, { state, ui })}
          ${overlay}
          ${toastView(ui.toast, !!ui.checkinBusy)}
        </div>`;

  document.body.classList.toggle('dev-mode', DEV_MODE);
  document.body.classList.toggle('clean-mode', !DEV_MODE);
  app.innerHTML = DEV_MODE ? workbench(phone, state)
    : `<main class="app-standalone" data-testid="standalone">${phone}</main>`;
  if (ui.promptHabit || ui.skipDraft) {
    app.querySelector('.phone .content').inert = true;
    app.querySelector('[data-action="reminder-checkin"], [data-action="skip-cancel"]')?.focus({ preventScroll: true });
  }
}

function workbench(phone, state) {
  return `
  <div class="app-page">
    <div class="app-wrap">
      <header class="app-head">
        <div class="eyebrow">CHC5056 · SPRINT 2 · JIMMY — HOME, CHECK-INS &amp; REMINDERS</div>
        <h1>HealthHub <span>front-end skeleton</span></h1>
        <p>v3 tokens · shared components · ${demoStore ? 'fixed demo seed' : 'real localStorage adapter'}. ${demoStore ? 'Real records in the normal entry are untouched.' : 'This workbench and the clean app share the same saved records.'}</p>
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
async function doCheckin(habitId, operation = null) {
  // One check-in save at a time. The guard is state, not just the disabled
  // attribute, so a queued/rapid click cannot create a second operation.
  if (ui.checkinBusy) return false;
  const state = store.getState();
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  const op = operation || { habitId, operationId: makeOperationId(), localDate: state.today };
  ui.checkinBusy = { habitId, operationId: op.operationId, localDate: op.localDate };
  render(); // Saving… + disabled Check in/Undo before the save finishes.
  await new Promise((resolve) => setTimeout(resolve, CHECKIN_SAVING_MS));
  let res;
  try {
    res = store.checkIn(op);
  } catch (err) {
    res = { ok: false, error: 'checkin_save_failed' };
  }
  ui.checkinBusy = null;
  if (res.ok) {
    // Only this habit's failed attempt is resolved; other habits may still
    // have an independent Retry waiting (integration review 20 Dec 2026).
    ui.pendingChecks = withoutPending(ui.pendingChecks, habitId);
    const st = habitStats(store.getState(), habitId);
    if (op.localDate === state.today) {
      const canOfferUndo = !pendingUndoFor(ui, habitId);
      showToast(`${esc(habit.name)} is now <b>${st.count} of ${st.target}</b>.`,
        canOfferUndo ? { undoCheckInId: res.record.id, undoHabitId: res.record.habitId } : {});
    } else {
      const label = parseDateKey(op.localDate).toLocaleDateString('en-GB', { day:'numeric', month:'short' });
      showToast(`${esc(habit.name)} saved for ${label}. Today is unchanged.`);
    }
    render();
    return true;
  }
  if (res.error === 'checkin_save_failed') {
    ui.pendingChecks = withPending(ui.pendingChecks, habitId, op);
    closeToast();
  }
  render();
  return false;
}

async function answerReminder(checkedIn) {
  if (!ui.promptHabit || ui.checkinBusy) return;
  if (checkedIn) await doCheckin(ui.promptHabit);
  if (ui.queue.length) {
    ui.promptHabit = ui.queue.shift();
    ui.toast = ui.promptHabit ? null : ui.toast;
  } else {
    ui.promptHabit = null;
    ui.promptCue = null;
  }
  render();
}

/**
 * Undo one exact saved record. A storage failure must not discard the target:
 * keep it in ui.pendingUndos so Retry (and any Undo for that habit) resolves
 * the original record by ID, even after another check-in B was added (BR15).
 */
function attemptUndo(checkinId, habitId) {
  const state = store.getState();
  const record = state.checkIns.find((c) => c.id === checkinId);
  const hid = habitId || record?.habitId || '';
  const habit = state.habits.find((h) => h.id === hid);
  const res = store.undoById(checkinId);
  if (res.ok) {
    ui.pendingUndos = withoutPendingUndo(ui.pendingUndos, hid);
    const st = habitStats(store.getState(), hid);
    showToast(`Undone. ${esc(habit?.name || 'Check-in')} is back to ${st.count} of ${st.target}.`);
    render();
    return true;
  }
  if (res.error === 'storage_failed') {
    if (hid) ui.pendingUndos = withPendingUndo(ui.pendingUndos, hid, checkinId);
    closeToast();
    render();
    return false;
  }
  // The target is gone or no longer eligible — drop an impossible Retry.
  if (hid && ui.pendingUndos?.[hid]?.checkinId === checkinId) {
    ui.pendingUndos = withoutPendingUndo(ui.pendingUndos, hid);
  }
  closeToast();
  if (res.error === 'record_missing') {
    showToast('This check-in is no longer saved. Undo is not needed.');
  } else if (res.error === 'past_day_not_supported') {
    showToast('Past check-ins can’t be undone.');
  } else {
    showToast('Couldn’t undo. The check-in is still saved.');
  }
  render();
  return false;
}

function startPrompt(ids, cue) {
  ui.queue = ids.slice();
  ui.promptCue = cue;
  ui.promptHabit = ui.queue.shift() || null;
  ui.toast = null;
}

// AC1 / AC3. Keep the existing prompt queue in charge of check-ins.
function mealSaved({ meal, duplicate }) {
  const state = store.getState();
  const eligible = meal.change === 'created' && !duplicate
    ? qualifyingHabits(state, SAVE_KIND.meal_added) : [];
  if (eligible.length) {
    startPrompt(eligible, 'meal');
  } else {
    const label = meal.change === 'created' ? 'Meal saved' : 'Meal updated';
    showToast(`${label}. Today’s total is <b>${formatKcal(meal.totalKcal)} kcal</b>.`);
  }
}

function renderEntry(focus) {
  const offset = app.querySelector('.content')?.scrollTop || 0;
  render();
  const content = app.querySelector('.content');
  content.scrollTop = offset;
  if (ui.request?.phase === 'saving') {
    app.querySelectorAll('button, input').forEach(el => { el.disabled = true; });
    content.querySelector('form').setAttribute('aria-busy', 'true');
  }
  const target = focus && content.querySelector(focus);
  if (target) {
    target.focus({ preventScroll: true });
    // Keep both choices in view on short screens, including "Replace".
    const region = target.closest('[data-entry-actions]') || target;
    region.scrollIntoView({ block: 'nearest' });
  }
}

function showIssue([id, msg]) {
  ui.request = null;
  ui.formError = { id, msg };
  renderEntry('#' + id);
}

async function submitEntry(kind) {
  if (syncDay() || (kind === 'meal' && ui.logDate)) return;
  if (ui.request?.phase === 'saving' || ui.promptHabit) return;
  closeToast();
  const draft = ui.forms[kind];
  if (!ui.request) {
    const prepared = prepareEntry(kind, draft, store.getState());
    if (!prepared.ok) return showIssue(formMessage(prepared.error, draft));
    ui.formError = null;
    ui.request = prepared.request;
    if (ui.request.phase === 'confirm') {
      renderEntry('[data-action="cancel-replace"]');
      return;
    }
  }

  // Only an unchanged form can reach this point with an existing request.
  const request = ui.request;
  request.phase = 'saving';
  renderEntry('button[type="submit"]');
  const simulateFailure = failNext[kind];
  failNext[kind] = false;
  // Make the local synchronous mock's pending state observable in the demo.
  if (store.mockDelay) await new Promise(resolve => setTimeout(resolve, store.mockDelay));
  if (syncDay()) return;
  const result = simulateFailure ? { ok: false, error: 'simulated' } : await writeEntry(store, request);
  if (!result.ok) {
    const issue = formMessage(result.error, draft);
    if (issue) return showIssue(issue);
    request.phase = 'failed';
    const reason = result.error === 'storage_failed' ? 'Device storage is unavailable.'
      : result.error === 'simulated' ? 'Simulated save failure.' : `Couldn’t save this ${kind}.`;
    request.message = reason + (kind === 'meal' ? ' Your total is unchanged. Retry to save this meal.'
      : ' Your entries are still here. Retry to save this habit.');
    renderEntry('button[type="submit"]');
    return;
  }
  ui.request = null;
  ui.formError = null;
  ui.forms[kind] = defaultForms()[kind];
  if (kind === 'habit') {
    ui.route = 'today';
    showToast(`${esc(result.habit.name)} saved. Today: 0 of ${result.habit.dailyTarget}.`);
  } else {
    ui.forms.meal.mealType = draft.mealType;
    mealSaved(result);
  }
  render();
}

// Once a field changes, the next save is a new operation, not a replay.
// Update only feedback while typing so the caret and mobile keyboard stay put.
function editEntry(id) {
  if (ui.request) {
    ui.request = null;
    const form = app.querySelector('form[data-entry]');
    form.querySelector('[data-entry-actions]').innerHTML = entryActions(form.dataset.entry);
  }
  if (ui.formError?.id === id) {
    ui.formError = null;
    const input = document.getElementById(id);
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    document.getElementById(id + '-error')?.remove();
  }
  if (id === 'calories' || id === 'mealType') {
    app.querySelector('[data-meal-notice]').innerHTML = mealNotice(store.getState(), ui.forms.meal);
  }
}

function editMeal(type) {
  const state = store.getState();
  const record = state.meals.find(m => m.date === state.today && m.type === type);
  if (!record) return;
  closeToast();
  ui.request = null;
  ui.formError = null;
  ui.forms.meal = { mealType: type, foodName: record.name, calories: String(record.calories ?? '') };
  renderEntry('#foodName');
}

function saveWorkout() {
  const f = ui.forms.workout;
  const editId = ui.workoutEditId;
  const res = store.saveWorkout({ type: f.activityType, name: f.name, planned: f.planned, actual: f.actual,
    ...(editId ? { id: editId } : {}) });
  if (!res.ok) {
    if (res.error === 'skip_confirm_required') { ui.skipDraft = { ...f, editId }; render(); return; }
    ui.formError = { msg: ERR[res.error] || 'Check the form.' };
    render();
    return;
  }
  ui.workoutEditId = null;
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
  const res = store.saveWorkout({ type: d.activityType, name: d.name, planned: d.planned, actual: d.actual, skipConfirmed: true,
    ...(d.editId ? { id: d.editId } : {}) });
  ui.skipDraft = null;
  if (res.ok) {
    ui.workoutEditId = null;
    ui.formError = null;
    ui.forms.workout = { activityType: d.activityType, name: '', planned: '', actual: '' };
    showToast('Saved as skipped — no reminder.');
  } else {
    ui.formError = { msg: ERR[res.error] || 'Check the form.' };
  }
  render();
}

// Browsing a date never changes the date for new writes. A pending check-in
// keeps the original operation/date, even if a retry happens after midnight.
function syncDay() {
  const was = store.getState().today;
  if (!store.refreshDay()) return false;
  const today = store.getState().today;
  const follow = date => !date || date === was || date > today;
  if (ui.history && follow(ui.history.date)) ui.history.date = today;
  if (follow(ui.progress.date)) ui.progress.date = today;
  if (ui.logDate && ui.logDate >= today) ui.logDate = null;
  ui.promptHabit = null;
  ui.queue = [];
  ui.skipDraft = null;
  ui.request = null;
  ui.workoutEditId = null;
  ui.pendingUndos = {};
  ui.formError = null;
  closeToast();
  if (!ui.logDate && (ui.route === 'diet' || ui.route === 'training')) {
    showToast('A new day has started. Review your entries before saving.');
  }
  render();
  return true;
}

function refreshClock() {
  if (ui.request?.phase !== 'saving' && !ui.checkinBusy && syncDay()) return;
  const clock = app.querySelector('[data-clock]');
  if (clock) clock.textContent = hhmmNow();
  const message = app.querySelector('[data-greeting]');
  if (message) message.textContent = greeting(new Date().getHours());
}

function tick() {
  refreshClock();
  setTimeout(tick, 60000 - (Date.now() % 60000) + 20);
}

function viewLogDate(value, focus) {
  const { today } = store.getState();
  if (!isDayKey(value) || value > today || !['diet', 'training'].includes(ui.route)) return;
  closeToast();
  ui.logDate = value === today ? null : value;
  render();
  const next = focus && app.querySelector(focus);
  (next && !next.disabled ? next : app.querySelector('[data-log-date]'))?.focus({ preventScroll: true });
}

// Re-render a selection without making someone scroll back to the card.
function redrawAt(offset, control) {
  render();
  const content = app.querySelector('.content');
  content.scrollTop = offset;
  if (control) content.querySelector(control)?.focus({ preventScroll: true });
}

function openHistory(el) {
  const state = store.getState();
  if (!state.habits.some(h => h.id === el.dataset.habit)) return;
  const from = ui.route;
  if (from !== 'progress' && from !== 'today') return;
  closeToast();
  ui.history = {
    id: el.dataset.habit, date: el.dataset.date || state.today,
    from, scroll: app.querySelector('.content').scrollTop,
  };
  ui.route = 'history';
  redrawAt(0, '[data-action="history-back"]');
}

function handleBrowsing(act, el) {
  const { date, mode, habit } = el.dataset;
  const { today } = store.getState();
  const scroll = app.querySelector('.content').scrollTop;
  if (act === 'habit-detail') {
    openHistory(el);
    return true;
  }
  if (act === 'history-back' && ui.history) {
    closeToast();
    const { from, scroll, id } = ui.history;
    ui.route = from;
    ui.history = null;
    redrawAt(scroll, `[data-action="habit-detail"][data-habit="${CSS.escape(id)}"]`);
    return true;
  }
  if (!isDayKey(date) || date > today) return false;
  if (act === 'log-date') {
    viewLogDate(date, `[aria-label="${el.getAttribute('aria-label')}"]`);
    return true;
  }
  if ((act === 'history-day' || act === 'history-month') && ui.history) {
    closeToast();
    ui.history.date = date;
    const selected = '.hist-day[aria-pressed=true]';
    const label = el.getAttribute('aria-label');
    const focus = act === 'history-month' ? `[aria-label="${label}"]:not(:disabled)` : selected;
    redrawAt(scroll, focus);
    if (document.activeElement === document.body) app.querySelector(selected)?.focus({ preventScroll: true });
    return true;
  }
  if (act === 'progress-day' || act === 'progress-period') {
    closeToast();
    ui.progress = { mode: mode || ui.progress.mode || 'week', date };
    const label = el.getAttribute('aria-label');
    if (habit) {
      redrawAt(scroll, `.pg-day[data-date="${date}"][data-habit="${CSS.escape(habit)}"]`);
      // Keep the result visible when the user selects a row near the bottom.
      const bar = app.querySelector('.pg-day:focus');
      const readout = bar?.closest('.progcard')?.querySelector('.pg-readout');
      if (readout && readout.getBoundingClientRect().top - bar.getBoundingClientRect().top <
          app.querySelector('.content').clientHeight - 130) {
        readout.scrollIntoView({ block: 'nearest' });
      }
    } else {
      redrawAt(0, label ? `[aria-label="${label}"]:not(:disabled)` : '.pg-mode [aria-pressed=true]');
    }
    return true;
  }
  return false;
}

/* ------------------------------- events ------------------------------- */
app.addEventListener('submit', (e) => {
  const kind = e.target.dataset.entry;
  if (!kind) return;
  e.preventDefault();
  if (ui.checkinBusy) return;
  submitEntry(kind);
});

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled || ui.request?.phase === 'saving' || ui.checkinBusy) return;
  const act = el.dataset.action;
  if (syncDay() || handleBrowsing(act, el)) return;
  if (ui.history && ui.history.date !== store.getState().today &&
    ['checkin', 'undo', 'toast-undo'].includes(act)) return;
  if (ui.logDate && ['edit-meal','save-workout','skip-confirm'].includes(act)) return;

  if (act === 'nav') {
    closeToast();
    ui.request = null;
    if (ui.workoutEditId) {
      ui.workoutEditId = null;
      ui.forms.workout = defaultForms().workout;
    }
    ui.route = el.dataset.to;
    ui.history = null;
    ui.logDate = null;
    ui.progress = {};
    ui.formError = null;
    render();
    return;
  }

  if (act === 'step-target') {
    const field = document.getElementById('habitTarget');
    const next = validTarget(field.value) ? Number(field.value) + Number(el.dataset.delta) : 1;
    if (Number.isSafeInteger(next)) {
      field.value = ui.forms.habit.target = String(Math.max(1, next));
      editEntry('habitTarget');
    }
    return;
  }

  if (act === 'cancel-replace') {
    ui.request = null;
    renderEntry('#foodName');
    return;
  }
  if (act === 'edit-meal') { editMeal(el.dataset.type); return; }
  if (act === 'complete-workout') {
    const state = store.getState();
    const workout = state.workouts.find((w) => w.id === el.dataset.id);
    if (!workout || workout.status !== 'planned' || workout.date !== state.today) return;
    closeToast();
    ui.workoutEditId = workout.id;
    ui.formError = null;
    ui.forms.workout = {
      activityType: workout.type, name: workout.name,
      planned: String(workout.planned ?? ''), actual: '',
    };
    render();
    const actual = document.getElementById('actualMin');
    actual?.scrollIntoView({ block: 'center' });
    actual?.focus({ preventScroll: true });
    return;
  }
  if (act === 'edit-workout') {
    const state = store.getState();
    const workout = state.workouts.find((w) => w.id === el.dataset.id);
    if (!workout || workout.status !== 'completed' || workout.date !== state.today) return;
    closeToast();
    ui.workoutEditId = workout.id;
    ui.formError = null;
    ui.forms.workout = {
      activityType: workout.type, name: workout.name,
      planned: String(workout.planned ?? ''), actual: String(workout.actual ?? ''),
    };
    render();
    const actual = document.getElementById('actualMin');
    actual?.scrollIntoView({ block: 'center' });
    actual?.focus({ preventScroll: true });
    return;
  }
  if (act === 'cancel-workout-edit') {
    ui.workoutEditId = null;
    ui.formError = null;
    ui.forms.workout = defaultForms().workout;
    render();
    return;
  }
  if (act === 'checkin') { void doCheckin(el.dataset.habit); return; }

  if (act === 'retry-checkin') {
    const pending = pendingFor(ui, el.dataset.habit);
    if (pending) void doCheckin(pending.habitId, pending);
    return;
  }

  if (act === 'undo') {
    const habitId = el.dataset.habit;
    const pending = pendingUndoFor(ui, habitId);
    let checkinId = pending?.checkinId || null;
    if (!checkinId) {
      const { checkIns, today } = store.getState();
      const todays = checkIns.filter((c) => c.habitId === habitId && c.localDate === today);
      checkinId = todays[todays.length - 1]?.id || null;
    }
    if (checkinId) attemptUndo(checkinId, habitId);
    return;
  }

  if (act === 'retry-undo') {
    const pending = pendingUndoFor(ui, el.dataset.habit);
    const checkinId = pending?.checkinId || el.dataset.checkin;
    const habitId = pending?.habitId || el.dataset.habit;
    if (checkinId) attemptUndo(checkinId, habitId);
    return;
  }

  if (act === 'toast-undo') {
    const state = store.getState();
    const record = state.checkIns.find((c) => c.id === el.dataset.checkin);
    const habitId = el.dataset.habit || record?.habitId || '';
    // If an earlier undo for this habit failed, finish that original target
    // first. A newer record/toast must not silently replace it.
    const pending = habitId ? pendingUndoFor(ui, habitId) : null;
    const checkinId = pending?.checkinId || el.dataset.checkin;
    if (checkinId) attemptUndo(checkinId, habitId);
    return;
  }

  if (act === 'toast-close') { closeToast(); return; }
  if (act === 'reminder-checkin') { void answerReminder(true); return; }
  if (act === 'reminder-dismiss') { void answerReminder(false); return; }
  if (act === 'save-workout') { saveWorkout(); return; }
  if (act === 'skip-cancel') { ui.skipDraft = null; render(); return; }
  if (act === 'skip-confirm') { confirmSkip(); return; }

  if (act === 'reset-demo') {
    if (!store.reset().ok) {
      showToast('Couldn’t reset. Check device storage.');
      render();
      return;
    }
    failNext.habit = failNext.meal = false;
    ui.request = null;
    ui = { ...ui, route: 'today', history: null, progress: {}, logDate: null, toast: null, queue: [], promptHabit: null, promptCue: null,
      pendingChecks: {}, pendingUndos: {}, checkinBusy: null, formError: null, forms: defaultForms(), skipDraft: null, workoutEditId: null };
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
  if (kind === 'habit' || kind === 'meal') {
    closeToast();
    editEntry(e.target.id);
  }
});

app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-log-date]')) {
    if (isDayKey(t.value) && t.value <= store.getState().today) viewLogDate(t.value, '[data-log-date]');
    else t.value = ui.logDate || store.getState().today;
    return;
  }
  if (DEV_MODE && t.dataset.failEntry) {
    failNext[t.dataset.failEntry] = t.checked;
    return;
  }
  if (t.dataset && t.dataset.action === 'toggle-fail') {
    store.setDebug({ failNextCheckIn: !!t.checked });
    render();
    return;
  }
  if (t.name === 'reminder') ui.forms.habit.reminder = t.value;
  if (t.name === 'mealType') ui.forms.meal.mealType = t.value;
  if (t.name === 'mealType' || t.name === 'reminder') editEntry(t.name);
  if (t.name === 'activityType') ui.forms.workout.activityType = t.value;
});

window.addEventListener('pageshow', refreshClock);
window.addEventListener('focus', refreshClock);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshClock();
});
render();
tick();
