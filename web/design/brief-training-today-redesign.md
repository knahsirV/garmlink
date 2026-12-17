# Training today: redesigning it around decisions

## Context
Training today is a claude.ai artifact. It shows one athlete their training plan next to what Garmin recorded, and it can move or skip a session ([context-training-today.md](context-training-today.md)). The athlete has other places to look: Garmin Connect for raw data and its own readiness score, Strava for the activity record, and a Claude chat that reaches all of it through Garmlink. TrainingPeaks, Intervals.icu and Runna sit in the same space.

Each of the app's four tabs follows a data source. Today shows `get_today`, Week shows `get_plan_vs_actual`, Progress shows three trend tools, and Plan renders the markdown. Each tab shows correct data, but the app as a whole does not answer a question.

## Gap
The athlete opens the app to make a decision: what do I do this morning, how did that go, what does the week need. Every one of those answers is spread across cards and tabs.
- The recovery call ("Keep it easy") sits in a second column below the session it should change. The session card does not reflect it.
- Today never shows the week's position (miles left, core sessions due), and Week does not tell the athlete what to do with it.
- Progress gives four separate readings (miles, long-run ceiling, sleep, race predictions) and never puts them together.
- The Plan tab re-renders documents that the athlete wrote and that Claude reads better.
- When a reading raises a question ("why is my HRV low?"), the only way forward is to leave the app and start a chat with no context.

The athlete ticked every reason offered for the rethink: it does not answer "what now", the tabs feel arbitrary, parts go unused, and it looks dated.

## Opportunity
The athlete opens the app four times a day or more (morning, before a session, after it, planning) and owns every layer: the plan, the server and the page. No outside app can join the plan, recovery and Garmin into one call, because none of them holds the plan. As of Dec 16, 2026 the plan lives in Firestore behind Garmlink, and the artifact runtime can now ask Claude from inside the page (`sample`). The app can therefore answer in place and hand off with context.

## Goals
- On opening, one screen gives today's call: the session as it should be done today, already adjusted for recovery, with the reason in a sentence.
- Each of the four moments takes no more than one tap from opening.
- A question about a reading reaches Claude with that reading attached, never as a blank chat.
- The athlete reaches for the app first, ahead of Garmin Connect, for "what do I do today".

## Constraints
- It stays a single-file claude.ai artifact that reaches data only through the Garmlink tools it declares. Adding `sample` is a new declaration.
- A cold start can take a minute, so every screen renders from the last good data and marks what is stale.
- The plan stays plain markdown and is read by `plan-lib/plan.js`. A view cannot rely on structure the markdown does not carry.
- Writes are previewed, sent once and logged. Nothing writes without a tap.
- No streaks, completion scores, or praise and shame copy ([decisions.md](decisions.md)).

## Guiding Principles
- **One thing per screen.** Each screen has one primary action and one fact set about three times larger than everything else. Reasons come as short bullets, and choices are taps, chips and steppers, never typing.
- **Lead with the call, then the evidence.** Every screen opens with its answer in a sentence. The numbers come under it.
- **Recovery changes the session.** It does not sit in a card beside it. When the data says ease off, the prescription on screen is the eased one, with the original a tap away.
- **Organize by moment, not by data source.** Navigation follows now, this week, and the stats and roadmap toward the long-term goals, not the tools behind them.
- **The app acts, Claude reasons.** Anything that needs judgment beyond the data goes to Claude with the context attached.
- **Reward capability, never attendance.** Every point, level and unlock comes from something the body can now do, or from a call followed, including rest. Nothing rewards opening the app or punishes a day off.

## Key Assumptions & Open Questions
- **A single "today's call" is trustworthy enough to lead with.** The server's recommendation (normal, easy, rest) has to be right often enough that showing it as the headline helps. Wrong if the athlete overrides it most mornings.
- **The plan can say how each kind of session eases.** An Easy Days table in the plan (Session type, On an easy call) holds the rules the eased card uses. Wrong if most mornings fall back to the planned session with a reason line because no rule covers it.
- **Three moments cover the use.** Now, Week and Stats replace four tabs. Wrong if the athlete keeps going back to something only the old Plan tab gave, beyond the roadmap.
- **Game mechanics motivate without overriding recovery.** Wrong if fouls fail to deter overreach: the athlete keeps training through "rest" and "easy" calls for the bonus, or pushes past the progression ceiling.
- **Pain gets reported even though a foul can follow.** Wrong if pain check-ins drop off after the first fouls, or if pain shows up in a chat with Claude that never reached a check-in.
- **Milestones can be read from data.** Every unlock needs a reading Garmlink returns (longest run, predictions, VO2max, FTP, swim distance, race results) or a roadmap row. Wrong if most roadmap phases have no measurable marker, so their unlocks have to be ticked by hand.
- **Asking Claude in place beats a handoff.** Wrong if in-page answers are too slow or too shallow and the athlete moves to the chat anyway.

## Proposed Scope (Phase 1)
- **Now:** today's call with the adjusted session, its steps and mobility, the inputs behind the call (sleep, HRV, readiness), Garmin conflicts, and move or skip. After a session: the result against the plan.
- **This week:** a seven-day calendar with each day's sport, amount and status, what is still planned, and move and skip from the selected day.
- **Stats:** the level, then the athlete's stats as large tiles (weekly miles, longest run, VO2max, 5K prediction, sessions this month, best lift), each with its change over the last four weeks. A tile opens that stat's history and the milestone it leads to. Under the tiles, the Long-Term Roadmap as a path to the full Ironman, with each phase's milestones.
- **Game layer:** roadmap unlocks, a level with XP, and personal records. Each shows on Now when it is earned and is collected on Stats. No badges.
  - The game state is derived, never stored as a ledger. Garmlink computes it from Garmin history and the plan's versions and returns it as one summary. The page keeps the summary of every finished week. A plan change can never corrupt or reset it.
  - Milestones come from a Milestones table in the plan (Phase, Milestone, Measure), read by column name like the plan's other tables. A new phase or a moved race moves its milestones with it, and nothing needs migrating.
  - Earned stays earned. A milestone the plan drops remains in the collection, marked as no longer on the path. A record is a fact and never expires.
  - XP for a followed call is judged against the plan as it stood that day, just as the server already judges past days. A move or skip saved through the app is a followed plan, never a missed session.
  - **Going the extra mile:** anything beyond the day's call (more distance, a session on a rest call, a new record) earns a bonus held as pending for a recovery window. It clears if recovery holds. It becomes a **foul** if readiness or HRV stays low afterwards, if the next key session falls clearly short, or if a pain check-in links pain to it. A foul voids the bonus and costs banked XP on top.
  - **Pain check-ins:** after a session and the next morning, Now asks for pain, where and how bad. A check-in always earns XP. A report of 4 or more out of 10, or the same spot two days running, turns the next call to easy or rest and offers Ask Claude. Check-ins are stored through Garmlink, not in the browser.
- **Ask Claude:** from any reading or session, with the context attached.
- **A new visual design** across all of it, mobile-first, laptop-capable.
- **Waits for a later phase:** the rest of the rendered plan documents (coaching policy, library, log; readable through Claude), editing the plan beyond move and skip, and swim and bike trend views beyond what the tools return today.
