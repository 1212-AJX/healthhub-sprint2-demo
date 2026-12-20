// Sprint 2 mock data layer (Jimmy — Home / check-ins / reminders).
// Implements rules.docx v1 (BR01–BR18) as far as the front-end needs it.
// When Lan's storage API arrives, keep this file's exported shape and swap the adapter.

import { checkHabit, checkMeal, sumCalories, REMINDER, MEAL_TYPES } from './form-rules.js';
export { REMINDER, MEAL_TYPES };
export const WORKOUT_TYPES = Object.freeze(['aerobic', 'anaerobic']);
export const SAVE_KIND = Object.freeze({
  meal_added: 'meal_added',
  meal_edited: 'meal_edited',
  workout_planned: 'workout_planned',
  workout_first_completed: 'workout_first_completed',
  workout_skipped: 'workout_skipped',
  workout_edited: 'workout_edited',
});

export const DEMO_TODAY = '2026-12-19'; // Sat 19 Dec 2026 — the date sampled in the v3 board.

/* ------------------------------------------------------------------ *
 *  date helpers — everything is a local date string 'YYYY-MM-DD'
 * ------------------------------------------------------------------ */
const p2 = (n) => String(n).padStart(2, '0');

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function parseDateKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isDayKey(key) {
  return typeof key === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(key)
    && dateKey(parseDateKey(key)) === key;
}

export function addDays(k, n) {
  const d = parseDateKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function startOfWeek(k) {
  const d = parseDateKey(k);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - dow);
  return dateKey(d);
}

export function weekKeys(k) {
  const start = startOfWeek(k);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function isSameMonth(a, b) {
  return a.slice(0, 7) === b.slice(0, 7);
}

export function prettyDate(k) {
  const d = parseDateKey(k);
  const wd = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][d.getDay()];
  const mo = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getMonth()];
  return `${wd} · ${d.getDate()} ${mo}`;
}

export function hhmmNow() {
  const d = new Date();
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

let seq = 0;
export function makeId(prefix = 'id') {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function makeOperationId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `op-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ------------------------------------------------------------------ *
 *  pure selectors (safe to unit test without a store)
 * ------------------------------------------------------------------ */
export function checkInsFor(state, habitId, date) {
  return state.checkIns.filter((c) => c.habitId === habitId && c.localDate === date);
}

export function todayCount(state, habitId) {
  return checkInsFor(state, habitId, state.today).length;
}

/** Number of days in [from..to] on which this habit reached its daily target (BR16). */
export function goalDaysBetween(state, habitId, from, to) {
  const h = state.habits.find((x) => x.id === habitId);
  if (!h) return 0;
  const counts = new Map();
  for (const c of state.checkIns) {
    if (c.habitId !== habitId || c.localDate < from || c.localDate > to) continue;
    counts.set(c.localDate, (counts.get(c.localDate) || 0) + 1);
  }
  let days = 0;
  for (const n of counts.values()) if (n >= h.dailyTarget) days += 1;
  return days;
}

export function habitStats(state, habitId) {
  const h = state.habits.find((x) => x.id === habitId);
  if (!h) return null;
  const count = todayCount(state, habitId);
  const remaining = Math.max(h.dailyTarget - count, 0);
  const week = weekKeys(state.today);
  const ws = week[0];
  const mStart = state.today.slice(0, 8) + '01';
  return {
    habitId,
    count,
    target: h.dailyTarget,
    remaining,
    met: count >= h.dailyTarget,
    weekDays: goalDaysBetween(state, habitId, ws, state.today),
    monthDays: goalDaysBetween(state, habitId, mStart, state.today),
  };
}

export function habitsOnTarget(state) {
  let met = 0;
  for (const h of state.habits) if (todayCount(state, h.id) >= h.dailyTarget) met += 1;
  return { met, total: state.habits.length };
}

export function todayCalories(state) {
  return sumCalories(state.meals.filter(m => m.date === state.today));
}

/** BR07–BR09: which habits should be prompted after this qualifying activity. */
export function qualifyingHabits(state, kind) {
  if (kind === SAVE_KIND.meal_added) {
    return state.habits
      .filter((h) => h.reminder === REMINDER.meal && todayCount(state, h.id) < h.dailyTarget)
      .map((h) => h.id);
  }
  if (kind === SAVE_KIND.workout_first_completed) {
    return state.habits
      .filter((h) => h.reminder === REMINDER.workout && todayCount(state, h.id) < h.dailyTarget)
      .map((h) => h.id);
  }
  return []; // plan, skip, edit, failure → never a reminder (BR07–BR09)
}

/* ------------------------------------------------------------------ *
 *  seed data — matches the v3 board (Drink Water 2/3, Stretch 1/1)
 * ------------------------------------------------------------------ */
export function seedState(today = DEMO_TODAY) {
  const habits = [
    { id: 'h-water', name: 'Drink Water', dailyTarget: 3, reminder: REMINDER.meal, icon: 'drop', createdAt: today },
    { id: 'h-stretch', name: 'Stretch', dailyTarget: 1, reminder: REMINDER.workout, icon: 'stretch', createdAt: today },
  ];

  const checkIns = [];
  const addChecks = (habitId, date, n) => {
    for (let i = 0; i < n; i += 1) {
      checkIns.push({
        id: `ci-${habitId}-${date}-${i}`,
        habitId,
        localDate: date,
        time: ['08:15', '12:30', '18:20', '20:10'][i] || '12:00',
        operationId: `seed-${habitId}-${date}-${i}`,
      });
    }
  };

  // Relative offsets reproduce the original 19 December fixture on any start date.
  for (const daysAgo of [18, 16, 15, 13, 11, 9, 7, 4, 2, 1]) {
    addChecks('h-water', addDays(today, -daysAgo), 3);
  }
  addChecks('h-water', today, 2);
  for (const daysAgo of [18, 17, 15, 13, 11, 9, 7, 6, 5, 4, 2, 1]) {
    addChecks('h-stretch', addDays(today, -daysAgo), 1);
  }
  addChecks('h-stretch', today, 1);

  return {
    version: 1,
    today,
    habits: habits.map(h => ({ ...h, createdAt: addDays(today, -18) })),
    checkIns,
    meals: [
      { id: 'm-breakfast', date: today, type: 'breakfast', name: 'Oatmeal', calories: 350 },
      { id: 'm-lunch', date: today, type: 'lunch', name: 'Chicken and rice', calories: 500 },
      { id: 'prev-b', date: addDays(today, -1), type: 'breakfast', name: 'Yogurt & berries', calories: 320 },
      { id: 'prev-l', date: addDays(today, -1), type: 'lunch', name: 'Salmon bowl', calories: 610 },
      { id: 'prev-d', date: addDays(today, -1), type: 'dinner', name: 'Tomato soup', calories: null },
    ],
    workouts: [
      { id: 'w-run', date: today, type: 'aerobic', name: 'Riverside run', planned: 30, actual: 20, status: 'completed' },
      { id: 'prev-run', date: addDays(today, -1), type: 'aerobic', name: 'Morning walk', planned: 20, actual: 25, status: 'completed' },
      { id: 'prev-leg', date: addDays(today, -1), type: 'anaerobic', name: 'Leg day', planned: 30, actual: 25, status: 'completed' },
    ],
    debug: { failNextCheckIn: false },
  };
}

/* ------------------------------------------------------------------ *
 *  mock store — every method returns { ok: true, ... } or { ok:false, error }
 * ------------------------------------------------------------------ */
export function createMockStore({
  storageKey = 'healthhub.sprint2.jimmy.mock.v1',
  today = DEMO_TODAY,
  seed = seedState,
  storage,
} = {}) {
  // A function follows the device clock. Fixed dates keep test fixtures repeatable.
  const currentDate = typeof today === 'function' ? today : () => today;
  const initialDay = currentDate();
  const saved = load();
  let state = saved ? { ...saved, today: initialDay } : seed(initialDay);
  const listeners = new Set();
  let storageOK = true;
  const failedChecks = new Map();
  // Anchor sample history on first view. Reopening tomorrow must not reseed it.
  if (!saved && typeof today === 'function') persist(state);

  function load() {
    try {
      const raw = (storage ?? globalThis.localStorage)?.getItem(storageKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || ![s.habits, s.checkIns, s.meals, s.workouts].every(Array.isArray)) return null;
      return s;
    } catch (e) {
      return null;
    }
  }

  function persist(next) {
    try {
      const target = storage ?? globalThis.localStorage;
      // The original Node-only rule tests run without a browser or storage.
      if (target) target.setItem(storageKey, JSON.stringify(next));
      else if (typeof window !== 'undefined') throw new Error('Storage unavailable');
      storageOK = true;
    } catch {
      storageOK = false;
    }
    return storageOK;
  }

  function emit() { listeners.forEach((fn) => fn(state)); }

  // The view must never count records that failed to reach storage.
  function commit(next) {
    if (!persist(next)) return { ok: false, error: 'storage_failed' };
    state = next;
    emit();
    return { ok: true };
  }

  function refreshDay() {
    const day = currentDate();
    if (day === state.today) return false;
    state = { ...state, today: day };
    emit();
    return true;
  }

  function getState() { return state; }

  return {
    mockDelay: 350,
    getState,
    refreshDay,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    storageOK: () => storageOK,

    /* ---- habit creation (BR01–BR03) ---- */
    addHabit(input) {
      const { operationId } = input;
      const saved = operationId && state.habits.find(h => h.operationId === operationId);
      if (saved) return { ok: true, habit: saved, duplicate: true };
      const checked = checkHabit(input, state.habits);
      if (!checked.ok) return checked;
      const { name } = checked.value;
      const icon = /water|drink|hydrat/i.test(name) ? 'drop' : /stretch|yoga/i.test(name) ? 'stretch' : 'spark';
      const habit = { id: makeId('h'), ...checked.value, icon, createdAt: state.today };
      if (operationId) habit.operationId = operationId;
      const result = commit({ ...state, habits: [...state.habits, habit] });
      return result.ok ? { ok: true, habit } : result;
    },

    /* ---- check-in / retry / undo (BR04, BR10–BR15) ---- */
    checkIn({ habitId, operationId, localDate = state.today }) {
      const dup = state.checkIns.find((c) => c.operationId === operationId);
      if (dup) return { ok: true, duplicate: true, record: dup };
      const prior = failedChecks.get(operationId);
      if (!operationId || !state.habits.some(h => h.id === habitId)
        || (prior ? prior.habitId !== habitId || prior.localDate !== localDate : localDate !== state.today)) {
        return { ok: false, error: 'invalid_checkin' };
      }
      // Only a retry of a real attempt may write to an earlier local day.
      const record = prior ?? { id: makeId('ci'), habitId, localDate, time: hhmmNow(), operationId };
      if (state.debug?.failNextCheckIn) {
        commit({ ...state, debug: { ...state.debug, failNextCheckIn: false } });
      } else if (commit({ ...state, checkIns: [...state.checkIns, record] }).ok) {
        failedChecks.delete(operationId);
        return { ok: true, record };
      }
      failedChecks.set(operationId, record);
      return { ok: false, error: 'checkin_save_failed' };
    },

    undoLast(habitId) {
      const todays = state.checkIns.filter((c) => c.habitId === habitId && c.localDate === state.today);
      const last = todays[todays.length - 1];
      if (!last) return { ok: false, error: 'nothing_to_undo' };
      return this.undoById(last.id);
    },

    undoById(checkInId) {
      const rec = state.checkIns.find((c) => c.id === checkInId);
      if (!rec) return { ok: false, error: 'record_missing' };
      if (rec.localDate !== state.today) return { ok: false, error: 'past_day_not_supported' };
      const result = commit({ ...state, checkIns: state.checkIns.filter((c) => c.id !== checkInId) });
      return result.ok ? { ok: true, record: rec } : result;
    },

    /* ---- meals (BR07, BR10–BR12) ---- */
    saveMeal(input) {
      const { type, operationId } = input;
      const checked = checkMeal(input);
      if (!checked.ok) return checked;
      const existing = state.meals.find(m => m.date === state.today && m.type === type);
      if (operationId && existing?.operationId === operationId) {
        return { ok: true, record: existing, duplicate: true };
      }
      const record = { id: existing?.id ?? makeId('m'), date: state.today, ...checked.value };
      if (operationId) record.operationId = operationId;
      const meals = existing
        ? state.meals.map(m => m.id === existing.id ? record : m)
        : [...state.meals, record];
      const result = commit({ ...state, meals });
      if (!result.ok) return result;
      return { ok: true, record, kind: existing ? SAVE_KIND.meal_edited : SAVE_KIND.meal_added };
    },

    /* ---- workouts (BR08; simplified single-record save) ---- */
    saveWorkout({ type, name, planned, actual, id = null, skipConfirmed = false }) {
      const nm = String(name ?? '').trim();
      if (!WORKOUT_TYPES.includes(type)) return { ok: false, error: 'workout_type_invalid' };
      if (!nm) return { ok: false, error: 'activity_name_empty' };
      const p = String(planned ?? '').trim();
      const a = String(actual ?? '').trim();
      if (p !== '' && (!/^\d+$/.test(p) || Number(p) <= 0)) return { ok: false, error: 'planned_invalid' };
      if (a !== '' && !/^\d+$/.test(a)) return { ok: false, error: 'actual_invalid' };
      const plannedN = p === '' ? null : Number(p);
      const actualN = a === '' ? null : Number(a);
      if (plannedN === null && actualN === null) return { ok: false, error: 'duration_missing' };
      if (plannedN === null && actualN === 0) return { ok: false, error: 'actual_invalid' };

      // 0 actual minutes against a plan → the UI must confirm "Skip this workout?" first (BR09/`7 Warning).
      if (actualN === 0 && !skipConfirmed) return { ok: false, error: 'skip_confirm_required' };

      let status = 'completed';
      if (actualN === null) status = 'planned';
      else if (actualN === 0) status = 'skipped';

      const old = id ? state.workouts.find((w) => w.id === id) : null;
      if (old && old.date !== state.today) return { ok: false, error: 'past_day_not_supported' };
      const record = { id: id || makeId('w'), date: old ? old.date : state.today, type, name: nm,
        planned: plannedN, actual: actualN, status };

      if (old) {
        const result = commit({ ...state, workouts: state.workouts.map((w) => (w.id === id ? record : w)) });
        if (!result.ok) return result;
        // editing an already completed workout never triggers another reminder (BR08)
        if (old.status === 'completed') return { ok: true, kind: SAVE_KIND.workout_edited, record };
        if (actualN !== null && actualN > 0) return { ok: true, kind: SAVE_KIND.workout_first_completed, record };
        return { ok: true, kind: SAVE_KIND.workout_edited, record };
      }

      const result = commit({ ...state, workouts: [...state.workouts, record] });
      if (!result.ok) return result;
      if (status === 'planned') return { ok: true, kind: SAVE_KIND.workout_planned, record };
      if (status === 'skipped') return { ok: true, kind: SAVE_KIND.workout_skipped, record };
      return { ok: true, kind: SAVE_KIND.workout_first_completed, record };
    },

    /* ---- demo switches ---- */
    setDebug(patch) { return commit({ ...state, debug: { ...state.debug, ...patch } }); },
    reset() {
      const result = commit(seed(currentDate()));
      if (result.ok) failedChecks.clear();
      return result;
    },
  };
}

export function getMockStore() {
  if (!globalThis.__sprint2MockStore) globalThis.__sprint2MockStore = createMockStore({ today: dateKey });
  return globalThis.__sprint2MockStore;
}
