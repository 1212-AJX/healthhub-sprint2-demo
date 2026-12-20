import { diaryDay, dayMeals, activityCard } from '../src/diary.js';
import { dietScreen, trainingScreen } from '../src/screens.js';

export function runDiaryTests() {
  const results = [];
  const eq = (name, actual, expected) =>
    results.push({ name, actual, expected, pass: Object.is(actual, expected) });
  const today = '2028-03-01';
  const last = '2028-02-29';
  const state = {
    today,
    meals: [
      { date: last, type: 'dinner', name: 'Apple', calories: null },
      { date: today, type: 'breakfast', name: 'Yogurt', calories: 350 },
      { date: last, type: 'lunch', name: 'Chicken & rice', calories: 500.5 },
      { date: last, type: 'breakfast', name: 'Oats', calories: 250 },
    ],
    workouts: [
      { date: last, name: 'Run', type: 'aerobic', planned: 30, actual: 20, status: 'completed' },
      { date: last, name: '<Row>', type: 'aerobic', planned: 25, actual: null, status: 'planned' },
      { date: last, name: 'Jump', type: 'anaerobic', planned: 15, actual: 0, status: 'skipped' },
      { date: last, name: 'Swim', type: 'aerobic', planned: null, actual: 10, status: 'completed' },
      { date: today, name: 'Walk', type: 'aerobic', planned: 15, actual: 25, status: 'completed' },
    ],
  };
  const before = JSON.stringify(state);
  const forms = {
    meal: { mealType: 'lunch', foodName: 'Burrito', calories: '655' },
    workout: { activityType: 'aerobic', name: 'Tennis', planned: '20', actual: '' },
  };
  const current = { state, ui: { forms } };
  const past = { state, ui: { logDate: last, forms } };
  const diet = dietScreen(past);
  const training = trainingScreen(past);
  const empty = { state, ui: { logDate: '2028-01-01' } };
  eq('Future date is ignored', diaryDay(state, { logDate: '2028-03-02' }).date, today);
  eq('Invalid date is ignored', diaryDay(state, { logDate: '2028-02-30' }).date, today);
  eq('Day before 1 March is leap day', dietScreen(current).includes(`data-date="${last}"`), true);
  eq('New Year navigation crosses the year', trainingScreen(empty).includes('data-date="2027-12-31"'), true);
  eq('Next day is disabled on today', /aria-label="Next day" disabled/.test(trainingScreen(current)), true);
  eq('Native picker excludes future dates', diet.includes(`max="${today}" value="${last}"`), true);
  eq('Historical view has a way back to today', training.includes('aria-label="Return to today"'), true);
  eq('Meal total uses the selected date', dayMeals(state, last).total, 750.5);
  eq('Meals retain chronological order', dayMeals(state, last).meals.map(m => m.type).join(), 'breakfast,lunch,dinner');
  eq('Historical meals exclude today', diet.includes('Yogurt'), false);
  eq('Meal names are escaped', diet.includes('Chicken &amp; rice'), true);
  eq('Missing calories remain blank', diet.includes('Calories not entered'), true);
  eq('Historical meals are read-only', /edit-meal|save-meal|Burrito/.test(diet), false);
  eq('A day with no meals has an empty state', dietScreen(empty).includes('No meals logged'), true);
  eq('Returning to today shows the meal draft', dietScreen(current).includes('value="Burrito"'), true);
  eq('All activities are shown', (training.match(/class="trcard /g) || []).length, 4);
  eq('Actual minutes include only completed activities', training.includes('30 min completed'), true);
  eq('Activity names are escaped', training.includes('&lt;Row&gt;'), true);
  eq('A session shorter than planned has a negative gap', training.includes('−10 '), true);
  eq('A session longer than planned has a positive gap', trainingScreen(current).includes('+10 '), true);
  eq('Planned sessions do not have a result', activityCard(state.workouts[1]).includes('Actual</dt><dd>—'), true);
  eq('A skipped session retains zero minutes', activityCard(state.workouts[2]).includes('Actual</dt><dd>0 '), true);
  eq('Skipped sessions have no artificial deficit', activityCard(state.workouts[2]).includes('Difference</dt><dd>—'), true);
  eq('Unplanned sessions have no difference', activityCard(state.workouts[3]).includes('Difference</dt><dd>—'), true);
  eq('Past workouts are isolated from the current form', /save-workout|Tennis|Walk/.test(training), false);
  eq('A day with no workouts has an empty state', trainingScreen(empty).includes('No workouts logged'), true);
  eq('Returning to today shows the workout draft', trainingScreen(current).includes('value="Tennis"'), true);
  eq('Browsing history never mutates the store', JSON.stringify(state), before);
  const failed = results.filter(r => !r.pass);
  return { total: results.length, passed: results.length - failed.length, failed, results };
}
