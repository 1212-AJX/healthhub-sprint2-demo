// Screen compositions. Each screen receives {state, ui} and returns HTML for the
// inside of the phone (the status bar is added by app.js).
import {
  habitStats, habitsOnTarget, todayCalories, weekKeys, checkInsFor,
  parseDateKey, prettyDate, REMINDER, todayCount,
} from './store.js';
import {
  icon, button, habitCard, heroToday, artTile, tabBar, reminderSheet,
  skipDialog, errorBanner, fieldError,
} from './components.js';

const M_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };

function shortDate(today) {
  const d = parseDateKey(today);
  const wd = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  return `${wd} ${d.getDate()}`;
}

function greeting(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function totalWorkoutMinutes(state) {
  return state.workouts.filter((w) => w.date === state.today && w.status === 'completed')
    .reduce((s, w) => s + (Number(w.actual) || 0), 0);
}

function fmt(n) { return Number(n).toLocaleString('en-US'); }

/* ------------------------------------------------------------------ 01 Tonight? no — Today */
export function todayScreen({ state, ui }) {
  const hots = habitsOnTarget(state);
  const cards = state.habits.map((h) => habitCard({
    habit: h,
    stats: habitStats(state, h.id),
    canUndo: state.checkIns.some((c) => c.habitId === h.id && c.localDate === state.today),
  })).join('');

  const emptyState = state.habits.length === 0 ? `
    <div class="emptycard">
      <div class="emptyart">${icon('spark')}</div>
      <div class="emptytitle">No habits yet</div>
      <div class="emptysub">Start with one small thing you can repeat.</div>
      ${button({ label: '+ New habit', variant: 'check', action: 'nav', data: { to: 'new-habit' } })}
    </div>` : '';

  return `
  <div class="content">
    <div class="toprow"><span class="date">${prettyDate(state.today)}</span></div>
    <h1 class="h1">Today</h1>
    <p class="lede"><span data-greeting>${greeting(new Date().getHours())}</span>. A little, every day.</p>

    ${heroToday({ met: hots.met, total: hots.total, shortDate: shortDate(state.today) })}

    ${ui.banner ? errorBanner({ text: ui.banner.text, retry: !!ui.banner.retry }) : ''}

    <div class="sechead"><h2>Daily habits</h2>
      ${button({ label: '+ New habit', variant: 'new', action: 'nav', data: { to: 'new-habit' } })}
    </div>
    ${emptyState || cards}

    <div class="logrow2">
      ${artTile('workout', totalWorkoutMinutes(state), 'min')}
      ${artTile('meal', fmt(todayCalories(state)), 'kcal')}
    </div>

    ${tabBar('today')}
  </div>`;
}

/* ------------------------------------------------------------------ 02 New habit */
export function newHabitScreen({ state, ui }) {
  const f = ui.forms.habit;
  const err = (field) => (ui.formError && ui.formError.field === field) ? fieldError(ui.formError.msg) : '';
  const opt = (value, label, hint = '') => `
    <label class="opt">
      <input type="radio" name="reminder" value="${value}" ${f.reminder === value ? 'checked' : ''}>
      <span class="radio"></span><span>${label}</span>${hint ? `<small>${hint}</small>` : ''}
    </label>`;

  return `
  <div class="content">
    <div class="toprow">
      ${button({ label: icon('back'), variant: 'roundbtn', action: 'nav', data: { to: 'today' }, ariaLabel: 'Back to Today' })}
      <span class="date">NEW HABIT</span><span style="width:34px"></span>
    </div>
    <h1 class="h1" style="font-size:36px;margin-top:18px">Small steps,<br>every day.</h1>
    <p class="lede">Name it, choose a daily target, pick when to be reminded.</p>

    <label class="fieldlabel" for="habitName">HABIT NAME</label>
    <input class="input ${ui.formError && ui.formError.field === 'name' ? 'invalid' : ''}" id="habitName" name="habitName"
      data-bind="habit.name" value="${f.name.replace(/"/g, '&quot;')}" placeholder="e.g. Drink Water" autocomplete="off" spellcheck="false">
    ${err('name')}
    <div class="helper">We’ll trim extra spaces. Two habits cannot share a name.</div>

    <label class="fieldlabel" for="habitTarget">DAILY TARGET</label>
    <div class="stepper">
      <button type="button" class="stepbtn" data-action="step-target" data-delta="-1" aria-label="Decrease target">−</button>
      <div class="steppan"><b>${Number(f.target) || 1}</b><span>times a day</span></div>
      <button type="button" class="stepbtn" data-action="step-target" data-delta="1" aria-label="Increase target">+</button>
    </div>
    ${err('target')}

    <span class="fieldlabel">REMIND ME</span>
    <div class="options">
      ${opt('none', 'No reminder', 'Default')}
      ${opt('meal', 'After a meal')}
      ${opt('workout', 'After a workout')}
    </div>

    <div class="helper" style="margin-top:10px">You can still tap <b style="color:var(--ink)">Check in</b> from Home at any time.</div>

    ${button({ label: 'Save habit', variant: 'primary', action: 'save-habit' })}
    <div style="height:24px"></div>
  </div>`;
}

/* ------------------------------------------------------------------ 03 Reminder sheet preview */
export function reminderPreviewScreen({ state, ui }) {
  // Preview uses the first habit whose reminder matches — or just the first habit.
  const habit = state.habits.find((h) => h.reminder !== 'none') || state.habits[0];
  if (!habit) return todayScreen({ state, ui });
  const stats = habitStats(state, habit.id);
  return `
  <div class="content previewBg">
    <div class="toprow"><span class="date">${prettyDate(state.today)}</span></div>
    <h1 class="h1">Today</h1>
    <p class="lede"><span data-greeting>${greeting(new Date().getHours())}</span>. A little, every day.</p>
    <div class="hero2"><img class="heroImg" src="assets/photos/hero_sunrise.jpg" alt=""><div class="hcontent"></div></div>
    <div class="ghostcard"></div><div class="ghostcard2"></div>
  </div>
  ${reminderSheet({ habit, stats, cue: habit.reminder === 'workout' ? 'workout' : 'meal' })}`;
}

/* ------------------------------------------------------------------ 04 Diet */
export function dietScreen({ state, ui }) {
  const total = todayCalories(state);
  const target = 2000;
  const pct = Math.min(100, Math.round((total / target) * 100));
  const meals = state.meals.filter((m) => m.date === state.today);
  const rows = meals.map((m) => `
    <div class="meal"><span class="mpill ${m.type === 'breakfast' ? 'mb' : m.type === 'lunch' ? 'ml' : 'md'}">${M_LABEL[m.type].toUpperCase()}</span>
      <span class="mname">${escapeText(m.name)}</span><span class="mcal">${m.calories === null ? '—' : fmt(m.calories) + ' kcal'}</span></div>`).join('');
  const f = ui.forms.meal;
  const seg = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']].map(([v, l]) =>
    `<label><input type="radio" name="mealType" value="${v}" ${f.mealType === v ? 'checked' : ''}><span>${l}</span></label>`).join('');

  return `
  <div class="content">
    <div class="minitop">
      ${button({ label: icon('back'), variant: 'roundbtn', action: 'nav', data: { to: 'today' }, ariaLabel: 'Back to Today' })}
      <span class="date">TODAY · 19 DEC</span><span style="width:34px"></span>
    </div>
    <h1 class="h1" style="margin-top:12px">Diet</h1>

    <div class="calcard">
      <div class="kicker" style="color:#BBD2C1">CALORIES TODAY</div>
      <div class="calrow"><b>${fmt(total)}</b><span>/ ${fmt(target)} kcal</span></div>
      <div class="calbar"><i style="width:${pct}%"></i></div>
      <div class="calfoot"><span>Breakfast + lunch${meals.length > 2 ? ' + more' : ''}</span><span>${fmt(Math.max(target - total, 0))} left</span></div>
    </div>

    <div class="sechead"><h2>Meals</h2><span style="font-size:11px;color:#5B6D61">${meals.length} logged</span></div>
    <div style="padding:0 2px">${rows || '<div class="helper" style="margin:8px 2px">No meals logged today yet.</div>'}</div>

    <div class="formcard" style="margin-top:9px">
      <h3>Add a meal</h3>
      <div class="seg">${seg}</div>
      <label class="fieldlab" for="foodName">FOOD NAME</label>
      <input class="inp" id="foodName" data-bind="meal.foodName" value="${escapeAttr(f.foodName)}" placeholder="e.g. Porridge" autocomplete="off">
      <label class="fieldlab" for="calories">CALORIES <span style="letter-spacing:0;font-weight:600;color:#8A9A8E">(optional)</span></label>
      <input class="inp" id="calories" data-bind="meal.calories" value="${escapeAttr(f.calories)}" placeholder="e.g. 350" inputmode="numeric" autocomplete="off">
      <div class="helper" style="margin-top:4px">Leave blank if you’re not sure — it won’t add to the total.</div>
      ${ui.formError ? fieldError(ui.formError.msg) : ''}
      ${button({ label: 'Save meal', variant: 'savebtn', action: 'save-meal' })}
    </div>
    ${tabBar('diet')}
  </div>`;
}

/* ------------------------------------------------------------------ 05 Training */
export function trainingScreen({ state, ui }) {
  const list = state.workouts.filter((w) => w.date === state.today);
  const main = list.find((w) => w.status === 'completed') || list[0];
  const f = ui.forms.workout;
  const seg = [['aerobic', 'Aerobic'], ['anaerobic', 'Anaerobic']].map(([v, l]) =>
    `<label><input type="radio" name="activityType" value="${v}" ${f.activityType === v ? 'checked' : ''}><span>${l}</span></label>`).join('');

  let mainCard = '';
  if (main) {
    const diff = main.actual !== null && main.planned !== null ? main.planned - main.actual : null;
    mainCard = `
    <div class="trcard">
      <div class="trcard-left">
        <div class="trhead" style="display:flex;align-items:center;gap:9px">
          <div class="tricon">${icon('dumbbell')}</div>
          <div><div class="trname">${escapeText(main.name)}</div><div class="trsub">${main.type === 'aerobic' ? 'Aerobic' : 'Anaerobic'}${main.status === 'skipped' ? ' · skipped' : main.actual === null ? ' · planned' : ' · completed'}</div></div>
        </div>
        <div class="trnums">
          <div><b>${main.planned === null ? '—' : main.planned}</b><span>PLANNED</span></div>
          <div><b>${main.actual === null ? '—' : main.actual}</b><span>DONE</span></div>
          <div class="diff"><b>${diff === null ? '—' : (diff > 0 ? '−' : diff < 0 ? '+' : '') + Math.abs(diff)}</b><span>${diff === null ? 'NO PLAN' : diff > 0 ? 'BEHIND PLAN' : diff < 0 ? 'AHEAD' : 'ON PLAN'}</span></div>
        </div>
      </div>
    </div>`;
  } else {
    mainCard = `<div class="helper" style="margin:10px 2px">No activity logged today yet.</div>`;
  }

  return `
  <div class="content">
    <div class="minitop">
      ${button({ label: icon('back'), variant: 'roundbtn', action: 'nav', data: { to: 'today' }, ariaLabel: 'Back to Today' })}
      <span class="date">TODAY · 19 DEC</span><span style="width:34px"></span>
    </div>
    <h1 class="h1" style="margin-top:12px">Training</h1>
    ${mainCard}

    <div class="formcard" style="margin-top:12px">
      <h3>${list.length ? 'Add an activity' : 'Log an activity'}</h3>
      <div class="seg pine">${seg}</div>
      <label class="fieldlab" for="activityName">ACTIVITY NAME</label>
      <input class="inp" id="activityName" data-bind="workout.name" value="${escapeAttr(f.name)}" placeholder="e.g. Riverside run" autocomplete="off">
      <div class="two">
        <div><label class="fieldlab" for="plannedMin">PLANNED (MIN)</label>
          <input class="inp" id="plannedMin" data-bind="workout.planned" value="${escapeAttr(f.planned)}" placeholder="e.g. 30" inputmode="numeric"></div>
        <div><label class="fieldlab" for="actualMin">ACTUAL (MIN)</label>
          <input class="inp" id="actualMin" data-bind="workout.actual" value="${escapeAttr(f.actual)}" placeholder="e.g. 20" inputmode="numeric"></div>
      </div>
      ${ui.formError ? fieldError(ui.formError.msg) : ''}
      ${button({ label: 'Save activity', variant: 'savebtn', action: 'save-workout' })}
    </div>

    <div class="warnbar">${icon('clock')}<div><b>Skip this workout?</b> If you enter 0 minutes we ask first.</div></div>
    ${tabBar('training')}
  </div>`;
}

/* ------------------------------------------------------------------ 06 States */
export function statesScreen({ state, ui }) {
  return `
  <div class="content">
    <div class="toprow"><span class="date">UI STATES · SPRINT 2</span></div>
    <h1 class="sectitle">Every state<br>has words.</h1>
    <p class="secsub">Colour is only the second signal. All copy in English.</p>

    <div class="statecard">
      <span class="stname">EMPTY</span>
      <div class="stbody">No habits yet.<small>Start with one small thing you can repeat.</small></div>
      ${button({ label: '+ New habit', variant: 'stbtn', action: 'nav', data: { to: 'new-habit' } })}
    </div>
    <div class="statecard loading">
      <span class="stname">LOADING</span><span class="sdot"></span>
      <div class="stbody">Saving your check-in…<small>Check in is disabled while saving.</small></div>
    </div>
    <div class="statecard success">
      <span class="stname">SUCCESS</span>
      <div class="stbody">Checked in. Drink Water is 1 of 3.<small>Week and month update after the save.</small></div>
      <span class="stbtn ghost">Undo</span>
    </div>
    <div class="statecard warning">
      <span class="stname">WARNING</span>
      <div class="stbody">Skip this workout?<small>You entered 0 minutes. Save as skipped?</small></div>
      <span class="stbtn">Skip</span>
    </div>
    <div class="statecard error">
      <span class="stname">ERROR</span>
      <div class="stbody">Couldn’t save your check-in.<small>You’re still at 1 of 3. Your input is safe.</small></div>
      <span class="stbtn">Retry</span>
    </div>

    <div class="aftundo">
      <div class="kicker" style="color:#BBD2C1">AFTER AN UNDO</div>
      <div style="font-size:13px;line-height:1.35;margin-top:4px">Undo removes today’s <b>latest</b> check-in. At 0 it is off; below target, the next qualifying activity can prompt again.</div>
    </div>

    <div class="democtl">
      <div class="democtl-row"><b>Demo controls</b><span>mock store</span></div>
      <label class="democtl-check"><input type="checkbox" data-action="toggle-fail" ${state.debug && state.debug.failNextCheckIn ? 'checked' : ''}> Next check-in fails (to see Retry)</label>
      <button type="button" class="democtl-btn" data-action="reset-demo">Reset sample data</button>
    </div>
    <div style="margin-top:auto;padding-bottom:14px;font-size:10px;letter-spacing:.1em;color:#7C8D82;font-weight:700">CHECK-IN → SAVE → RECHECK: THE SAME RULES EVERYWHERE</div>
  </div>`;
}

/* ------------------------------------------------------------------ Progress (extra route for the tabbar) */
export function progressScreen({ state, ui }) {
  const days = weekKeys(state.today);
  const d = parseDateKey(days[0]);
  const wd = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const range = `${days[0].slice(8)} ${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()]} – ${days[6].slice(8)} ${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][parseDateKey(days[6]).getMonth()]}`;

  const rows = state.habits.map((h) => {
    const counts = days.map((k) => checkInsFor(state, h.id, k).length);
    const st = habitStats(state, h.id);
    const bars = days.map((k, i) => {
      const hit = counts[i] >= h.dailyTarget;
      return `<div class="pcol"><div class="pbar"><i style="height:${Math.min(100, Math.round((counts[i] / h.dailyTarget) * 100))}%" class="${hit ? 'hit' : ''}"></i></div><span class="${k === state.today ? 'on' : ''}">${wd[parseDateKey(k).getDay()][0]}</span></div>`;
    }).join('');
    return `<div class="progcard">
      <div class="proghead"><span class="hname2">${escapeText(h.name)}</span><span class="chip2"><b>${st.weekDays}</b> / 7 days this week</span></div>
      <div class="pbars">${bars}</div>
      <div class="goalrow"><span class="gl">Goal days</span><span class="chip2"><b>${st.monthDays}</b> days this month</span></div>
    </div>`;
  }).join('');

  return `
  <div class="content">
    <div class="toprow"><span class="date">${range}</span><span class="avatar">JA</span></div>
    <h1 class="h1">Progress</h1>
    <p class="lede">Days on target · one day counts once, even 4/3.</p>
    ${rows || '<div class="helper">No habits yet.</div>'}
    ${tabBar('progress')}
  </div>`;
}

/* ------------------------------------------------------------------ Habit calendar (opened from a habit name) */
export function historyScreen({ state, ui }) {
  const entry = ui.history;
  const habit = entry && state.habits.find((h) => h.id === entry.id);
  if (!entry || !habit) return todayScreen({ state, ui });

  const month = entry.month || state.today.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const offset = (first.getDay() + 6) % 7; // Monday-first calendar
  const totalDays = new Date(y, m, 0).getDate();
  const monthLabel = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  const counts = new Map();
  for (const c of state.checkIns) {
    if (c.habitId === habit.id && c.localDate.startsWith(month + '-')) {
      counts.set(c.localDate, (counts.get(c.localDate) || 0) + 1);
    }
  }

  let metDays = 0;
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push('<span class="hcell is-empty" aria-hidden="true"></span>');
  for (let day = 1; day <= totalDays; day += 1) {
    const key = `${month}-${String(day).padStart(2, '0')}`;
    const n = counts.get(key) || 0;
    const hit = n >= habit.dailyTarget;
    if (hit) metDays += 1;
    const cls = hit ? 'met' : n > 0 ? 'part' : '';
    cells.push(`<span class="hcell ${cls}${key === state.today ? ' today' : ''}" aria-label="${day} ${monthLabel}: ${n} of ${habit.dailyTarget}">${day}</span>`);
  }
  for (let i = 0; i < (7 - ((offset + totalDays) % 7)) % 7; i += 1) cells.push('<span class="hcell is-empty" aria-hidden="true"></span>');

  const cue = habit.reminder === 'meal' ? 'After a meal'
    : habit.reminder === 'workout' ? 'After a workout' : 'No reminder';
  // Always read today's records from state directly — `counts` only contains
  // the month being viewed, so switching the calendar month must not change
  // the "today" summary card (reviewer feedback 2026-12-20).
  const todayN = todayCount(state, habit.id);

  return `
  <div class="content history-screen">
    <div class="toprow">
      ${button({ label: icon('back'), variant: 'roundbtn', action: 'history-back', ariaLabel: 'Back to Today' })}
      <span class="date">HABIT HISTORY</span><span style="width:34px"></span>
    </div>
    <h1 class="h1" style="font-size:38px;margin-top:10px">${escapeText(habit.name)}</h1>
    <p class="lede">${habit.dailyTarget} ${habit.dailyTarget === 1 ? 'time' : 'times'} a day · ${cue}</p>

    <div class="histcard">
      <div class="histhead">
        <button type="button" class="histstep" data-action="history-month" data-delta="-1" aria-label="Previous month">${icon('back')}</button>
        <b>${monthLabel}</b>
        <button type="button" class="histstep" data-action="history-month" data-delta="1" aria-label="Next month">${icon('chev')}</button>
      </div>
      <div class="histdow">${['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="histgrid">${cells.join('')}</div>
      <div class="histlegend">
        <span><i class="hdot met"></i>Goal met</span>
        <span><i class="hdot part"></i>Below target</span>
        <span><i class="hdot"></i>No check-in</span>
      </div>
    </div>

    <div class="histstats">
      <div><b>${metDays}</b><span>goal days · ${monthLabel}</span></div>
      <div><b>${todayN} / ${habit.dailyTarget}</b><span>today · ${todayN >= habit.dailyTarget ? 'goal met' : 'in progress'}</span></div>
    </div>
    ${tabBar('today')}
  </div>`;
}

function escapeText(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function escapeAttr(s) { return escapeText(s).replace(/"/g, '&quot;'); }

export function screenFor(route, ctx) {
  switch (route) {
    case 'new-habit': return newHabitScreen(ctx);
    case 'reminder': return reminderPreviewScreen(ctx);
    case 'diet': return dietScreen(ctx);
    case 'training': return trainingScreen(ctx);
    case 'states': return statesScreen(ctx);
    case 'progress': return progressScreen(ctx);
    case 'history': return historyScreen(ctx);
    default: return todayScreen(ctx);
  }
}
