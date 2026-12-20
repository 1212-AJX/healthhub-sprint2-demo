import { addDays, parseDateKey, isDayKey } from './store.js';
import { button, esc, icon } from './components.js';
import { sumCalories, MEAL_TYPES } from './form-rules.js';

// The date being viewed is independent of the date used to write new records.
export function diaryDay(state, ui) {
  const date = isDayKey(ui.logDate) && ui.logDate <= state.today ? ui.logDate : state.today;
  return { date, editable: date === state.today };
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});

const calendar = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
  <rect x="3" y="5" width="18" height="16" rx="4"/>
  <path d="M7.5 3v4m9-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>
</svg>`;

export function diaryHeader(title, date, today) {
  const current = date === today;
  const changeDay = (label, control, target, disabled = false) => button({
    action: 'log-date', variant: 'day-shift', data: { date: target },
    label: icon(control), ariaLabel: label, disabled,
  });
  return `<header class="diary-title">
    ${button({ label: icon('back'), variant: 'roundbtn', action: 'nav',
      data: { to: 'today' }, ariaLabel: 'Back to Today' })}
    <h1 class="h1">${title}</h1>
    ${current ? '<span class="date">TODAY</span>' : button({
      label: 'Today' + icon('chev'), variant: 'day-return', action: 'log-date',
      data: { date: today }, ariaLabel: 'Return to today',
    })}
  </header>
  <div class="day-picker" role="group" aria-label="${title} date">
    ${changeDay('Previous day', 'back', addDays(date, -1))}
    <label class="day-choice">
      ${calendar}
      <time datetime="${date}" aria-live="polite">${dayFormat.format(parseDateKey(date))}</time>
      <input data-log-date type="date" aria-label="Choose date" max="${today}" value="${date}">
    </label>
    ${changeDay('Next day', 'chev', addDays(date, 1), current)}
  </div>`;
}

export function dayMeals(state, date) {
  const meals = state.meals.filter(m => m.date === date)
    .sort((a, b) => MEAL_TYPES.indexOf(a.type) - MEAL_TYPES.indexOf(b.type));
  return { meals, total: sumCalories(meals) };
}

export function diaryEmpty(type) {
  const meals = type === 'diet';
  return `<div class="emptycard diary-empty">
    <div class="emptyart">${icon(meals ? 'bowl' : 'dumbbell')}</div>
    <div class="emptytitle">No ${meals ? 'meals' : 'workouts'} logged</div>
    <div class="emptysub">Choose another date to view your records.</div>
  </div>`;
}

// Only completed sessions with a plan have a meaningful signed difference.
export function activityCard(workout, actions = '') {
  const { name, type, status, planned, actual } = workout;
  const completed = status === 'completed';
  const label = completed ? 'Completed' : status === 'skipped' ? 'Skipped' : 'Planned';
  const diff = completed && Number.isFinite(planned) && Number.isFinite(actual) ? actual - planned : null;
  const metric = (heading, value, signed = false) => {
    const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
    const text = Number.isFinite(value) ? `${sign}${Math.abs(value)} <small>min</small>` : '—';
    return `<div><dt>${heading}</dt><dd>${text}</dd></div>`;
  };
  return `<article class="trcard diary-workout">
    <div class="trhead">
      <div class="tricon">${icon('dumbbell')}</div>
      <div class="diary-activity">
        <h3 class="trname">${esc(name)}</h3>
        <div class="trsub">${type === 'aerobic' ? 'Aerobic' : 'Anaerobic'}</div>
      </div>
      <span class="diary-status" data-status="${label.toLowerCase()}">${label}</span>
    </div>
    <dl class="diary-metrics">
      ${metric('Planned', planned)}
      ${metric('Actual', actual)}
      ${metric('Difference', diff, true)}
    </dl>
    ${actions ? `<div class="diary-actions">${actions}</div>` : ''}
  </article>`;
}
