# Training today

The source of the "Training today" page: a claude.ai artifact that reads the plan
and Garmin live through the Garmlink connector, and can move or skip a session.
It is published from Claude, not by GitHub Pages.

Svelte 5 and TypeScript, built by Vite into one file.

```bash
pnpm install
pnpm build      # writes dist/training-today.html, the file to publish
pnpm typecheck  # svelte-check over the page and plan-lib; warnings fail it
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
| `src/store.svelte.ts` | All data, and every call to Garmlink. No markup. `state` and the answers are Svelte state, so a screen redraws whatever it read that changed |
| `src/types.ts` | The shapes of Garmlink's answers as the page reads them, and of its sheets' state |
| `src/Now.svelte`, `Week.svelte`, `Stats.svelte` | One per tab. `race.ts` finds the next race and Garmin's estimate for the Stats tile |
| `src/ChangeSheet.svelte` | Move or skip as a sheet: choose, check, save. `SavedNote.svelte` says what a save did |
| `src/ease.svelte.ts`, `EaseButton.svelte`, `EaseSheet.svelte` | Keep it easy: the eased run's preview, then the plan, log and watch written once |
| `src/desk.svelte.ts` | The laptop layout, from 1024px: `App.svelte` draws one top bar, Now and Week side by side, and Stats across the width. Screens read `isDesk()` to leave out what the bar already shows |
| `src/game.svelte.ts`, `LevelPill`, `GameUpdate`, `LevelRing`, `Milestones` | The game: the level pill in every header, one unseen update at a time on Now (seen ones are remembered on this device), the level ring and this week's XP by source on Stats, and milestones under each roadmap phase. `get_game` works it all out; the store asks again until it has caught up on the history |
| `src/checkin.svelte.ts`, `CheckinSheet.svelte`, `HowBad.svelte` | Pain check-ins after a session and the next morning: any pain, where, which side, and how bad in words, saved once. `get_today` returns the recent ones and has already turned the call easy for a bad report |
| `src/analysis.svelte.ts`, `AnalysisSheet.svelte`, `AnalyzeLink.svelte` | Analyze this run: gathers the run from Garmlink, asks Claude, saves the analysis once |
| `src/Sheet.svelte`, `linger.svelte.ts` | The one bottom sheet, and what keeps its last state drawn while it leaves |
| `src/Dot`, `Steps`, `Note`, `Bullets`, `Pill`, `Link`, `DotBar`, `Tile`, `When` (`.svelte`), `indicator.ts`, `ui.ts` | Shared pieces: dot numerals, steps, notes, buttons, the header line, the sliding tab indicator |
| `src/swipe.svelte.ts` | Swiping between the phone's tabs: the page follows the finger, the next tab rides in beside it under the still header, the tab pill and label colours travel with it, and a flick is projected to choose where it lands |
| `src/spring.ts` | The one spring (damping ratio + response, Apple's terms), flick projection and rubber-banding. Sheets move only through it |
| `src/icons.ts`, `Icon.svelte` | Phosphor icons (bold), inlined. Add one by its Phosphor name |
| `src/theme.css` | The whole look, from `DESIGN.md`. Fonts come from `assets/fonts/`, inlined at build. Components use it as is, with no scoped styles |
| `design/` | The visual design (`visual-training-today.html`) and its decision log |
| `scripts/` | Packing (`pack.mjs` wraps Vite's one-file build in the page's own head), and the check with its sample data |
| `plan-lib/` | The markdown plan parser and renderer, with their tests |
| `vendor/` | `marked`, vendored and pinned, used by `plan-lib/` |

- **The plan parser lives in `plan-lib/`.** Copied from training-plan's web app,
  which is being retired. The page imports `plan-lib/plan.ts` and `markdown.ts`. The tests and the old renderer in `render/` stay JavaScript and import the `.ts` files directly, which needs Node 22.18 or later. Its tests: `cd plan-lib && npm test` (they read the invented
  plan in `scripts/sample-plan/`, never the real one). `server/src/garmlink/schedule.py`
  reads the same tables, so a change to a table's columns needs both.
- **The look is `DESIGN.md`, built in `src/theme.css`.** Light only. The page
  loads nothing from the network: fonts and icons are inlined, and the check
  fails on any fetch.
- **A write is sent once.** `apply_session_change`, `save_run_analysis`,
  `set_run_analysis_response`, `apply_eased_run` and `save_pain_checkin` are never retried by themselves: a lost answer may
  still have been saved.
- **A republish keeps what was open.** claude.ai reloads an open page when a new
  version is published; `boot()` in `src/store.svelte.ts` hands the tab, day, week
  and any open sheet to `claude.hot` and takes them back on the next load. Only a
  sheet at rest travels: one caught mid-read comes back a step earlier or closed,
  and one caught mid-write closes with a note that it may or may not have saved.
- **No real readings here.** The repository is public, so `scripts/sample.json`
  is invented. Never replace it with answers from Garmlink.
