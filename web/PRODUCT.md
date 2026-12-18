# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
One endurance athlete (run, bike, swim, strength, mobility) who is also the plan's author and the app's developer. Knows the plan's vocabulary and needs nothing explained. Needs a low cognitive load: every screen carries one primary action, one fact set far larger than the rest, short bullets, taps over typing, and immediate feedback on completed actions. Stats are a real motivator and must read at a glance.

## Product Purpose
"Training today" answers "what do I do now?" from the training plan and Garmin recovery data, lets the athlete move or skip a session safely, gets the day's version of a workout onto the watch, and shows progress (level, stats, roadmap to an Ironman). Success: the athlete opens it, knows what to do today in seconds, and trusts it enough to make small plan changes without asking Claude.

## Positioning
It reads the athlete's own markdown plan against what Garmin says actually happened, and lets recovery change the session. Generic fitness apps show data; this one makes the call.

## Operating Context
Opened on the phone in the morning, on the phone outdoors just before and after a session (daylight, possibly sweaty hands), on the laptop to plan the week, and inside a Claude chat. Workouts start on the watch, never in the app. Deep analysis and plan rewrites happen in Claude chat.

## Capabilities and Constraints
- A claude.ai artifact: one self-contained HTML file (Svelte 5 and TypeScript, built by Vite), no backend of its own, no external fonts or assets loaded at runtime.
- All data through the Garmlink connector; a cold start can take up to a minute; calls can fail on consent or reconnection.
- Writes (plan changes, watch workouts) are previewed, sent once, never retried automatically.
- Light theme only (Paper and signal, with a navy-teal sky); the app ignores the system dark setting.
- Gamified: level and XP, stat tiles with new-best marks, roadmap milestones, pending bonus and fouls. No badges, no streaks.
- Terms: "call" (today's recommendation), "eased", "Move or skip", "On your watch", "Stats", "foul".
- Design source: `design/journey-training-today.md`, `design/wireframes-training-today.html`.

## Brand Commitments
None from the old look: it is fair game and serves only as evidence of what to leave behind.
Must not read as: childish or gamey (a kids' fitness app), clinical (a medical dashboard), or a generic fitness app (dark, neon, ring charts).

## Evidence on Hand
Invented sample data in `scripts/sample.json` and `scripts/sample-plan/`. Never real readings in the repo.

## Product Principles
- One thing per screen: the call, or the miles still planned, or the level, set largest.
- Recovery changes the session, and the screen says so before the prescription.
- Reward capability, never attendance; a missed session is a fact and costs nothing.
- The app acts, Claude reasons.

## Accessibility & Inclusion
low-cognitive-load rules above. High contrast without neon, readable outdoors in daylight. Reduced motion respected (confetti and check animations go static). WCAG AA contrast minimum.

## Run analysis memory

Each analysis starts fresh, so its memory comes from Garmlink. The artifact stores nothing of its own.

**Refetched for every analysis.** The plan and its log (Firestore), and activities, splits, sleep, HRV and recovery (Garmin), through the declared Garmlink tools: usually the analysed activity, comparable recent activities and the recovery trend. Garmin holds nothing before early August 2026, and the analysis names the window it covered.

**Saved analyses, in the service's Firestore.** A collection of its own, separate from the plan document and its adjustment log. Each record holds only what no other tool can return:
- the Garmin activity ID and date it analysed, so its data can be refetched
- Claude's findings and its one-line interpretation, as written
- the suggestion it made, if any
- what the athlete did with it: accepted, dismissed or ignored, and when

No readings are copied into the record beyond what Claude's wording contains. Three Garmlink tools serve the collection (`run_analyses`): `save_run_analysis` appends a record and returns its id, `set_run_analysis_response` records accepted, dismissed or ignored with the time, and `get_run_analyses` lists the most recent, newest first. The artifact saves a record once the analysis is shown, and sets the response when the athlete acts on the suggestion; like every write, each is sent once and never retried. Each new analysis sends the last several records with the refetched data, so Claude can spot a pattern across runs and doesn't contradict an earlier call without saying why. A Claude chat can read the same records through the connector.

## Feel and effort come from the watch

After an activity the watch asks how it felt (very weak to very strong) and the perceived effort (1–10, shown with words). Garmin stores them on the activity as `directWorkoutFeel` (0–100 in steps of 25) and `directWorkoutRpe` (10–100). The app never asks them again: How it felt shows the answers as one line, in words, and asks only about pain, which Garmin does not ask. The run analysis and the next morning's call read them against the session's intent: an easy run that felt hard, or a weak feel on consecutive days, counts as a fatigue signal. Garmin's activity list leaves them out, so Garmlink reads them from an activity's details: `get_activity` returns `feel` (the watch's word) and `effort` (1–10, with `effort_label`), and `get_today` adds them to the day's finished activities. Both are absent when the questions were skipped.
