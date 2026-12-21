// Public UI components — every screen in Sprint 2 is assembled from these.
// Plain template functions (no framework) so the components can be pasted into
// React/Vue later, or imported directly in our zero-build demo.
import { icon } from './icons.js';
export { icon };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const VARIANT_CLASS = {
  primary: 'bigbtn',
  lime: 'bigbtn lime',
  check: 'checkbtn',
  'check-extra': 'checkbtn extra',
  new: 'newbtn',
  quiet: 'quiet',
  undo: 'undobtn',
};

/** Generic button. `variant` maps to the design-system classes. */
export function button({ label, variant = 'check', action = '', data = {}, disabled = false, ariaLabel = '', title = '', submit = false }) {
  const cls = VARIANT_CLASS[variant] || variant;
  const ds = Object.entries(data)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return `<button type="${submit ? 'submit' : 'button'}" class="${cls}"${action ? ` data-action="${esc(action)}"` : ''}${ds}` +
    `${ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : ''}${title ? ` title="${esc(title)}"` : ''}` +
    `${disabled ? ' disabled' : ''}>${label}</button>`;
}

export function chip(text, { bare = false } = {}) {
  return `<span class="chip2">${bare ? text : text}</span>`;
}

export function goalChip(n, unit) {
  return `<span class="chip2"><b>${n}</b> ${esc(unit)}</span>`;
}

/** Segmented progress bar: one pill per required check-in (BR05). */
export function progressSegments(done, target, tone = 'water') {
  const total = Math.max(0, Math.min(Number(target) || 0, 12));
  if (!total) return '';
  const filled = Math.floor(Math.min(1, done / target) * total);
  const segs = Array.from({ length: total }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
  return `<div class="segs${tone === 'stretch' ? ' s' : ''}" role="img" aria-label="${done} of ${target} check-ins">${segs}</div>`;
}

/**
 * A habit card on Home — icon tile, count, Check in, Undo, segments, goal-day chips.
 * While a check-in is being saved the triggering card shows Saving… and all
 * check-in / undo controls are disabled, so repeated clicks cannot start a
 * second operation. `busyHabitId` is the habit whose save is in flight.
 */
export function habitCard({ habit, stats, canUndo, busyHabitId = null }) {
  const cue = habit.reminder === 'meal' ? 'After a meal'
    : habit.reminder === 'workout' ? 'After a workout' : 'No reminder';
  const tone = habit.icon === 'stretch' ? 'stretch' : habit.icon === 'drop' ? 'water' : 'spark';
  const count = Number(stats?.count ?? 0);
  const target = Number(habit.dailyTarget);
  const remaining = Math.max(target - count, 0);
  const met = count >= target;
  const busy = !!busyHabitId;
  const saving = busyHabitId === habit.id;
  const sub = met
    ? `${count} of ${target} · <b>0 left</b> · Goal met`
    : `${count} of ${target} · <b>${remaining} left</b>`;
  const undo = button({
    label: 'Undo',
    variant: 'undo',
    action: 'undo',
    data: { habit: habit.id },
    disabled: !canUndo || busy,
    ariaLabel: 'Undo the latest check-in today',
  });
  return `
    <article class="habit2" data-habit="${esc(habit.id)}" aria-label="${esc(habit.name)}"${saving ? ' aria-busy="true"' : ''}>
      <div class="hh2">
        <div class="hico2 ${tone}">${icon(habit.icon === 'stretch' ? 'stretch' : habit.icon === 'drop' ? 'drop' : 'spark')}</div>
        <div class="habit-info">
          <button class="habit-open" type="button" data-action="habit-detail" data-habit="${esc(habit.id)}"
            aria-label="View ${esc(habit.name)} history"><span class="hname2">${esc(habit.name)}</span>${icon('chev')}</button>
          <div class="hsub2">${sub}</div>
          <div class="habit-cue" aria-label="Reminder">${cue}</div>
        </div>
        <div class="hact">
          ${button({ label: saving ? 'Saving…' : 'Check in', variant: 'check', action: 'checkin', data: { habit: habit.id }, disabled: busy })}
          ${undo}
        </div>
      </div>
      ${progressSegments(count, target, tone)}
      <div class="goalrow">
        <span class="gl">${icon('check')} Goal days</span>
        ${goalChip(stats.weekDays, 'days this week')}
        ${goalChip(stats.monthDays, 'days this month')}
      </div>
    </article>`;
}

/** The illustrated sunrise hero at the top of Home. */
export function heroToday({ met, total, shortDate = 'SAT 19' }) {
  return `
    <div class="hero2">
      <img class="heroImg" src="assets/photos/hero_sunrise.jpg" alt="Sunrise over layered mountains">
      <div class="hcontent">
        <span class="htag">✦ TODAY · ${esc(shortDate)}</span>
        <div class="hbig">${met}<small>/ ${total}</small></div>
        <div class="hcap">habits on target</div>
      </div>
    </div>`;
}

/** Illustrated Daily-log tile — photo + gradient veil + label. */
export function artTile(kind, value, unit) {
  const work = kind === 'workout';
  return `
    <button type="button" class="arttile ${work ? 'work' : 'meal'}" data-action="nav" data-to="${work ? 'training' : 'diet'}">
      <div class="atxt"><div class="ak">${work ? 'WORKOUT' : 'MEALS'}</div><div class="av">${esc(value)} <small>${esc(unit)}</small></div></div>
      <img class="photoimg" src="assets/photos/${work ? 'workout_shoe.jpg' : 'meal_bowl.jpg'}" alt="">
      <span class="go">↗</span>
    </button>`;
}

/** Bottom navigation — Today / Diet / Training / Progress. */
export function tabBar(active) {
  const tabs = [['today', 'home', 'Today'], ['diet', 'bowl', 'Diet'], ['training', 'dumbbell', 'Training'], ['progress', 'chart', 'Progress']];
  return `<div class="tabbar" role="navigation" aria-label="Primary">` + tabs.map(([key, ic, label]) =>
    `<button type="button" class="tab${active === key ? ' on' : ''}" data-action="nav" data-to="${key}"${active === key ? ' aria-current="page"' : ''}>${icon(ic)}${label}</button>`).join('') + `</div>`;
}

/** Reminder bottom sheet — one linked habit at a time (BR07–BR09). */
export function reminderSheet({ habit, stats, cue = 'meal', saving = false }) {
  const count = Number(stats?.count ?? 0);
  const target = Number(habit.dailyTarget);
  const left = Math.max(target - count, 0);
  const title = /water|drink|hydrat/i.test(habit.name) ? 'Time to drink<br>some water?'
    : /stretch|yoga/i.test(habit.name) ? 'Time to stretch?'
      : 'Time to check in?';
  const eyebrow = cue === 'meal' ? 'AFTER-MEAL REMINDER' : 'AFTER-WORKOUT REMINDER';
  const size = Math.min(target, 6);
  const filled = Math.floor(count / target * size);
  const pips = Array.from({ length: size }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
  return `
  <div class="overlay" data-testid="reminder">
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(habit.name)} reminder"${saving ? ' aria-busy="true"' : ''}>
      <div class="grab"></div>
      <span class="sbadge"><span class="dot"></span>${cue === 'workout' ? 'WORKOUT SAVED' : 'MEAL SAVED'} · ${eyebrow}</span>
      <h2 class="stitle">${title}</h2>
      <p class="sbody">You logged ${cue === 'workout' ? 'a workout' : 'a meal'}. <b>${esc(habit.name)}</b> is at <b>${count} of ${target}</b> today — ${left} to go.</p>
      <div class="pips">${pips}<span>${count} / ${target}</span></div>
      <div class="sbtn">
        ${button({ label: saving ? 'Saving…' : 'Check in', variant: 'lime', action: 'reminder-checkin', data: { habit: habit.id }, disabled: saving })}
        ${button({ label: 'Not now', variant: 'quiet', action: 'reminder-dismiss', disabled: saving })}
      </div>
      <p class="fine">${saving ? 'Saving your check-in… Please wait.' : 'Not now closes this prompt only. Your count stays the same.'}</p>
    </div>
  </div>`;
}

/** Warning dialog — shown when 0 actual minutes are entered for a planned workout. */
export function skipDialog({ name = 'workout' } = {}) {
  return `
  <div class="overlay center">
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Skip this workout?">
      <div class="dgicon">${icon('clock')}</div>
      <h2 class="dtitle">Skip this workout?</h2>
      <p class="dbody">You entered <b>0 minutes</b> for “${esc(name)}”. It will be saved as <b>Skipped</b> and will not trigger a reminder. Your plan is kept.</p>
      <div class="dactions">
        ${button({ label: 'Keep editing', variant: 'check-extra', action: 'skip-cancel' })}
        ${button({ label: 'Skip workout', variant: 'check', action: 'skip-confirm' })}
      </div>
    </div>
  </div>`;
}

/** Toast used for success confirmations (may carry an Undo action). */
export function toastView(toast, busy = false) {
  if (!toast) return '';
  return `<div class="toast ${esc(toast.tone || '')}" role="status" aria-live="polite">
    <div class="tmsg">${toast.message}</div>
    ${toast.undoCheckInId ? button({ label: 'Undo', variant: 'toastbtn', action: 'toast-undo', data: { checkin: toast.undoCheckInId, habit: toast.undoHabitId }, disabled: busy }) : ''}
    ${button({ label: '×', variant: 'toastclose', action: 'toast-close', ariaLabel: 'Dismiss', disabled: busy })}
  </div>`;
}

/** Inline error banner (used for failed check-in with Retry, form errors). */
export function errorBanner({ text, retry = false, habit = '', busy = false, retrying = false }) {
  return `<div class="banner err" role="alert"><span>${esc(text)}</span>
    ${retry ? button({ label: retrying ? 'Retrying…' : 'Retry', variant: 'retrybtn', action: 'retry-checkin', data: { habit }, disabled: busy }) : ''}</div>`;
}

export function fieldError(text) {
  return `<div class="formerror" role="alert">${esc(text)}</div>`;
}
