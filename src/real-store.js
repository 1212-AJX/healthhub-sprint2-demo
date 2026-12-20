// Sprint 2 real storage layer for HealthHub.
// Persists to localStorage (or an injected storage adapter) and exposes the same
// shape as the mock store in store.js so the UI can swap in one line.
import { checkHabit, checkMeal } from './form-rules.js';
import {
  dateKey, hhmmNow, makeId, SAVE_KIND, WORKOUT_TYPES, seedState,
} from './store.js';

export const REAL_STORAGE_KEY = 'healthhub.sprint2.storage.v1';

function emptyState(today) {
  return {
    version: 1,
    today,
    habits: [],
    checkIns: [],
    meals: [],
    workouts: [],
    debug: { failNextCheckIn: false },
  };
}

function normalizeHabitInput(input) {
  // The UI's form-save maps to createHabit({dailyTarget}) when it exists,
  // while the older addHabit contract uses {target}. Accept both here.
  return { ...input, target: input.target ?? input.dailyTarget };
}

export function createRealStore({
  storageKey = REAL_STORAGE_KEY,
  today = dateKey,
  storage,
} = {}) {
  const currentDate = typeof today === 'function' ? today : () => today;
  const targetStorage = storage ?? globalThis.localStorage;
  let state = load() || emptyState(currentDate());
  const listeners = new Set();
  const failedChecks = new Map();
  let storageOK = true;

  function load() {
    try {
      const raw = targetStorage?.getItem(storageKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.habits) || !Array.isArray(s.checkIns)) return null;
      return {
        ...s,
        version: s.version ?? 1,
        today: currentDate(),
        meals: Array.isArray(s.meals) ? s.meals : [],
        workouts: Array.isArray(s.workouts) ? s.workouts : [],
        debug: { failNextCheckIn: false, ...(s.debug || {}) },
      };
    } catch {
      return null;
    }
  }

  function persist(next) {
    try {
      if (targetStorage) targetStorage.setItem(storageKey, JSON.stringify(next));
      else if (typeof window !== 'undefined') throw new Error('Storage unavailable');
      storageOK = true;
    } catch {
      storageOK = false;
    }
    return storageOK;
  }

  function emit() { listeners.forEach((fn) => fn(state)); }

  function commitForm(next) {
    if (!persist(next)) return { ok: false, error: 'storage_failed' };
    state = next;
    emit();
    return { ok: true };
  }

  function refreshDay() {
    const day = currentDate();
    if (day === state.today) return false;
    state = { ...state, today: day };
    persist(state);
    emit();
    return true;
  }

  function getState() { return state; }

  function addHabit(input) {
    const normalized = normalizeHabitInput(input);
    const { operationId } = normalized;
    const saved = operationId && state.habits.find((h) => h.operationId === operationId);
    if (saved) return { ok: true, habit: saved, duplicate: true };
    const checked = checkHabit(normalized, state.habits);
    if (!checked.ok) return checked;
    const { name } = checked.value;
    const icon = /water|drink|hydrat/i.test(name) ? 'drop' : /stretch|yoga/i.test(name) ? 'stretch' : 'spark';
    const habit = { id: makeId('h'), ...checked.value, icon, createdAt: state.today };
    if (operationId) habit.operationId = operationId;
    const result = commitForm({ ...state, habits: [...state.habits, habit] });
    return result.ok ? { ok: true, habit } : result;
  }

  function createHabit(input) {
    // Public contract name (dailyTarget); writeEntry prefers this method.
    return addHabit(input);
  }

  function checkIn({ habitId, operationId, localDate = state.today }) {
    const dup = state.checkIns.find((c) => c.operationId === operationId);
    if (dup) return { ok: true, duplicate: true, record: dup };
    const prior = failedChecks.get(operationId);
    const validTarget = state.habits.some((h) => h.id === habitId);
    const validDate = prior
      ? prior.habitId === habitId && prior.localDate === localDate
      : localDate === state.today;
    if (!operationId || !validTarget || !validDate) {
      return { ok: false, error: 'invalid_checkin' };
    }

    // A failed attempt may be retried after midnight against its original
    // localDate. New check-ins are only allowed for today.
    const record = prior ?? { id: makeId('ci'), habitId, localDate, time: hhmmNow(), operationId };
    if (state.debug?.failNextCheckIn) {
      commitForm({ ...state, debug: { ...state.debug, failNextCheckIn: false } });
    } else if (commitForm({ ...state, checkIns: [...state.checkIns, record] }).ok) {
      failedChecks.delete(operationId);
      return { ok: true, record };
    }
    failedChecks.set(operationId, record);
    return { ok: false, error: 'checkin_save_failed' };
  }

  function undoById(checkInId) {
    const rec = state.checkIns.find((c) => c.id === checkInId);
    if (!rec) return { ok: false, error: 'record_missing' };
    if (rec.localDate !== state.today) return { ok: false, error: 'past_day_not_supported' };
    const result = commitForm({ ...state, checkIns: state.checkIns.filter((c) => c.id !== checkInId) });
    return result.ok ? { ok: true, record: rec } : result;
  }

  function undoLast(habitId) {
    const todays = state.checkIns.filter((c) => c.habitId === habitId && c.localDate === state.today);
    const last = todays[todays.length - 1];
    if (!last) return { ok: false, error: 'nothing_to_undo' };
    return undoById(last.id);
  }

  function saveMeal(input) {
    const { type, operationId } = input;
    const checked = checkMeal(input);
    if (!checked.ok) return checked;
    const existing = state.meals.find((m) => m.date === state.today && m.type === type);
    if (operationId && existing?.operationId === operationId) {
      return { ok: true, record: existing, duplicate: true };
    }
    const record = { id: existing?.id ?? makeId('m'), date: state.today, ...checked.value };
    if (operationId) record.operationId = operationId;
    const meals = existing
      ? state.meals.map((m) => (m.id === existing.id ? record : m))
      : [...state.meals, record];
    const result = commitForm({ ...state, meals });
    if (!result.ok) return result;
    return { ok: true, record, kind: existing ? SAVE_KIND.meal_edited : SAVE_KIND.meal_added };
  }

  function saveWorkout({ type, name, planned, actual, id = null, skipConfirmed = false }) {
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
    if (actualN === 0 && !skipConfirmed) return { ok: false, error: 'skip_confirm_required' };

    let status = 'completed';
    if (actualN === null) status = 'planned';
    else if (actualN === 0) status = 'skipped';

    const old = id ? state.workouts.find((w) => w.id === id) : null;
    if (old && old.date !== state.today) {
      // Historical workouts are read-only; editing them is not supported.
      return { ok: false, error: 'past_day_not_supported' };
    }
    const record = {
      id: id || makeId('w'), date: old ? old.date : state.today, type, name: nm,
      planned: plannedN, actual: actualN, status,
    };

    if (old) {
      const result = commitForm({ ...state, workouts: state.workouts.map((w) => (w.id === id ? record : w)) });
      if (!result.ok) return result;
      if (old.status === 'completed') return { ok: true, kind: SAVE_KIND.workout_edited, record };
      if (actualN !== null && actualN > 0) return { ok: true, kind: SAVE_KIND.workout_first_completed, record };
      return { ok: true, kind: SAVE_KIND.workout_edited, record };
    }

    const result = commitForm({ ...state, workouts: [...state.workouts, record] });
    if (!result.ok) return result;
    if (status === 'planned') return { ok: true, kind: SAVE_KIND.workout_planned, record };
    if (status === 'skipped') return { ok: true, kind: SAVE_KIND.workout_skipped, record };
    return { ok: true, kind: SAVE_KIND.workout_first_completed, record };
  }

  function setDebug(patch) {
    return commitForm({ ...state, debug: { ...state.debug, ...patch } });
  }

  function reset() {
    // The dev workbench calls this "Reset sample data"; keep that behaviour.
    // A fresh browser / a new device starts empty through emptyState().
    const result = commitForm(seedState(currentDate()));
    if (result.ok) failedChecks.clear();
    return result;
  }

  return {
    getState,
    refreshDay,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    storageOK: () => storageOK,
    addHabit,
    createHabit,
    checkIn,
    undoLast,
    undoById,
    saveMeal,
    saveWorkout,
    setDebug,
    reset,
  };
}

export function getRealStore() {
  if (!globalThis.__sprint2RealStore) {
    globalThis.__sprint2RealStore = createRealStore({ today: dateKey });
  }
  return globalThis.__sprint2RealStore;
}
