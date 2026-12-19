// Sprint 2 mock data layer (Jimmy — Home / check-ins / reminders).
// Implements rules.docx v1 (BR01–BR18) as far as the front-end needs it.
// When Lan's storage API arrives, keep this file's exported shape and swap the adapter.

export const REMINDER = Object.freeze({ none: 'none', meal: 'meal', workout: 'workout' });
export const MEAL_TYPES = Object.freeze(['breakfast', 'lunch', 'dinner']);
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
  const we = week[6];
  const mStart = state.today.slice(0, 8) + '01';
  const mEnd = mStart.slice(0, 8) + '31';
  return {
    habitId,
    count,
    target: h.dailyTarget,
    remaining,
    met: count >= h.dailyTarget,
    weekDays: goalDaysBetween(state, habitId, ws, we),
    monthDays: goalDaysBetween(state, habitId, mStart, mEnd),
  };
}

export function habitsOnTarget(state) {
  let met = 0;
  for (const h of state.habits) if (todayCount(state, h.id) >= h.dailyTarget) met += 1;
  return { met, total: state.habits.length };
}

export function todayCalories(state) {
  return state.meals
    .filter((m) => m.date === state.today)
    .reduce((sum, m) => sum + (Number.isFinite(m.calories) && m.calories !== null ? m.calories : 0), 0);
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

  // Drink Water — December goal days: 10 total, 3 of them in this week (Mon 14 – Sun 20).
  const waterMonth = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-06', '2026-12-08',
    '2026-12-10', '2026-12-12', '2026-12-15', '2026-12-17', '2026-12-18'].filter((d) => d.endsWith('12-15') || d < today);
  for (const d of waterMonth) addChecks('h-water', d, 3);
  addChecks('h-water', today, 2); // 2/3 — one left to reach the goal today

  // Stretch — 13 goal days in December, 5 in this week (incl. today → 1/1 Goal met).
  const stretchMonth = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-06', '2026-12-08',
    '2026-12-10', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18'];
  for (const d of stretchMonth) if (d < today) addChecks('h-stretch', d, 1);
  addChecks('h-stretch', today, 1);

  return {
    version: 1,
    today,
    habits,
    checkIns,
    meals: [
      { id: 'm-breakfast', date: today, type: 'breakfast', name: 'Oatmeal', calories: 350 },
      { id: 'm-lunch', date: today, type: 'lunch', name: 'Chicken and rice', calories: 500 },
    ],
    workouts: [
      { id: 'w-run', date: today, type: 'aerobic', name: 'Riverside run', planned: 30, actual: 20, status: 'completed' },
    ],
    debug: { failNextCheckIn: false },
  };
}

/* ------------------------------------------------------------------ *
 *  mock store — every method returns { ok: true, ... } or { ok:false, error }
 * ------------------------------------------------------------------ */
export function createMockStore({ storageKey = 'healthhub.sprint2.jimmy.mock.v1', today = DEMO_TODAY } = {}) {
  let state = load() || seedState(today);
  const listeners = new Set();
  let storageOK = true;

  function load() {
    try {
      const raw = globalThis.localStorage?.getItem(storageKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.habits) || !Array.isArray(s.checkIns)) return null;
      return s;
    } catch (e) {
      return null;
    }
  }

  function persist() {
    try { globalThis.localStorage?.setItem(storageKey, JSON.stringify(state)); } catch (e) { storageOK = false; }
  }

  function emit() { listeners.forEach((fn) => fn(state)); }

  function set(next) { state = next; persist(); emit(); }

  function getState() { return state; }

  return {
    getState,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    storageOK: () => storageOK,

    /* ---- habit creation (BR01–BR03) ---- */
    addHabit({ name, target, reminder }) {
      const nm = String(name ?? '').trim();
      if (!nm) return { ok: false, error: 'name_empty' };
      if (state.habits.some((h) => h.name.toLowerCase() === nm.toLowerCase())) return { ok: false, error: 'name_duplicate' };
      const rawTarget = String(target ?? '').trim();
      if (!/^\d+$/.test(rawTarget) || Number(rawTarget) <= 0) return { ok: false, error: 'target_invalid' };
      const rem = [REMINDER.none, REMINDER.meal, REMINDER.workout].includes(reminder) ? reminder : REMINDER.none;
      const icon = /water|drink|hydrat/i.test(nm) ? 'drop' : /stretch|yoga/i.test(nm) ? 'stretch' : 'spark';
      const habit = { id: makeId('h'), name: nm, dailyTarget: Number(rawTarget), reminder: rem, icon, createdAt: state.today };
      set({ ...state, habits: [...state.habits, habit] });
      return { ok: true, habit };
    },

    /* ---- check-in / retry / undo (BR04, BR10–BR15) ---- */
    checkIn({ habitId, operationId, localDate }) {
      const date = localDate || state.today;
      const dup = state.checkIns.find((c) => c.operationId === operationId);
      if (dup) return { ok: true, duplicate: true, record: dup };
      if (state.debug?.failNextCheckIn) {
        set({ ...state, debug: { ...state.debug, failNextCheckIn: false } });
        return { ok: false, error: 'checkin_save_failed' };
      }
      const record = { id: makeId('ci'), habitId, localDate: date, time: hhmmNow(), operationId };
      set({ ...state, checkIns: [...state.checkIns, record] });
      return { ok: true, record };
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
      set({ ...state, checkIns: state.checkIns.filter((c) => c.id !== checkInId) });
      return { ok: true, record: rec };
    },

    /* ---- meals (BR07, BR10–BR12) ---- */
    saveMeal({ type, name, calories }) {
      const nm = String(name ?? '').trim();
      if (!MEAL_TYPES.includes(type)) return { ok: false, error: 'meal_type_invalid' };
      if (!nm) return { ok: false, error: 'food_name_empty' };
      const raw = String(calories ?? '').trim();
      let kcal = null;
      if (raw !== '') {
        if (!/^\d+$/.test(raw) || Number(raw) <= 0) return { ok: false, error: 'calories_invalid' };
        kcal = Number(raw);
      }
      const existing = state.meals.find((m) => m.date === state.today && m.type === type);
      if (existing) {
        const record = { ...existing, name: nm, calories: kcal };
        set({ ...state, meals: state.meals.map((m) => (m.id === existing.id ? record : m)) });
        return { ok: true, kind: SAVE_KIND.meal_edited, record };
      }
      const record = { id: makeId('m'), date: state.today, type, name: nm, calories: kcal };
      set({ ...state, meals: [...state.meals, record] });
      return { ok: true, kind: SAVE_KIND.meal_added, record };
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

      // 0 actual minutes against a plan → the UI must confirm "Skip this workout?" first (BR09/§7 Warning).
      if (actualN === 0 && !skipConfirmed) return { ok: false, error: 'skip_confirm_required' };

      let status = 'completed';
      if (actualN === null) status = 'planned';
      else if (actualN === 0) status = 'skipped';

      const old = id ? state.workouts.find((w) => w.id === id) : null;
      const record = { id: id || makeId('w'), date: old ? old.date : state.today, type, name: nm,
        planned: plannedN, actual: actualN, status };

      if (old) {
        set({ ...state, workouts: state.workouts.map((w) => (w.id === id ? record : w)) });
        // editing an already completed workout never triggers another reminder (BR08)
        if (old.status === 'completed') return { ok: true, kind: SAVE_KIND.workout_edited, record };
        if (actualN !== null && actualN > 0) return { ok: true, kind: SAVE_KIND.workout_first_completed, record };
        return { ok: true, kind: SAVE_KIND.workout_edited, record };
      }

      set({ ...state, workouts: [...state.workouts, record] });
      if (status === 'planned') return { ok: true, kind: SAVE_KIND.workout_planned, record };
      if (status === 'skipped') return { ok: true, kind: SAVE_KIND.workout_skipped, record };
      return { ok: true, kind: SAVE_KIND.workout_first_completed, record };
    },

    /* ---- demo switches ---- */
    setDebug(patch) { set({ ...state, debug: { ...state.debug, ...patch } }); },
    reset() { set(seedState(today)); },
  };
}

export function getMockStore() {
  if (!globalThis.__sprint2MockStore) globalThis.__sprint2MockStore = createMockStore();
  return globalThis.__sprint2MockStore;
}
