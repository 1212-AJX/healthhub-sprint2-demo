import { createMockStore, seedState, dateKey, isDayKey, addDays, todayCalories, habitStats } from '../src/store.js';
import { historyFor, historyScreen, monthStep, greeting } from '../src/habit-history.js';
import { habitCard, progressSegments } from '../src/components.js';

export function runHistoryTests() {
  const results = [];
  const eq = (name, actual, expected) =>
    results.push({ name, actual, expected, pass: Object.is(actual, expected) });
  const data = seedState();
  const water = key => historyFor(data, 'h-water', key);
  const current = water();
  eq('The calendar opens on today', current.date, data.today);
  eq('Two check-ins for the selected date', current.records.length, 2);
  eq('Only water times are shown', current.records.map(r => r.time).join(' '), '08:15 12:30');
  eq('December starts on Tuesday, counting from Monday', current.offset, 1);
  eq('Full December grid', current.days.length, 31);
  eq('Partial when below goal', current.status(data.today), 'partial');
  eq('Days meeting target', current.status('2026-12-18'), 'met');
  eq('No entries', current.status('2026-12-14'), 'empty');
  eq('Dates before creation', current.status('2026-11-30'), 'before');
  eq('Future dates unavailable', current.status('2026-12-20'), 'future');
  eq('Future selection falls back to today', water('2026-12-29').date, data.today);
  eq('Bad date selection falls back to today', water('2026-02-30').date, data.today);
  eq('No future month', current.next, null);
  eq('Calendar opens previous month', current.previous, '2026-11-19');
  eq('Leap month clamps day to 29', monthStep('2024-03-31', -1, data.today), '2024-02-29');
  eq('January switches to previous year', monthStep('2026-01-13', -1, data.today), '2025-12-13');
  eq('Return to current month cannot pass today', monthStep('2026-11-30', 1, data.today), data.today);
  eq('29 Feb leap year valid', isDayKey('2024-02-29'), true);
  eq('29 Feb common year invalid', isDayKey('2026-02-29'), false);
  eq('Invalid diary date rejected', isDayKey('2026-04-31'), false);
  eq('ISO local day', dateKey(new Date(2026, 2, 1, 0, 1)), '2026-03-01');
  eq('Calendar week count matches Today', current.week, habitStats(data, 'h-water').weekDays);
  eq('Calendar month count matches Today', current.month, habitStats(data, 'h-water').monthDays);
  eq('Historical week uses its own dates', water('2026-12-08').week, 3);
  eq('Selecting an earlier month counts that month', water('2026-11-19').month, 0);
  const markup = date => historyScreen({ state: data, ui: { history: { id: 'h-water', date } } });
  eq('Past date hides check-in', markup('2026-12-18').includes('data-action="checkin"'), false);
  eq('Past date hides undo', markup('2026-12-18').includes('data-action="undo"'), false);
  eq('Today allows check-in', markup(data.today).includes('data-action="checkin"'), true);
  eq('Today allows undo', markup(data.today).includes('data-action="undo"'), true);
  const card = canUndo => habitCard({
    habit: current.habit, stats: { count: canUndo ? 2 : 0, weekDays: 3, monthDays: 10 }, canUndo,
  });
  eq('Home puts Check in before plain Undo', /Check in<\/button>\s*<button[^>]*data-action="undo"[^>]*>Undo<\/button>/.test(card(true)), true);
  eq('Home disables Undo at zero', /data-action="undo"[^>]* disabled>Undo/.test(card(false)), true);
  eq('Water history uses the water ribbon', markup(data.today).includes('assets/habit-water.png'), true);
  eq('Empty day dims the entire ribbon', markup('2026-12-14').includes('--progress:0%'), true);
  eq('Completed day lights the full ribbon', markup('2026-12-18').includes('--progress:100%'), true);
  const stretch = historyScreen({ state: data, ui: { history: { id: 'h-stretch', from: 'progress' } } });
  eq('Stretch uses its own ribbon', stretch.includes('assets/habit-stretch.png'), true);
  eq('Back respects the entry from Progress', stretch.includes('aria-label="Back to Progress"'), true);
  const extra = historyScreen({
    state: { ...data, habits: [{ ...current.habit, dailyTarget: 1 }] },
    ui: { history: { id: 'h-water' } },
  });
  eq('Above goal the graphic stops at a full turn', extra.includes('--progress:100%'), true);
  eq('Above goal the displayed count stays exact', extra.includes('<b>2</b><span>/</span>1'), true);
  eq('History can render arbitrary habit names safely', historyScreen({
    state: { ...data, habits: [{id:'h', name:'<Tea>', dailyTarget: 4}] },
    ui: { history: { id:'h' } },
  }).includes('&lt;Tea&gt;'), true);
  eq('Large targets do not fill early', (progressSegments(12, 24).match(/class="on"/g) || []).length, 6);
  eq('Morning greeting', greeting(11), 'Good morning');
  eq('Midday greeting', greeting(12), 'Good afternoon');
  eq('Evening greeting', greeting(18), 'Good evening');

  // No writes go to browser storage in this suite.
  let now = '2027-01-31';
  const storage = {
    data: null, blocked: false,
    getItem() { return this.data; },
    setItem(k, v) { if (this.blocked) throw new Error('Write blocked'); this.data = v; },
  };
  const open = () => createMockStore({ today: () => now, storage });
  let store = open();
  const stats = () => habitStats(store.getState(), 'h-water');
  const attempt = { operationId: 'op1', habitId: 'h-water', localDate: now };
  eq('Sample dates align with device local day', store.getState().today, now);
  eq('Initial history has no future records', store.getState().checkIns.some(c => c.localDate > now), false);
  store.setDebug({failNextCheckIn:true});
  eq('Failure before midnight', store.checkIn(attempt).ok, false);
  now = addDays(now, 1);
  eq('Day rollover observed once', store.refreshDay(), true);
  eq('Stable within the same day', store.refreshDay(), false);
  eq('New date starts at zero', stats().count, 0);
  eq('Monday resets week', stats().weekDays, 0);
  eq('First of month resets month', stats().monthDays, 0);
  eq('Meals do not carry over', todayCalories(store.getState()), 0);
  eq('Only the retry can target a past date', store.checkIn({ ...attempt, operationId: 'manual' }).ok, false);
  const retry = store.checkIn(attempt);
  eq('Midnight retry writes to original day', retry.record.localDate, '2027-01-31');
  eq('Midnight retry cannot count toward new day', stats().count, 0);
  eq('Midnight retry replay recognised', store.checkIn(attempt).duplicate, true);
  eq('Replayed operation is counted once', historyFor(store.getState(), 'h-water', '2027-01-31').records.length, 3);
  eq('Past check-in cannot be undone', store.undoById(retry.record.id).ok, false);
  store = open();
  eq('New day persists after reopening', stats().count, 0);
  eq('Reopening keeps previous meals', store.getState().meals.filter(m => m.date === '2027-01-31').length, 2);
  const op = {habitId:'h-water', operationId:'today', localDate:now};
  storage.blocked = true;
  eq('Device write failure is visible', store.checkIn(op).ok, false);
  eq('No false progress after write failure', stats().count, 0);
  storage.blocked = false;
  eq('Retry saves after device storage recovery', store.checkIn(op).ok, true);
  storage.blocked = true;
  eq('Failed undo leaves the record in place', store.undoLast('h-water').ok, false);
  eq('Failed undo leaves daily count unchanged', stats().count, 1);
  storage.blocked = false;
  now = '2027-02-02';
  store = open();
  eq('Reopen on a later date uses local clock', store.getState().today, now);
  eq('Two-day-old check-ins are retained', historyFor(store.getState(), 'h-water', '2027-01-31').records.length, 3);
  eq('No new samples after reopening', stats().count, 0);
  eq('Static examples are pinned', createMockStore({ today:'2026-12-19', storage:{getItem:()=>null} }).getState().today, '2026-12-19');
  const failed = results.filter(r => !r.pass);
  return { total: results.length, passed: results.length - failed.length, failed, results };
}
