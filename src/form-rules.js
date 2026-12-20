// Shared by the two entry forms and their local mock. Keep raw text in the
// form until validation succeeds, especially for a blank target or calories.
export const REMINDER = Object.freeze({ none: 'none', meal: 'meal', workout: 'workout' });
export const MEAL_TYPES = Object.freeze(['breakfast', 'lunch', 'dinner']);
export const DAILY_KCAL = 2000;

const clean = (value) => String(value ?? '').trim();

export function validTarget(value) {
  return /^\d+$/.test(clean(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

export function checkHabit({ name, target, reminder = REMINDER.none }, habits) {
  const trimmed = clean(name);
  if (!trimmed) return { ok: false, error: 'name_empty' };
  if (habits.some(h => clean(h.name).toLowerCase() === trimmed.toLowerCase())) {
    return { ok: false, error: 'name_duplicate' };
  }
  if (!validTarget(target)) return { ok: false, error: 'target_invalid' };
  if (!Object.values(REMINDER).includes(reminder)) return { ok: false, error: 'reminder_invalid' };
  return { ok: true, value: { name: trimmed, dailyTarget: Number(target), reminder } };
}

// A missing calorie value is different from a reported zero. Unlike a habit
// target, calories can have a fractional part.
export function readCalories(value) {
  const raw = clean(value);
  if (!raw) return null;
  const kcal = Number(raw);
  const numeric = typeof value === 'number' || /^(?:\d+\.?\d*|\.\d+)$/.test(raw);
  return numeric && kcal > 0 && kcal <= Number.MAX_SAFE_INTEGER
    ? kcal : NaN;
}

export function checkMeal({ type, name, calories }) {
  if (!MEAL_TYPES.includes(type)) return { ok: false, error: 'meal_type_invalid' };
  if (!clean(name)) return { ok: false, error: 'food_name_empty' };
  const kcal = readCalories(calories);
  if (Number.isNaN(kcal)) return { ok: false, error: 'calories_invalid' };
  return { ok: true, value: { type, name: clean(name), calories: kcal } };
}

// Round away binary addition noise around the target (e.g. 0.1 + 0.2).
export function sumCalories(meals) {
  const total = meals.reduce((sum, m) => sum + (Number.isFinite(m.calories) ? m.calories : 0), 0);
  return Number(total.toPrecision(15));
}

const kcalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 12 });
export function formatKcal(value) {
  if (value > 0 && value < 1e-12) return '<0.000000000001';
  return kcalFormat.format(Number(value.toPrecision(15)));
}

export function mealPreview(state, type, calories) {
  const today = state.meals.filter(m => m.date === state.today);
  const previous = today.find(m => m.type === type);
  const kcal = readCalories(calories);
  const projected = Number.isNaN(kcal) ? null
    : sumCalories([...today.filter(m => m.type !== type), { calories: kcal }]);
  return { previous, projected };
}

export function formMessage(code, input) {
  switch (code) {
    case 'name_empty': return ['habitName', 'Enter a habit name.'];
    case 'name_duplicate': return ['habitName', 'You already have this habit. Choose a different name.'];
    case 'target_invalid':
      if (!clean(input.target)) return ['habitTarget', 'Enter a daily target.'];
      if (/^\d+$/.test(clean(input.target)) && !Number.isSafeInteger(Number(input.target))) {
        return ['habitTarget', 'This number is too large. Enter a smaller daily target.'];
      }
      return ['habitTarget', 'Enter a whole number of at least 1.'];
    case 'reminder_invalid': return ['reminder', 'Choose a reminder option.'];
    case 'meal_type_invalid': return ['mealType', 'Choose a meal type.'];
    case 'food_name_empty': return ['foodName', 'Enter a food name.'];
    case 'calories_invalid': return ['calories', 'Enter a positive number or leave calories blank.'];
    default: return null;
  }
}
