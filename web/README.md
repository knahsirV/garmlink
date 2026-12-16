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
`get_recovery_trend`, `preview_session_change`, `apply_session_change`.

| File | Role |
|------|------|
| `src/store.js` | All data, and every call to Garmlink. No markup |
| `src/Today.jsx`, `Week.jsx`, `Progress.jsx`, `Plan.jsx` | One per tab |
| `src/Change.jsx` | Move and skip: choose, preview, confirm |
| `src/parts.jsx` | Cards, rings, stat tiles, session rows |
| `src/app-theme.css` | The app's look: `../styles/theme.css` plus this page's pieces |
| `src/layout.css` | Layout only |
| `scripts/` | Packing, and the check with its sample data |
| `plan-lib/` | The markdown plan parser and renderer, with their tests |
| `vendor/` | `marked`, vendored and pinned, used by `plan-lib/` |

- **The plan parser lives in `plan-lib/`.** Copied from training-plan's web app,
  which is being retired. The page imports `plan-lib/plan.js`, `markdown.js` and
  `render/app.js`. Its tests: `cd plan-lib && npm test` (they read the invented
  plan in `scripts/sample-plan/`, never the real one). `server/src/garmlink/schedule.py`
  reads the same tables, so a change to a table's columns needs both.
- **The theme is `src/app-theme.css`.** It began as a copy of training-plan's
  `styles/theme.css`; that copy is retired, so this is now the only one.
- **A write is sent once.** `apply_session_change` is never retried by itself: a
  lost answer may still have been saved.
- **No real readings here.** The repository is public, so `scripts/sample.json`
  is invented. Never replace it with answers from Garmlink.
