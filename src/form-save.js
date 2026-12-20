// Entry requests for AC1 and AC3. The caller keeps a failed request until
// the user either retries that exact operation or edits the draft.
import { checkHabit, checkMeal, mealPreview } from './form-rules.js';
import { makeOperationId, SAVE_KIND, todayCalories } from './store.js';

export function prepareEntry(kind, draft, state) {
  const checked = kind === 'habit'
    ? checkHabit(draft, state.habits)
    : checkMeal({ type: draft.mealType, name: draft.foodName, calories: draft.calories });
  if (!checked.ok) return checked;
  const input = Object.freeze({ ...checked.value, operationId: makeOperationId() });
  const previous = kind === 'meal' && mealPreview(state, input.type, input.calories).previous;
  return { ok: true, request: { kind, input, previous, phase: previous ? 'confirm' : 'ready' } };
}

// This is the only mapping between the form values and the two store methods.
// The proposed createHabit contract uses dailyTarget. Jimmy's mock uses target.
export async function writeEntry(store, request) {
  const { kind, input } = request;
  try {
    if (kind === 'habit') {
      const { dailyTarget, ...other } = input;
      const result = await (store.createHabit
        ? store.createHabit(input)
        : store.addHabit({ ...other, target: dailyTarget }));
      if (!result?.ok || !result.habit?.id) return { ok: false, error: result?.error };
      return { ok: true, habit: result.habit };
    }

    const result = await store.saveMeal(input);
    if (!result?.ok || !result.record?.id) return { ok: false, error: result?.error };
    const created = !request.previous && (result.kind === SAVE_KIND.meal_added || result.duplicate);
    return {
      ok: true,
      meal: {
        id: result.record.id,
        change: created ? 'created' : 'updated',
        totalKcal: todayCalories(store.getState()),
      },
      duplicate: !!result.duplicate,
    };
  } catch {
    return { ok: false, error: 'save_failed' };
  }
}

// A separate, reproducible starting point for the two form scenarios.
// The normal demo keeps its own localStorage key and its original seed data.
export function acceptanceSeed(today) {
  return {
    version: 1, today, habits: [], checkIns: [], workouts: [],
    meals: [{ id: 'm-breakfast', date: today, type: 'breakfast', name: 'Oatmeal', calories: 350 }],
    debug: { failNextCheckIn: false },
  };
}
