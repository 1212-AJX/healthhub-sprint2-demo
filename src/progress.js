// Progress reads the same local calendar days as Today and habit history.
import { addDays, dateKey, parseDateKey, weekKeys } from './store.js';
import { button, esc, icon, tabBar } from './components.js';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short' });

function monthLength(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function weekLabel(days) {
  const start = parseDateKey(days[0]);
  const end = parseDateKey(days[6]);
  const month = start.getMonth() === end.getMonth() ? '' : ' ' + shortMonth.format(start);
  const year = start.getFullYear() === end.getFullYear() ? '' : ' ' + start.getFullYear();
  return `${start.getDate()}${month}${year} – ${end.getDate()} ${shortMonth.format(end)} ${end.getFullYear()}`;
}

// Keep the selected weekday or day of month where possible. Clamp at the
// last day of shorter months and at today when returning to the present.
export function progressPeriod(today, selection) {
  const mode = selection?.mode === 'month' ? 'month' : 'week';
  const date = selection?.date && selection.date <= today ? selection.date : today;
  const anchor = parseDateKey(date);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const days = mode === 'week' ? weekKeys(date)
    : Array.from({ length: monthLength(year, month) }, (_, i) => dateKey(new Date(year, month, i + 1)));
  const jump = step => {
    if (mode === 'week') return addDays(date, step * 7);
    const day = Math.min(anchor.getDate(), monthLength(year, month + step));
    return dateKey(new Date(year, month + step, day));
  };
  const next = jump(1);
  return {
    mode, date, days, previous: jump(-1),
    next: days.at(-1) >= today ? null : next > today ? today : next,
    label: mode === 'month' ? monthLabel.format(anchor) : weekLabel(days),
    offset: (parseDateKey(days[0]).getDay() + 6) % 7,
  };
}

function controls(period, today) {
  const { mode, date, previous, next, label } = period;
  const tab = (key, text) => `<button type="button" data-action="progress-period"
    data-mode="${key}" data-date="${date}" aria-pressed="${key === mode}">${text}</button>`;
  return `
    <div class="pg-heading">
      <h1 class="h1">Progress</h1>
      ${button({ label: 'Today', variant: 'pg-today', action: 'progress-period',
        data: { mode, date: today }, disabled: date === today, ariaLabel: 'Jump to today' })}
    </div>
    <div class="pg-mode" role="group" aria-label="View by">
      ${tab('week', 'Week')}${tab('month', 'Month')}
    </div>
    <div class="pg-period">
      ${button({ label: icon('back'), variant: 'roundbtn', action: 'progress-period',
        data: { mode, date: previous }, ariaLabel: 'Previous ' + mode })}
      <strong aria-live="polite">${label}</strong>
      ${button({ label: icon('chev'), variant: 'roundbtn', action: 'progress-period',
        data: { mode, date: next }, disabled: !next, ariaLabel: 'Next ' + mode })}
    </div>`;
}

function dayBar(habit, day, count, selected, today, offset) {
  const future = day > today;
  const hit = count >= habit.dailyTarget;
  const height = Math.min(100, count * 100 / habit.dailyTarget);
  const status = future ? 'future date' : `${count} of ${habit.dailyTarget} check-ins${hit ? ', goal met' : ''}`;
  const label = `${habit.name}, ${dayLabel.format(parseDateKey(day))}, ${day.slice(0, 4)}, ${status}`;
  return `<button class="pg-day${hit ? ' pg-met' : ''}" type="button"
      data-action="progress-day" data-date="${day}" data-habit="${esc(habit.id)}"
      aria-label="${esc(label)}" aria-pressed="${selected}" ${future ? 'disabled' : ''}
      ${day === today ? 'aria-current="date"' : ''} ${offset ? `style="grid-column:${offset + 1}"` : ''}>
      <span class="pg-track">${count ? `<i style="height:${height}%"></i>` : ''}${hit ? icon('check') : ''}</span>
      <span class="pg-number">${Number(day.slice(8))}</span>
    </button>`;
}

function progressCard(habit, counts, period, today) {
  const { date, days, mode, offset } = period;
  const goalDays = Array.from(counts.values()).filter(n => n >= habit.dailyTarget).length;
  const count = counts.get(date) || 0;
  const { name, id, dailyTarget } = habit;
  const glyph = habit.icon === 'drop' ? 'drop' : habit.icon === 'stretch' ? 'stretch' : 'spark';
  const tone = glyph === 'drop' ? 'water' : glyph;
  const chart = days.map((day, i) =>
    dayBar(habit, day, counts.get(day) || 0, day === date, today, i ? 0 : offset)).join('');
  return `
    <article class="progcard pg-${mode}" aria-label="${esc(name)} progress">
      <div class="pg-habit">
        <button type="button" data-action="habit-detail" data-habit="${esc(id)}" data-date="${date}"
          aria-label="View ${esc(name)} history">
          <span class="hico2 ${tone}">${icon(glyph)}</span>
          <span class="hname2">${esc(name)}</span>${icon('chev')}
        </button>
        <span class="pg-total"><b>${goalDays}</b> ${goalDays === 1 ? 'day' : 'days'} on target</span>
      </div>
      <div class="pg-chart" role="group" aria-label="${esc(name)} daily check-ins">
        ${weekdays.map(d => `<span aria-hidden="true">${d}</span>`).join('')}
        ${chart}
      </div>
      <div class="pg-readout" aria-live="polite" aria-atomic="true">
        <time datetime="${date}">${date === today ? 'Today' : dayLabel.format(parseDateKey(date))}</time>
        <span><b>${count}/${dailyTarget}</b> check-ins</span>
        ${count >= dailyTarget ? `<span class="pg-goal">${icon('check')} Goal met</span>` : ''}
      </div>
    </article>`;
}

export function progressScreen({ state, ui = {} }) {
  const period = progressPeriod(state.today, ui.progress);
  const counts = new Map(state.habits.map(habit => [habit.id, new Map()]));
  // Index the selected period once, even when many habits share a day.
  const end = period.days.at(-1);
  for (const { habitId, localDate } of state.checkIns) {
    if (localDate < period.days[0] || localDate > end || localDate > state.today) continue;
    const days = counts.get(habitId);
    if (days) days.set(localDate, (days.get(localDate) || 0) + 1);
  }
  const cards = state.habits.map(h => progressCard(h, counts.get(h.id), period, state.today)).join('');
  return `<div class="content progress-screen">
    ${controls(period, state.today)}
    ${cards ? `<p class="pg-hint">Select a day to see your check-ins.</p>${cards}`
      : `<div class="emptycard"><div class="emptytitle">No habits yet</div>
        <div class="emptysub">Create a habit to see your progress here.</div>
        ${button({ label: '+ New habit', variant: 'check', action: 'nav', data: { to: 'new-habit' } })}</div>`}
    ${tabBar('progress')}
  </div>`;
}
