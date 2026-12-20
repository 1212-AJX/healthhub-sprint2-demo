# Component catalogue — Sprint 2 front-end (HealthHub · v3 tokens)

All components are plain functions in `src/components.js` that return HTML strings. They are used by
`src/screens.js` and `src/app.js`; Dave / Jackson can reuse the same classes (or copy a function).

```js
import { habitCard, progressSegments, reminderSheet, button } from './src/components.js';
```

## Tokens — `styles/tokens.css`

| token | value | use |
|---|---|---|
| `--paper` | `#FBF4E8` | app background |
| `--pine` / `--pine-2` | `#123C31` / `#1C4B3D` | headings, primary buttons |
| `--lime` | `#D5F16A` | the one accent for the main action |
| `--lime-soft` `--mint` | `#EDF8C8` `#E3EFD9` | selected option, chips |
| `--ink` / `--sub` | `#14261F` / `#5E6F62` | body text / secondary text |
| `--line` | `#E7DDC8` | hairlines, inputs |
| sunrise | `#FFA381` → `#F3776B` | hero photo (only in the photo) |
| `--warn-*` / `--err-*` | `#FBF0D2/#7A4B00` · `#FBE9E5/#9E2A1E` | warning / error states |
| `--serif` | Georgia, 'Times New Roman', serif | display headings, italic numerals |
| radius | card 26 · input 16 · pill 999 · phone 46 | |
| space | 4 / 8 / 12 / 16 / 20 / 24 | |
| type | display 46 serif 700 · hero number 60 italic · title 17/800 · body 14/400 · label 10/800 | |

**Do not fork colours.** Use `var(--…)` / the existing class names so a future token change touches one file.
Colour is never the only signal: every state carries words (rules §7).

## Exported components (`src/components.js`)

| export | what it renders | used by |
|---|---|---|
| `button({label, variant, action, data, disabled, ariaLabel, title})` | every button; variant maps to `bigbtn`, `bigbtn lime`, `checkbtn`, `checkbtn extra`, `newbtn`, `quiet`, `undobtn` | all screens |
| `habitCard({habit, stats, canUndo})` | Home habit card: icon tile, clickable name + chevron (opens the habit calendar), `2 of 3 · 1 left` or `3 of 3 · Goal met`, reminder cue (`After a meal`), Check in above plain-text Undo (disabled at 0), segmented bar, Goal-day chips | Today |
| `progressSegments(done, target, tone)` | proportional fills, capped at 12 visual segments: `12/24` → 6 on, `5/3` → all 3 on | habitCard |
| `goalChip(n, unit)` | small pill `3 days this week` / `10 days this month` | habitCard |
| `heroToday({met, total, shortDate})` | sunrise photo hero, `1 / 2 habits on target` | Today |
| `artTile(kind, value, unit)` | `Workout 20 min` / `Meals 850 kcal` photo tile with veil + ↗ | Today → Training / Diet |
| `tabBar(active)` | bottom nav: Today · Diet · Training · Progress | Today, Diet, Training, Progress |
| `reminderSheet({habit, stats, cue})` | bottom sheet after meal/workout: pips, `Check in`, `Not now`, fine print | app overlay |
| `skipDialog({name})` | Warning dialog: `Skip this workout?` + Keep editing / Skip workout | Training |
| `toastView(toast)` | success toast, optional Undo, dismiss | app |
| `errorBanner({text, retry})` | inline error with Retry (failed check-in) | Today |
| `fieldError(text)` | inline red form message | forms |
| `icon(name, cls)` | `<svg class="ic"><use href="#i-name"/></svg>` from `src/sprite.js` (drop, stretch, bowl, dumbbell, check, undo, back, home, chart, spark, …) | all |
| `esc(text)` | HTML escape | everywhere |

## Screen compositions (`src/screens.js`)

| route | function | notes |
|---|---|---|
| `today` | `todayScreen({state, ui})` | hero + habits + log tiles + tabbar |
| `new-habit` | `newHabitScreen` | name / target stepper / one-of-three reminder radio; inline errors |
| `reminder` | `reminderPreviewScreen` | preview sheet over faint Today (used by demo switcher) |
| `diet` | `dietScreen` | total card, meals list, Add a meal (segmented type + optional kcal) |
| `training` | `trainingScreen` | main workout 30/20/−10, Add activity, skip warning bar |
| `states` | `statesScreen` | five-state gallery + demo controls (fail next check-in, reset) |
| `progress` | `progressScreen` | 7-day bars + month count per habit |
| `history` | `historyScreen` | Habit calendar opened from a habit name: month switcher, goal-met days, today state, summary cards. Styles in `styles/history.css`. |

## Screen states (copy + tokens)

- **Empty** — illustration `spark`, “No habits yet.”, `+ New habit`.
- **Loading** — `Saving your check-in…` spinner dot; check-in disabled while saving.
- **Success** — toast `Checked in. Drink Water is 1 of 3.` + Undo.
- **Warning** — `Skip this workout?` dialog; cancel keeps input, confirm saves Skipped (no reminder).
- **Error** — `Couldn’t save your check-in. Your count is unchanged.` + Retry.
- **Undo** — toast Undo and the ↶ button; only today's latest record; disabled at 0.
- **Demo switch** — States screen / sidebar checkbox “Next check-in fails” → then Check in.

## Layout notes / gotchas

- `.phone` is fixed 390 × 844. Screen padding is 20 px; don't add another outer margin.
- `.overlay` is absolute inside `.phone`; `.sheet` is bottom-anchored (padding-bottom 24).
- Cards are `.habit2`; don't reintroduce the old `.habit` margins from Sprint 1.
- The two photos are referenced from `assets/photos/…` with relative URLs; copy the folder together.
- `prefers-reduced-motion` not yet themed (no animations used); add if we animate later.
