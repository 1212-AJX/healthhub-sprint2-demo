// Per-habit failed check-in operations.
// A failed save belongs to one habit only. A later success for another habit
// must not clear it (integration review 20 Dec 2026), and Retry must reuse the
// original operationId / habitId / localDate without resubmitting a meal.
import { errorBanner } from './components.js';

export function withPending(pending, habitId, operation) {
  return { ...(pending || {}), [habitId]: operation };
}

export function withoutPending(pending, habitId) {
  const next = { ...(pending || {}) };
  delete next[habitId];
  return next;
}

export function pendingFor(ui, habitId) {
  return ui.pendingChecks?.[habitId] || null;
}

export function pendingMessage(habitName, operation, today) {
  const name = habitName || 'your check-in';
  return operation.localDate !== today
    ? `Retry saves ${name} for its original day. Today is unchanged.`
    : `Couldn’t save ${name}. Your count is unchanged.`;
}

/** One actionable error banner per habit with a pending failed check-in. */
export function pendingBanners(state, ui) {
  const pending = ui.pendingChecks || {};
  const busy = !!ui.checkinBusy;
  return (state.habits || [])
    .filter((h) => pending[h.id])
    .map((h) => errorBanner({
      text: pendingMessage(h.name, pending[h.id], state.today),
      retry: true,
      habit: h.id,
      busy,
      retrying: ui.checkinBusy?.habitId === h.id,
    }))
    .join('');
}
