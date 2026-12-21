// Screen compositions. Each screen receives {state, ui} and returns HTML for the
// inside of the phone (the status bar is added by app.js).
import {
  habitStats, habitsOnTarget, todayCalories,
  parseDateKey, prettyDate,
} from './store.js';
import {
  icon, button, habitCard, heroToday, artTile, tabBar, reminderSheet,
  fieldError, esc,
} from './components.js';
import { DAILY_KCAL, mealPreview, formatKcal as fmt } from './form-rules.js';
import { activityCard, dayMeals, diaryDay, diaryEmpty, diaryHeader } from './diary.js';
import { pendingBanners } from './pending-checkins.js';
import { pendingUndoBanners } from './pending-undos.js';

import { historyScreen, greeting } from './habit-history.js';
import { progressScreen } from './progress.js';
export { progressScreen };

const M_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };

function shortDate(today) {
  const d = parseDateKey(today);
  const wd = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  return `${wd} ${d.getDate()}`;
}

function totalWorkoutMinutes(state) {
  return state.workouts.filter((w) => w.date === state.today && w.status === 'completed')
    .reduce((s, w) => s + (Number(w.actual) || 0), 0);
}

/* ------------------------------------------------------------------ 01 Tonight? no — Today */
export function todayScreen({ state, ui }) {
  const hots = habitsOnTarget(state);
  const cards = state.habits.map((h) => habitCard({
    habit: h,
    stats: habitStats(state, h.id),
    canUndo: state.checkIns.some((c) => c.habitId === h.id && c.localDate === state.today),
    busyHabitId: ui?.checkinBusy?.habitId || null,
  })).join('');

  const emptyState = state.habits.length === 0 ? `
    <div class="emptycard">
      <div class="emptyart">${icon('spark')}</div>
      <div class="emptytitle">No habits yet</div>
      <div class="emptysub">Start with one small thing you can repeat.</div>
      ${button({ label: '+ New habit', variant: 'check', action: 'nav', data: { to: 'new-habit' } })}
    </div>` : '';

  return `
  <div class="content">
    <div class="toprow"><span class="date">${prettyDate(state.today)}</span></div>
    <h1 class="h1">Today</h1>
    <p class="lede"><span data-greeting>${greeting(new Date().getHours())}</span>. A little, every day.</p>

    ${heroToday({ met: hots.met, total: hots.total, shortDate: shortDate(state.today) })}

    ${pendingBanners(state, ui)}
    ${pendingUndoBanners(state, ui)}

    <div class="sechead"><h2>Daily habits</h2>
      ${button({ label: '+ New habit', variant: 'new', action: 'nav', data: { to: 'new-habit' } })}
    </div>
    ${emptyState || cards}

    <div class="logrow2">
      ${artTile('workout', totalWorkoutMinutes(state), 'min')}
      ${artTile('meal', fmt(todayCalories(state)), 'kcal')}
    </div>

    ${tabBar('today')}
  </div>`;
}

// Field messages stay attached to the input that needs attention.
function invalidAttr(ui, id) {
  return ui.formError?.id === id ? `aria-invalid="true" aria-describedby="${id}-error"` : '';
}

function issue(ui, id) {
  if (ui.formError?.id !== id) return '';
  return `<div id="${id}-error">${fieldError(ui.formError.msg)}</div>`;
}

export function entryActions(kind, request) {
  const habit = kind === 'habit';
  const saving = request?.phase === 'saving';
  const failed = request?.phase === 'failed';
  const confirm = request?.phase === 'confirm';
  const label = saving ? 'Saving…' : failed ? 'Retry' : confirm ? `Replace ${request.input.type}`
    : habit ? 'Save habit' : 'Save meal';
  let notice = '';
  if (failed) {
    notice = `<div class="banner err" role="alert"><span>${esc(request.message)}</span></div>`;
  } else if (confirm) {
    const old = request.previous;
    notice = `<div class="warnbar" role="status"><span>Replace today’s ${esc(old.type)}?
      <b>${esc(old.name)}</b>${old.calories === null ? '' : ` (${fmt(old.calories)} kcal)`} will be replaced.</span></div>`;
  }
  const submit = button({ label, submit: true, disabled: saving,
    action: 'save-' + kind, variant: habit ? 'primary' : 'savebtn' });
  return `${notice}<div class="entry-buttons" aria-live="polite">
    ${confirm ? button({ label: 'Keep editing', variant: 'quiet', action: 'cancel-replace' }) : ''}
    ${submit}
  </div>`;
}

/* ------------------------------------------------------------------ 02 New habit */
export function newHabitScreen({ ui }) {
  const f = ui.forms.habit;
  const opt = (value, label, hint = '') => `
    <label class="opt">
      <input type="radio" name="reminder" value="${value}" ${f.reminder === value ? 'checked' : ''}>
      <span class="radio"></span><span>${label}</span>${hint ? `<small>${hint}</small>` : ''}
    </label>`;

  return `
  <div class="content entry-screen">
    <div class="toprow">
      ${button({ label: icon('back'), variant: 'roundbtn', action: 'nav', data: { to: 'today' }, ariaLabel: 'Back to Today' })}
      <span class="date">NEW HABIT</span><span style="width:34px"></span>
    </div>
    <h1 class="h1" style="font-size:36px;margin-top:18px">Small steps,<br>every day.</h1>
    <p class="lede">Name it, choose a daily target, pick when to be reminded.</p>

    <form class="entry-form" data-entry="habit" novalidate>
      <label class="fieldlabel" for="habitName">Habit name</label>
      <input class="input" id="habitName" name="habitName" required ${invalidAttr(ui, 'habitName')}
        data-bind="habit.name" value="${esc(f.name)}" placeholder="e.g. Drink Water" autocomplete="off" spellcheck="false">
      ${issue(ui, 'habitName')}
      <div class="helper">Choose a name you haven’t used yet.</div>

      <label class="fieldlabel" for="habitTarget">Daily target</label>
      <div class="stepper">
        <button type="button" class="stepbtn" data-action="step-target" data-delta="-1" aria-label="Decrease target">−</button>
        <div class="steppan">
          <input id="habitTarget" inputmode="numeric" data-bind="habit.target" value="${esc(f.target)}"
            type="text" autocomplete="off" required ${invalidAttr(ui, 'habitTarget')}>
          <span>per day</span>
        </div>
        <button type="button" class="stepbtn" data-action="step-target" data-delta="1" aria-label="Increase target">+</button>
      </div>
      ${issue(ui, 'habitTarget')}

      <span class="fieldlabel" id="reminder-label">Remind me</span>
      <div class="options" id="reminder" role="radiogroup" aria-labelledby="reminder-label" ${invalidAttr(ui, 'reminder')}>
        ${opt('none', 'No reminder', 'Default')}
        ${opt('meal', 'After a meal')}
        ${opt('workout', 'After a workout')}
      </div>
      ${issue(ui, 'reminder')}
      <div class="helper">You can always check in from Today.</div>
      <div data-entry-actions>${entryActions('habit', ui.request)}</div>
    </form>
  </div>`;
}

/* ------------------------------------------------------------------ 03 Reminder sheet preview */
export function reminderPreviewScreen({ state, ui }) {
  // Preview uses the first habit whose reminder matches — or just the first habit.
  const habit = state.habits.find((h) => h.reminder !== 'none') || state.habits[0];
  if (!habit) return todayScreen({ state, ui });
  const stats = habitStats(state, habit.id);
  return `
  <div class="content previewBg">
    <div class="toprow"><span class="date">${prettyDate(state.today)}</span></div>
    <h1 class="h1">Today</h1>
    <p class="lede"><span data-greeting>${greeting(new Date().getHours())}</span>. A little, every day.</p>
    <div class="hero2"><img class="heroImg" src="assets/photos/hero_sunrise.jpg" alt=""><div class="hcontent"></div></div>
    <div class="ghostcard"></div><div class="ghostcard2"></div>
  </div>
  ${reminderSheet({ habit, stats, cue: habit.reminder === 'workout' ? 'workout' : 'meal' })}`;
}

/* ------------------------------------------------------------------ 04 Diet */
export function mealNotice(state, draft) {
  const { previous, projected } = mealPreview(state, draft.mealType, draft.calories);
  const preview = projected > DAILY_KCAL && draft.calories.trim() !== '' && projected !== todayCalories(state)
    ? `<div class="warnbar">This meal would put you ${fmt(projected - DAILY_KCAL)} kcal over your daily target.</div>`
    : '';
  const editing = previous ? `Today’s ${previous.type} is already logged. You can replace it.` : '';
  return `${editing ? `<div class="helper">${editing}</div>` : ''}${preview}`;
}

export function dietScreen({ state, ui }) {
  const { date, editable } = diaryDay(state, ui);
  const { meals, total } = dayMeals(state, date);
  const pct = Math.min(100, total / DAILY_KCAL * 100);
  const rows = meals.map(m => `
    <div class="meal"><span class="mpill ${m.type === 'breakfast' ? 'mb' : m.type === 'lunch' ? 'ml' : 'md'}">${M_LABEL[m.type].toUpperCase()}</span>
      <span class="mname">${esc(m.name)}</span>
      <span class="mcal">${m.calories === null ? '<span aria-label="Calories not entered">—</span>' : fmt(m.calories) + ' kcal'}</span>
      ${editable ? button({ label: 'Edit', variant: 'meal-edit', action: 'edit-meal', data: { type: m.type }, ariaLabel: 'Edit ' + m.type }) : ''}
    </div>`).join('');
  const missing = meals.filter(m => m.calories === null).length;
  const status = total > DAILY_KCAL ? 'Over target' : total === DAILY_KCAL ? 'Target reached'
    : editable ? `${fmt(DAILY_KCAL - total)} kcal left`
    : !meals.length ? 'No entries' : missing ? 'Partial total' : 'Below target';

  return `
  <div class="content entry-screen diet-screen">
    ${diaryHeader('Diet', date, state.today)}
    ${editable ? pendingBanners(state, ui) + pendingUndoBanners(state, ui) : ''}

    <div class="calcard" aria-live="polite">
      <div class="kicker" style="color:#BBD2C1">${editable ? 'CALORIES TODAY' : 'CALORIES LOGGED'}</div>
      <div class="calrow"><b>${fmt(total)}</b><span>/ ${fmt(DAILY_KCAL)} kcal</span></div>
      <div class="calbar"><i style="width:${pct}%"></i></div>
      <div class="calfoot"><span>${missing ? `${missing} without calories` : 'Daily target'}</span><b>${status}</b></div>
    </div>
    ${total > DAILY_KCAL ? `<div class="warnbar" role="status">Saved meals are ${fmt(total - DAILY_KCAL)} kcal over your daily target.</div>` : ''}

    <div class="sechead"><h2>Meals</h2><span class="helper">${meals.length} logged</span></div>
    <div class="meal-log">${rows || (editable ? '<div class="helper">No meals logged today. Add your first meal below.</div>' : diaryEmpty('diet'))}</div>
    ${editable ? mealForm(state, ui) : ''}
    ${tabBar('diet')}
  </div>`;
}

function mealForm(state, ui) {
  const f = ui.forms.meal;
  const seg = Object.entries(M_LABEL).map(([v, label]) =>
    `<label><input type="radio" name="mealType" value="${v}" ${f.mealType === v ? 'checked' : ''}><span>${label}</span></label>`).join('');
  return `
    <form class="formcard entry-form" data-entry="meal" novalidate>
      <h3>Log a meal</h3>
      <div class="seg" id="mealType" role="radiogroup" aria-label="Meal type" ${invalidAttr(ui, 'mealType')}>${seg}</div>
      ${issue(ui, 'mealType')}
      <label class="fieldlab" for="foodName">Food name</label>
      <input class="inp" id="foodName" data-bind="meal.foodName" value="${esc(f.foodName)}" placeholder="e.g. Porridge" autocomplete="off" required ${invalidAttr(ui, 'foodName')}>
      ${issue(ui, 'foodName')}
      <label class="fieldlab" for="calories">Calories (kcal) <span>(optional)</span></label>
      <input class="inp" id="calories" data-bind="meal.calories" value="${esc(f.calories)}" placeholder="e.g. 350" inputmode="decimal" autocomplete="off" ${invalidAttr(ui, 'calories')}>
      ${issue(ui, 'calories')}
      <div class="helper">Leave blank to exclude this meal from the total.</div>
      <div data-meal-notice aria-live="polite">${mealNotice(state, f)}</div>
      <div data-entry-actions>${entryActions('meal', ui.request)}</div>
    </form>`;
}

/* ------------------------------------------------------------------ 05 Training */
export function trainingScreen({ state, ui }) {
  const { date, editable } = diaryDay(state, ui);
  const list = state.workouts.filter(w => w.date === date);
  const minutes = list.reduce((sum, w) => w.status === 'completed' ? sum + Number(w.actual) : sum, 0);
  // Today's records are editable in place, always reusing the record ID.
  // Planned → Log actual (first completion). Completed → Edit actual (no prompt).
  const cards = list.map((w) => {
    let actions = '';
    if (editable && w.status === 'planned') {
      actions = button({ label: 'Log actual', variant: 'day-return', action: 'complete-workout',
        data: { id: w.id }, ariaLabel: `Log actual minutes for ${w.name}` });
    } else if (editable && w.status === 'completed') {
      actions = button({ label: 'Edit actual', variant: 'day-return', action: 'edit-workout',
        data: { id: w.id }, ariaLabel: `Edit actual minutes for ${w.name}` });
    }
    return activityCard(w, actions);
  }).join('');
  const empty = editable
    ? '<div class="helper">No activity logged today yet.</div>'
    : diaryEmpty('training');
  return `
  <div class="content entry-screen training-screen">
    ${diaryHeader('Training', date, state.today)}
    ${editable ? pendingBanners(state, ui) + pendingUndoBanners(state, ui) : ''}
    <div class="sechead">
      <h2>Workouts</h2><span class="helper">${list.length} logged · ${minutes} min completed</span>
    </div>
    <div class="workout-log">${cards || empty}</div>
    ${editable ? workoutForm(ui, list.length) : ''}
    ${tabBar('training')}
  </div>`;
}

function workoutForm(ui, count) {
  const f = ui.forms.workout;
  const editing = !!ui.workoutEditId;
  const seg = [['aerobic', 'Aerobic'], ['anaerobic', 'Anaerobic']].map(([v, l]) =>
    `<label><input type="radio" name="activityType" value="${v}" ${f.activityType === v ? 'checked' : ''}><span>${l}</span></label>`).join('');
  return `
    <div class="formcard" style="margin-top:12px">
      <div class="edithead">
        <h3>${editing ? 'Edit completed workout' : count ? 'Add an activity' : 'Log an activity'}</h3>
        ${editing ? button({ label: 'Cancel editing', variant: 'day-return', action: 'cancel-workout-edit' }) : ''}
      </div>
      ${editing ? '<p class="helper editnote">Editing the existing record. Saving updates this workout and does not trigger another reminder.</p>' : ''}
      <div class="seg pine">${seg}</div>
      <label class="fieldlab" for="activityName">ACTIVITY NAME</label>
      <input class="inp" id="activityName" data-bind="workout.name" value="${esc(f.name)}" placeholder="e.g. Riverside run" autocomplete="off">
      <div class="two">
        <div><label class="fieldlab" for="plannedMin">PLANNED (MIN)</label>
          <input class="inp" id="plannedMin" data-bind="workout.planned" value="${esc(f.planned)}" placeholder="e.g. 30" inputmode="numeric"></div>
        <div><label class="fieldlab" for="actualMin">ACTUAL (MIN)</label>
          <input class="inp" id="actualMin" data-bind="workout.actual" value="${esc(f.actual)}" placeholder="e.g. 20" inputmode="numeric"></div>
      </div>
      ${ui.formError ? fieldError(ui.formError.msg) : ''}
      ${button({ label: editing ? 'Save changes' : 'Save activity', variant: 'savebtn', action: 'save-workout' })}
    </div>

    <div class="warnbar">${icon('clock')}<div><b>Skip this workout?</b> If you enter 0 minutes we ask first.</div></div>`;
}

/* ------------------------------------------------------------------ 06 States */
export function statesScreen({ state, ui }) {
  return `
  <div class="content">
    <div class="toprow"><span class="date">UI STATES · SPRINT 2</span></div>
    <h1 class="sectitle">Every state<br>has words.</h1>
    <p class="secsub">Colour is only the second signal. All copy in English.</p>

    <div class="statecard">
      <span class="stname">EMPTY</span>
      <div class="stbody">No habits yet.<small>Start with one small thing you can repeat.</small></div>
      ${button({ label: '+ New habit', variant: 'stbtn', action: 'nav', data: { to: 'new-habit' } })}
    </div>
    <div class="statecard loading">
      <span class="stname">LOADING</span><span class="sdot"></span>
      <div class="stbody">Saving your check-in…<small>Check in is disabled while saving.</small></div>
    </div>
    <div class="statecard success">
      <span class="stname">SUCCESS</span>
      <div class="stbody">Checked in. Drink Water is 1 of 3.<small>Week and month update after the save.</small></div>
      <span class="stbtn ghost">Undo</span>
    </div>
    <div class="statecard warning">
      <span class="stname">WARNING</span>
      <div class="stbody">Skip this workout?<small>You entered 0 minutes. Save as skipped?</small></div>
      <span class="stbtn">Skip</span>
    </div>
    <div class="statecard error">
      <span class="stname">ERROR</span>
      <div class="stbody">Couldn’t save your check-in.<small>You’re still at 1 of 3. Your input is safe.</small></div>
      <span class="stbtn">Retry</span>
    </div>

    <div class="aftundo">
      <div class="kicker" style="color:#BBD2C1">AFTER AN UNDO</div>
      <div style="font-size:13px;line-height:1.35;margin-top:4px">Undo removes today’s <b>latest</b> check-in. At 0 it is off; below target, the next qualifying activity can prompt again.</div>
    </div>

    <div class="democtl">
      <div class="democtl-row"><b>Demo controls</b><span>localStorage</span></div>
      <label class="democtl-check"><input type="checkbox" data-action="toggle-fail" ${state.debug && state.debug.failNextCheckIn ? 'checked' : ''}> Next check-in fails (to see Retry)</label>
      <button type="button" class="democtl-btn" data-action="reset-demo">Reset sample data</button>
    </div>
    <div style="margin-top:auto;padding-bottom:14px;font-size:10px;letter-spacing:.1em;color:#7C8D82;font-weight:700">CHECK-IN → SAVE → RECHECK: THE SAME RULES EVERYWHERE</div>
  </div>`;
}

export function screenFor(route, ctx) {
  switch (route) {
    case 'new-habit': return newHabitScreen(ctx);
    case 'reminder': return reminderPreviewScreen(ctx);
    case 'diet': return dietScreen(ctx);
    case 'training': return trainingScreen(ctx);
    case 'states': return statesScreen(ctx);
    case 'progress': return progressScreen(ctx);
    case 'history': return historyScreen(ctx);
    default: return todayScreen(ctx);
  }
}
