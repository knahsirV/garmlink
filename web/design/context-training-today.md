# Training today — UX redesign

## Users
One athlete, also the plan's author and the app's developer, training for endurance events (run, bike, swim, strength, mobility). The athlete knows the plan's structure and vocabulary and edits it through Claude, and does not need it explained.
- The training plan is a markdown document that changes weekly. The athlete's training has drifted far enough from it that the plan alone gives the wrong picture.
- Opens it in four moments: on the phone in the morning to decide the day; on the phone just before and after a session for the steps and then the result; on the laptop to plan the week and look at trends; and beside a Claude chat about training.
- Garmin data starts in early August 2026. Any lookback that reaches past that date undercounts.
- Needs a low cognitive load. Every screen keeps the cognitive load low: one primary action, the one fact that matters set far larger than everything else, short lines and bullets instead of paragraphs, taps instead of typing, and immediate feedback when something is done.
- Stats motivate the athlete, and they need to be readable at a glance.
- Sleep is the readiness signal that matters most. Under 7 hours a night puts progression on hold.

## Product
"Training today" is a claude.ai artifact: React built with Parcel and published as a single HTML file from `garmlink/web/dist/training-today.html`. It has four tabs:
- **Today**: day strip, the day's sessions with steps and mobility, Garmin conflicts, last run, recovery call
- **Week**: core-session and mileage rings, planned against done for each day
- **Progress**: weekly miles chart, long-run ceiling, sleep for the last 7 nights, race predictions
- **Plan**: the plan, reference and log documents, rendered from markdown

It can move or skip a session, always previewing the change before it saves. Every write lands in the plan, its log and Garmin.

## Constraints
- It stays a claude.ai artifact, a single HTML file. All data comes through the Garmlink connector, limited to the tools the artifact declares. It has no backend of its own and keeps only its last good data, in localStorage.
- Garmlink can take up to a minute to answer from a cold start. Calls can fail on approval, consent or reconnection.
- The plan stays plain markdown, and `plan-lib/plan.js` reads its structure by column name. A view cannot depend on anything the markdown cannot express.
- Both repositories are public. No personal data goes into fixtures or samples.
- A write is sent once and never retried automatically.
- The app acts and Claude reasons. The app holds today, the week, move and skip, quick adjustments, and trends you can read at a glance. Deep analysis and rewriting the plan belong to Claude. The page can ask Claude in place through the artifact `sample` capability, or hand a question off to a chat.

## Ethical stance
- The app is gamified as a motivator, and its rewards track real capability, never attendance. Milestones, levels and records are earned by measured fitness (a longer long run, a faster prediction, a race finished, a swim distance) and by following the call, including a rest day the data asked for.
- No streak can break on a rest day, and there is no shame copy. A missed session is stated as a fact and costs nothing.
- Going beyond the call earns a pending bonus. The aftermath can turn it into a foul, which costs banked XP. A foul is logged as a fact ("Foul: 10 mi on a rest call, then 2 days of low HRV"). It is never a nudge to train, and it never warns in advance.
- Pain check-ins always earn XP. A foul costs the same however it is triggered, by data or by a pain report, so reporting pain never costs more than staying silent once the data has caught up.
- Readiness outranks the plan. When recovery says hold, the screen says so ahead of the prescription.
- Every change is previewed, reversible through another change, and logged. Nothing writes without a tap.
- Pain is not in the data. The app says so and does not imply it knows how the body feels.

## What fails today
- It does not answer "what do I do now?". The athlete has to dig to learn today's session and whether to adjust it.
- Today, Week, Progress and Plan do not match how the athlete thinks about training.
- Parts of it go unused.
- It looks dated and does not feel like a good app.

## Success
- The athlete opens the app, knows what to do today and whether to adjust it, and can act on that in seconds.
- Changing the plan from the app is safe enough that it replaces asking Claude for small moves.

## Open questions
- Should the app ask Claude in place (the `sample` capability), or only hand a question off to a chat?
