// Failed undo operations are keyed by habit and keep the ORIGINAL record ID.
// This is deliberately separate from check-in pending state: a failed undo
// leaves the saved record in place (BR15) and must retry that exact record,
// even if a new check-in B has since been added for the same habit.
import { button, esc } from './components.js';

export function withPendingUndo(pending, habitId, checkinId) {
  return { ...(pending || {}), [habitId]: { habitId, checkinId } };
}

export function withoutPendingUndo(pending, habitId) {
  const next = { ...(pending || {}) };
  delete next[habitId];
  return next;
}

export function pendingUndoFor(ui, habitId) {
  return ui.pendingUndos?.[habitId] || null;
}

export function pendingUndoMessage(habitName) {
  return `Couldn’t undo. ${habitName || 'This habit'}’s check-in is still saved.`;
}

/** One persistent, actionable error banner per habit with a failed undo. */
export function pendingUndoBanners(state, ui) {
  const pending = ui.pendingUndos || {};
  const busy = !!ui.checkinBusy;
  return (state.habits || [])
    .filter((h) => pending[h.id])
    .map((h) => {
      const target = pending[h.id];
      return `<div class="banner err" role="alert"><span>${esc(pendingUndoMessage(h.name))}</span>
        ${button({
          label: 'Retry undo', variant: 'retrybtn', action: 'retry-undo',
          data: { checkin: target.checkinId, habit: h.id }, disabled: busy,
          ariaLabel: `Retry undo for ${h.name}`,
        })}</div>`;
    })
    .join('');
}
