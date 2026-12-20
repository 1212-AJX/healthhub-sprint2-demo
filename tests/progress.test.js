import { progressPeriod, progressScreen } from '../src/progress.js';

export function runProgressTests() {
  const results = [];
  const eq = (name, actual, expected) => results.push({ name, actual, expected, pass: actual === expected });
  const month = date => progressPeriod('2026-12-19', { date, mode: 'month' });
  const week = date => progressPeriod('2026-12-19', { date, mode: 'week' });

  eq('Progress starts at the local day', progressPeriod('2026-12-19').date, '2026-12-19');
  eq('A Sunday belongs to the preceding Monday', week('2026-01-04').days[0], '2025-12-29');
  eq('Cross-year week labels include both years', week('2026-01-01').label, '29 Dec 2025 – 4 Jan 2026');
  eq('A cross-month week ends on Sunday', week('2026-12-01').days.at(-1), '2026-12-06');
  eq('Previous week preserves the weekday', week('2026-01-05').previous, '2025-12-29');
  eq('Next week stops at today', week('2026-12-13').next, '2026-12-19');
  eq('This week has no next week', week('2026-12-14').next, null);
  eq('Leap February contains 29 days', month('2024-02-01').days.length, 29);
  eq('March 31 navigates back to the end of February', month('2026-03-31').previous, '2026-02-28');
  eq('January 31 navigates forward to leap day', month('2024-01-31').next, '2024-02-29');
  eq('January navigates back into the previous year', month('2026-01-02').previous, '2025-12-02');
  eq('A month starting on Sunday starts in the final column', month('2026-11-01').offset, 6);
  eq('This month has no next month', month('2026-12-01').next, null);
  eq('A future date falls back to today', month('2027-01-01').date, '2026-12-19');

  const checks = (localDate, count) => Array.from({ length: count }, () => ({ habitId: 'h', localDate }));
  const state = {
    today: '2026-12-19',
    habits: [{ id: 'h', name: 'Drink <Water>', dailyTarget: 3 }],
    checkIns: [
      ...checks('2026-11-30', 3), ...checks('2026-12-02', 3), ...checks('2026-12-17', 4),
      ...checks('2026-12-19', 2), ...checks('2026-12-20', 3),
      { habitId: 'other', localDate: '2026-12-19' },
    ],
  };
  const render = (mode, date) => progressScreen({ state, ui: { progress: { mode, date } } });
  const current = render('week');
  eq('Week shows seven interactive bars', current.match(/data-action="progress-day"/g).length, 7);
  eq('The future bar stays disabled', /data-date="2026-12-20"[^>]+disabled/.test(current), true);
  eq('Only the selected habit contributes to its count', current.includes('<b>2/3</b>'), true);
  eq('Four check-ins count once, future dates count zero', current.includes('<b>1</b> day on target'), true);
  const december = render('month', '2026-12-17');
  eq('December shows all 31 days', december.match(/data-action="progress-day"/g).length, 31);
  eq('Month includes earlier weeks, excludes November', december.includes('<b>2</b> days on target'), true);
  eq('Selected day can exceed the target', december.includes('<b>4/3</b>'), true);
  eq('History opens on the selected day', december.includes('data-action="habit-detail" data-habit="h" data-date="2026-12-17"'), true);
  eq('Habit name is escaped inside the chart', december.includes('Drink <Water>'), false);
  eq('A previous month exposes its own target days', render('month', '2026-11-15').includes('<b>1</b> day on target'), true);
  eq('An empty account offers habit creation', progressScreen({ state: { ...state, habits: [] } }).includes('data-to="new-habit"'), true);

  const failed = results.filter(r => !r.pass);
  return { total: results.length, passed: results.length - failed.length, failed, results };
}
