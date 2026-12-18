# garmlink server

Privacy-focused Garmin Connect MCP server for triathlon training (~50 tools:
daily health, activity analysis, training load, per-sport analysis, workout
creation). Remote MCP server over HTTPS, streamable-HTTP transport, deployed to
Google Cloud Run (scales to zero). Lives in `server/` of the garmlink monorepo;
the root `CLAUDE.md` says how it connects to `web/` and the plan. Run every
command below from `server/`.

## Python 3.12 only

Not optional. `garminconnect` 0.3.3+ requires 3.12; a 3.11 interpreter silently
resolves to 0.3.2 — a *different library* with different return types from the
one CI and production run.

```bash
python3.12 -m venv .venv
.venv/bin/pip install -e .
```

## Tests

CI runs the test files directly as scripts (not `pytest`). Run the same set:

```bash
.venv/bin/python tests/test_garmin_contract.py
.venv/bin/python tests/test_critical_fixes.py
.venv/bin/python tests/test_auth_lifecycle.py
.venv/bin/python tests/test_token_persistence.py
.venv/bin/python tests/test_auth_provider.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_workout_builder.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_tool_dispatch.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_prompts.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_logging.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_coaching.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_recovery.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_schedule.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_changes.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_ease.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_plan_store.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_analyses.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_checkins.py
GARMIN_EMAIL=x@y.z ALLOW_UNAUTHENTICATED=1 .venv/bin/python tests/test_game.py
```

Real tokens in `~/.garminconnect` mean a careless test client hits the **live**
Garmin API. Tests patch the `GarminClient` constructor to prevent this — follow
that pattern in any new test.

The same goes for the plan. `PLAN_BACKEND` defaults to `firestore`, so a test
that touches the plan tools without choosing a backend reaches the **live**
plan whenever the machine has Google credentials (`gcloud auth
application-default login`). Every such test either sets
`PLAN_BACKEND=github` with mocked HTTP (`test_training_plan.py` and friends) or
injects a `MemoryStore` through `set_plan_store` (`test_plan_store.py`). To
check that none slips through, run the suite with
`GOOGLE_APPLICATION_CREDENTIALS=/nonexistent` set.

## Dependencies

Every pin in `pyproject.toml` is deliberate and commented — `garminconnect`,
`google-cloud-firestore`, and `py-key-value-aio` are exact-pinned because each
has already broken this project. Don't bump without reading the comment and
checking CI + the Docker image (both 3.12).

## Layout

- `src/garmlink/server.py` — FastMCP app, tool/prompt registration.
- `src/garmlink/tools/` — one module per sport/domain (`running.py`,
  `cycling.py`, `swimming.py`, `strength.py`, `daily.py`, `training.py`,
  `insights.py`, `coaching.py`, `workouts.py`, `plan.py`).
- `tools/coaching.py` — the computed coaching primitives (session counts,
  progression check, intensity distribution, recovery trend). Arithmetic only;
  the judgement stays in `prompts.py`. Everything else in `tools/` hands Garmin's
  payload to the model with a `note` telling it what to work out, which is the
  right split for judgement and the wrong one for a mean.
- `sports.py` — the Garmin activity vocabulary and unit conversions, shared so
  the tools cannot disagree. `virtual_ride` is cycling (read literally it matches
  no bike substring, and bike volume then reads far too low); set weight is in
  grams, distance in metres.
- `recovery.py` — one-day sleep, HRV, battery and stress summaries, and the rule
  behind `suggest_recovery`. Pure functions.
- `tools/plan.py` — reads/writes the plan, from one of two homes chosen by
  `PLAN_BACKEND`: `firestore` (default, live since Dec 16, 2026) is
  `plan_store.py`; `github` is a repo via the GitHub Contents API (the old home,
  `knahsirV/training-plan`, is retired). Same tools, same answers either
  way; `sha` is a git blob sha or a version (`v12`). The document is **split across three files** (`content/plan.md`,
  `reference.md`, `log.md`); `get_training_plan` returns them joined plus a
  `parts` list carrying each file's own `sha`, and `update_training_plan` takes a
  `path` and writes one part per call. Only the primary part is required to exist
  or to carry an H1.

  **This module deliberately does not parse the plan.** It
  hardcodes no heading, section or table name, so the document can be
  reorganised without touching the server — a validator that knew the shape
  would need editing every time the shape changed. Structure is read in two
  places only: `web/plan-lib/plan.ts`, and `schedule.py` here.
- `schedule.py` — what the plan says for a day, and whether it was done. Pure. It
  binds tables by column name, like `web/plan-lib/plan.ts`, and returns None for anything it
  cannot read. Change a table's columns and both need to know.
- `plan_store.py` — the plan in Firestore: the three parts with a version each,
  a copy of every version, and a frozen record of every past day. **Freeze on
  write**: before a write changes the text, each day since the last freeze is
  recorded from the text that stood on it; later days read the current text.
  Every write is one transaction, so a change and its log line land together.
  `scripts/migrate_plan.py` imports the plan and its day-by-day history from a
  training-plan clone (dry run unless `--write`).
- `tools/today.py` — `get_today` and `get_plan_vs_actual`. Past days are judged by
  the plan **as it stood that day**: the frozen day records on Firestore, the plan
  repo's commit history on GitHub.
- `plan_edit.py` — moving or skipping one session as an edit to the plan's text.
  Pure. It only ever writes the "Date / Session" table; the template stays as is.
- `tools/changes.py` — `preview_session_change` and `apply_session_change`: the
  plan, the log and the Garmin calendar in one approved change (plan and log in
  one transaction on Firestore). The `token` ties
  the write to the preview: if the plan or calendar moved since, it refuses. The
  order of the writes is what makes a failure recoverable, so keep it.
- `tools/ease.py` — `preview_eased_run` and `apply_eased_run`: one run made
  easy and shorter on a day recovery says easy, by the fixed rule in
  `plan_edit.ease` (80% of the distance to the half mile, at least 1.5 mi, an HR
  alert above the plan's easy cap). It saves a new Garmin workout and swaps it
  onto the calendar; the old workout stays saved. Same token and write order as
  `changes.py`.
- `tools/analyses.py` — saved run analyses in Firestore (`run_analyses`):
  `save_run_analysis`, `set_run_analysis_response`, `get_run_analyses`. Only
  what nothing else can return: Claude's wording about an activity and the
  athlete's response to its suggestion. Separate from the plan and its log. The
  wording is health data, so its arguments are opaque in the log.
- `tools/checkins.py` — pain check-ins in Firestore (`pain_checkins`):
  `save_pain_checkin`, `get_pain_checkins`, and `pain_call`, the pure rule
  `get_today` folds into the call (4 or more out of 10 yesterday or today, or
  the same spot two days running, makes it easy; 7 or more, rest). Pain is in no
  Garmin reading, so this is its only record. Every argument but the date and
  moment is opaque in the log.
- `game.py` — the training game's rules, pure: XP for following the call (the
  same for train, easy or rest), a pending bonus for going beyond it that clears
  or turns into a foul over the next three mornings, records, milestone measures
  and the level. The header docstring says why each rule is shaped as it is.
- `tools/game.py` — `get_game`: judges each week from the plan as it stood,
  Garmin, that morning's recovery call and the pain check-ins, and keeps each
  settled week in Firestore (`game_weeks`), a cache keyed by `RULES_VERSION`.
  Recovery is fetched only for days it changes. The plan's Milestones table
  (Phase, Milestone, Measure) is read here only, in `schedule.milestones`.
- `auth_provider.py` / `auth.py` / `tokens.py` — GitHub OAuth for connector
  users; Garmin token storage (Firestore in prod, file locally).

## Deploy

Push to `main` touching `server/**` → `.github/workflows/deploy-server.yml` → Cloud Run, via Workload
Identity Federation (no stored Google credential). `workflow_dispatch` also
available.

## Logging & privacy

One structured line per event (`tool.call` is the key one). **Never logged:**
tool results (the health data this server protects) and presented credentials on
rejected requests. Args/errors pass through a redactor that strips token-shaped
strings — keep event names short enough to survive it.

Config: copy `.env.example`. `ALLOW_UNAUTHENTICATED=1` skips the five OAuth vars
for localhost only.

## Access

GitHub OAuth, then an allowlist of numeric GitHub **account IDs**
(`GITHUB_ALLOWED_USER_IDS`), checked on every request and failing closed. IDs,
not logins: a renamed account frees its login for anyone to register.
