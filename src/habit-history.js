import { addDays, dateKey, isDayKey, parseDateKey, weekKeys } from './store.js';
import { button, errorBanner, esc, icon } from './components.js';
import { pendingFor, pendingMessage } from './pending-checkins.js';
import { pendingUndoBanners } from './pending-undos.js';

const dayLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });

export function greeting(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function monthStep(key, step, today) {
  const d = parseDateKey(key);
  const last = new Date(d.getFullYear(), d.getMonth() + step + 1, 0);
  last.setDate(Math.min(d.getDate(), last.getDate()));
  const next = dateKey(last);
  return next > today ? today : next;
}

// Index one habit only. Day totals come from saved records, including undo.
export function historyFor(state, id, selected) {
  const habit = state.habits.find(h => h.id === id);
  if (!habit) return null;
  const date = isDayKey(selected) && selected <= state.today ? selected : state.today;
  const checks = new Map();
  let first = habit.createdAt || state.today;
  for (const record of state.checkIns) {
    if (record.habitId !== id || record.localDate > state.today) continue;
    const key = record.localDate;
    if (!checks.has(key)) checks.set(key, []);
    checks.get(key).push(record);
    if (key < first) first = key;  // Older demo records may predate their sample habit.
  }
  const anchor = parseDateKey(date);
  const start = date.slice(0, 8) + '01';
  const size = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: size }, (_, i) => addDays(start, i));
  const count = key => checks.get(key)?.length ?? 0;
  const met = key => count(key) >= habit.dailyTarget;
  const status = key => key > state.today ? 'future' : key < first ? 'before'
    : met(key) ? 'met' : count(key) ? 'partial' : 'empty';
  const records = (checks.get(date) ?? []).slice().sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  return {
    habit, date, days, records, count, status,
    label: monthLabel.format(anchor),
    offset: (parseDateKey(start).getDay() + 6) % 7,
    week: weekKeys(date).filter(met).length,
    month: days.filter(met).length,
    previous: monthStep(date, -1, state.today),
    next: days.at(-1) >= state.today ? null : monthStep(date, 1, state.today),
  };
}

const labels = { met: 'Goal met', partial: 'In progress', empty: 'No check-ins',
  before: 'Before the habit started', future: 'Future date' };

function calendar(history, today) {
  const { date, count, status, days, offset, previous, next, label, habit } = history;
  const shift = (day, direction, glyph) => button({ label: icon(glyph), variant: 'hist-step',
    action: 'history-month', data: { date: day }, disabled: !day, ariaLabel: direction + ' month' });
  const cells = days.map((key, index) => {
    const type = status(key);
    const detail = type === 'future' || type === 'before' ? labels[type]
      : `${count(key)} of ${habit.dailyTarget} check-ins, ${labels[type]}`;
    return `<button type="button" data-action="history-day" data-date="${key}" class="hist-day hist-${type}"
        aria-pressed="${key === date}" ${key === today ? 'aria-current="date"' : ''}
        aria-label="${dayLabel.format(parseDateKey(key))} ${key.slice(0, 4)}, ${detail}"
        ${index === 0 ? `style="grid-column:${offset + 1}"` : ''} ${key > today ? 'disabled' : ''}>
        <span>${index + 1}${type === 'met' ? icon('check') : ''}</span>
      </button>`;
  }).join('');
  return `<section class="hist-calendar" aria-label="Monthly calendar">
    <div class="hist-month">
      ${shift(previous, 'Previous', 'back')}
      <h2 aria-live="polite">${label}</h2>
      ${shift(next, 'Next', 'chev')}
    </div>
    <div class="hist-grid" role="group" aria-label="Choose a day">
      ${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => `<span aria-hidden="true">${d}</span>`).join('')}
      ${cells}
    </div>
    <div class="hist-key">
      <span><i class="met">${icon('check')}</i>Met</span>
      <span><i class="partial"></i>Partial</span>
      <span><i class="empty"></i>No check-ins</span>
    </div>
  </section>`;
}

// The artwork contains no text. The selected day's saved records drive both
// the visible fraction and the length of the illuminated ribbon.
function dayProgress(habit, n, description) {
  const target = habit.dailyTarget;
  const percent = Math.min(100, n * 100 / target);
  const art = habit.icon === 'drop' ? 'water' : habit.icon === 'stretch' ? 'stretch' : null;
  const digits = String(n).length + String(target).length;
  if (art && digits <= 5) {
    return `<div class="hist-ribbon ${art}" style="--progress:${percent}%">
      <img src="assets/habit-${art}.png" alt="" width="200" height="200">
      <div class="hist-readout${digits > 3 ? ' compact' : ''}">
        <div class="hist-fraction"><b>${n}</b><span>/</span>${target}</div>
        <strong>${description}</strong>
      </div>
    </div>`;
  }
  // The split layout gives custom habits and very large targets room to wrap.
  return `<div class="hist-summary">
    <div><div class="hist-score"><b>${n}</b> / ${target}</div>
      <strong>${description}</strong>
    </div>
    <div class="hist-ring" aria-hidden="true">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" pathLength="100" />
        <circle cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="${percent} 100" /></svg>
      ${icon(art ? habit.icon : 'spark')}
    </div>
  </div>`;
}

export function historyScreen({ state, ui }) {
  const h = historyFor(state, ui.history?.id, ui.history?.date);
  const back = button({ label: icon('back') + 'Back', variant: 'hist-back', action: 'history-back',
    ariaLabel: ui.history?.from === 'progress' ? 'Back to Progress' : 'Back to Today' });
  if (!h) return `<div class="content hist-screen">${back}<p>Habit unavailable.</p></div>`;
  const { habit, date, records, status, week, month } = h;
  const current = date === state.today;
  const type = status(date);
  const target = habit.dailyTarget;
  const n = records.length;
  const pending = current ? pendingFor(ui, habit.id) : null;
  const busy = !!ui.checkinBusy;
  const saving = ui.checkinBusy?.habitId === habit.id;
  const stamp = dayLabel.format(parseDateKey(date));
  const times = records.map(r => `<li>${icon('clock')}<time>${esc(r.time || 'Time unknown')}</time></li>`).join('');
  const description = type === 'met' ? 'Goal met' : type === 'before' ? 'Not started yet'
    : current ? `${target - n} left today` : 'Below target';
  const stat = (amount, period) => `<span><b>${amount}</b> goal ${amount === 1 ? 'day' : 'days'} ${period}</span>`;
  return `<div class="content hist-screen">
    <header class="hist-header">${back}<span class="date">HABIT HISTORY</span>
      ${button({label: 'Today', variant: 'hist-today', action: 'history-day',
        data: {date: state.today}, disabled: current, ariaLabel: 'Jump to today'})}
    </header>
    <section aria-label="Selected day" aria-live="polite">
      <div class="hist-heading">
        <h1 class="h1">${esc(habit.name)}</h1>
        <time datetime="${date}">${current ? 'Today · ' : ''}${stamp}</time>
      </div>
      ${pending ? errorBanner({ text: pendingMessage(habit.name, pending, state.today), retry: true, habit: habit.id, busy, retrying: saving }) : ''}
      ${pendingUndoBanners(state, ui)}
      ${dayProgress(habit, n, description)}
    </section>
    ${calendar(h, state.today)}
    <div class="hist-meta">${stat(week, current ? 'this week' : 'that week') }
      ${stat(month, current ? 'this month' : 'that month')}</div>
    <section class="hist-log" aria-live="polite">
      <h2>${current ? 'Today’s check-ins' : stamp + ' · Check-ins'}</h2>
      ${times ? `<ul>${times}</ul>` : `<p>${type === 'before' ? 'This habit started later.' :
        current ? 'No check-ins yet.' : 'No check-ins on this day.'}</p>`}
    </section>
    ${current ? `<div class="hist-actions"${saving ? ' aria-busy="true"' : ''}>
      ${button({ label: 'Undo', variant: 'hist-undo', action: 'undo', data: {habit:habit.id},
          disabled: !n || busy, ariaLabel:'Undo the latest check-in today' })}
      ${button({ label: icon('plus') + (saving ? 'Saving…' : 'Check in'), variant: 'primary', action: 'checkin', data: {habit:habit.id}, disabled: busy })}
    </div>` : '<p class="hist-readonly">Past days are read-only.</p>'}
  </div>`;
}
