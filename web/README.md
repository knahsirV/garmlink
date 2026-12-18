# Training today

The source of the "Training today" page: a claude.ai artifact that reads the plan
and Garmin live through the Garmlink connector, and can move or skip a session.
It is published from Claude, not by GitHub Pages.

```bash
pnpm install
pnpm build      # writes dist/training-today.html, the file to publish
pnpm check      # opens it with invented data; needs Playwright + Chromium
```

To publish, ask Claude to update the existing "Training today" artifact with
`dist/training-today.html`. Keep the same artifact so its link and permissions
stay. It declares these Garmlink tools: `get_today`, `get_plan_vs_actual`,
`get_training_plan`, `get_session_counts`, `get_progression_check`,
`get_recovery_trend`, `preview_session_change`, `apply_session_change`,
`get_activity`, `get_activity_splits`, `get_activities`, `get_run_analyses`,
`save_run_analysis`, `set_run_analysis_response`, `preview_eased_run`,
`apply_eased_run`, `save_pain_checkin`, `get_game`; and `sample`, to ask Claude
for a run analysis. Declare a new tool before publishing the code that calls it.

| File | Role |
|------|------|
| `src/store.js` | All data, and every call to Garmlink. No markup |
| `src/Now.jsx`, `Week.jsx`, `Stats.jsx` | One per tab |
| `src/Change.jsx` | Move or skip as a sheet: choose, check, save |
| `src/ease.js`, `Ease.jsx` | Keep it easy: the eased run's preview, then the plan, log and watch written once |
| `src/desk.js` | The laptop layout, from 1024px: `App.jsx` draws one top bar, Now and Week side by side, and Stats across the width. Screens read `useDesk()` to leave out what the bar already shows |
| `src/Game.jsx` | The game: the level pill in every header, one unseen update at a time on Now (seen ones are remembered on this device), the level ring and this week's XP by source on Stats, and milestones under each roadmap phase. `get_game` works it all out; the store asks again until it has caught up on the history |
| `src/checkin.js`, `Checkin.jsx` | Pain check-ins after a session and the next morning: any pain, where, which side, and how bad in words, saved once. `get_today` returns the recent ones and has already turned the call easy for a bad report |
| `src/analysis.js`, `Analysis.jsx` | Analyze this run: gathers the run from Garmlink, asks Claude, saves the analysis once |
| `src/ui.jsx`, `Header.jsx` | Shared pieces: dot numerals, steps, notes, buttons, the sheet, the sliding tab indicator |
| `src/swipe.js` | Swiping between the phone's tabs: the page follows the finger, the next tab rides in beside it under the still header, the tab pill and label colours travel with it, and a flick is projected to choose where it lands |
| `src/spring.js` | The one spring (damping ratio + response, Apple's terms), flick projection and rubber-banding. Sheets move only through it |
| `src/icons.jsx` | Phosphor icons (bold), inlined. Add one by its Phosphor name |
| `src/theme.css` | The whole look, from `DESIGN.md`. Fonts come from `assets/fonts/`, inlined at build |
| `design/` | The visual design (`visual-training-today.html`) and its decision log |
| `scripts/` | Packing, and the check with its sample data |
| `plan-lib/` | The markdown plan parser and renderer, with their tests |
| `vendor/` | `marked`, vendored and pinned, used by `plan-lib/` |

- **The plan parser lives in `plan-lib/`.** Copied from training-plan's web app,
  which is being retired. The page imports `plan-lib/plan.js` and `markdown.js`. Its tests: `cd plan-lib && npm test` (they read the invented
  plan in `scripts/sample-plan/`, never the real one). `server/src/garmlink/schedule.py`
  reads the same tables, so a change to a table's columns needs both.
- **The look is `DESIGN.md`, built in `src/theme.css`.** Light only. The page
  loads nothing from the network: fonts and icons are inlined, and the check
  fails on any fetch.
- **A write is sent once.** `apply_session_change`, `save_run_analysis`,
  `set_run_analysis_response`, `apply_eased_run` and `save_pain_checkin` are never retried by themselves: a lost answer may
  still have been saved.
- **No real readings here.** The repository is public, so `scripts/sample.json`
  is invented. Never replace it with answers from Garmlink.
