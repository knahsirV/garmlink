# Training today: journeys

## Problem Statement
The athlete opens Training today to decide something: whether to train today and how, what the session asks for, how it went, what the week still needs, and how far they are toward the Ironman. Each journey starts when the app opens or the athlete taps a reading, and ends when the athlete knows the answer and, if they want to, has acted on it: a session started, moved or skipped, or a question put to Claude ([brief-training-today-redesign.md](brief-training-today-redesign.md), Goals).

The app has three views, reached from a bottom bar on the phone and a side rail on the laptop: **Now**, **Week** and **Stats**. A level badge sits in the header of every view and opens Stats. Every screen has one primary action, and its one key fact (the call, the headline, the stat) is set about three times larger than the text around it.

## User Context & Variations
- **Phone, morning:** the app opens on Now, before the day's session. The call leads.
- **Phone, around a session:** the app opens on Now as well. Before an activity lands, Now shows the steps. Once a Garmin activity for today's session exists, Now shows the result and anything it earned.
- **Laptop, planning:** a two-column layout puts Now and Week side by side. Stats gets the whole width, with the tiles in one row of six.
- **Beside a Claude chat:** the artifact runs in a narrow panel. It uses the phone layout whatever the window size.
- **Cold start:** Garmlink can take a minute. Every view draws from the last good data at once, marks the readings that are stale, and replaces them as answers arrive. The call is never shown as current while it is still the previous day's.
- **Garmin's horizon:** history starts in early August 2026. XP, records and trends count from there, and Stats says so where its lookback begins.

## Screen-by-Screen Flow

### 1. Now: today's call
This screen answers "what do I do today?" before anything else. The headline is the call (Train as planned, Keep it easy, Rest), at the largest size in the app. Its reasons follow as two or three short bullets, each a tappable reading ("Slept 6.1 h: 2 of 3 nights under 7"). The session card under it already shows the session as the call shapes it. On an easy call the card reads as the eased version, made by the plan's Easy Days rule for that kind of session (for example, a run caps HR at Z2 and drops strides and intervals). One line on the card names the rule it used. A "Planned:" line shows the original, and one tap opens it in full. On a rest call the session card turns into the rest card, and following the call earns XP the same way as training.
- Workouts start on the watch, never in the app. The one primary action makes sure the watch has today's version. When the Garmin calendar holds something different (an eased session, or a moved one), a line says so ("Your watch still has 6 mi with 4×strides"), and the button reads "Put 5 mi easy on my watch". It opens a short preview sheet (remove, add, "the plan doesn't change"), and "Send it" writes to the Garmin calendar once and confirms with a check mark and "Sync, then start it there". When the watch already matches, the line reads "On your watch" and the primary becomes "See the steps". On a rest call the primary is "I'm resting today", and "Move or skip" is always a secondary link. Tapping a reason bullet opens its reading (screen 1a).
- Garmin conflicts, such as a different workout on the watch's calendar, appear above the call. One tap opens the move or skip flow already set up to resolve the conflict.
- Tapping the session card opens the session (screen 2). "Change" opens the change flow (screen 5).
- When the call is "Keep it easy" but no Easy Days rule covers the session, the card keeps the planned session and adds the call's reason under it ("No easy-day rule for swims: keep the effort conversational"). It never invents an adjustment.
- The "Updated" line in every header is also the refresh control. Tapping it reloads every reading, and it reads "Updating…" while answers arrive.
- On a day off, the card shows tomorrow's session as a preview, and the rest of Now stays as it is.

### 1a. Reading
A short screen for one reading (sleep, HRV or readiness) that answers "is this low for me?". It shows the last 7 days with the athlete's normal range, and one sentence on where today sits. "Ask Claude about this" opens screen 7 with the reading and its week attached. Back returns to Now.

### 2. Session: steps
This screen holds what the athlete needs mid-preparation: the steps with their amounts, the zones they refer to, and the mobility to do after. It opens from Now or from any day in Week. "Ask Claude about this session" sits at the end. A back gesture returns to wherever it opened from.

### 3. Now: after the session
When an activity for today's session arrives, the call gives way to the result, with a check mark and a short burst of confetti the first time it shows: the day's target against what was done, the flags (over the HR cap, short, long), and anything it earned. The target is the session as the call shaped it that morning, and the card names it ("Target: 5 mi easy, eased from the plan"). When the call changed the session, the plan as written shows as a second, quieter line. Doing the original on an easy day is judged against the eased target, and the difference counts as going beyond the call. Earning is a single banner at the top: "+40 XP · New longest run: 9.2 mi". Tapping the banner opens the stat or milestone on Stats. The banner shows once for each earning and is then filed on Stats. Nothing on Now asks the athlete to come back. When an activity has no planned session, it is still judged. Anything beyond the call (extra distance, a session on a rest call, a record) earns a pending bonus. The banner shows it as pending ("+60 XP pending · clears Mon if recovery holds"). The screen's one primary action is "Log how it felt": a check-in made of taps (no pain, or where, which side, and a 0–10 stepper), with a note behind an "Add a note" link. It is asked again the next morning. The check-in earns XP and gets a check mark when logged. Only one update shows at the top of Now at a time (a result, a bonus, a foul), and any others wait behind it with a "1 more" count.

### 3a. Now: bonus cleared or fouled
When the recovery window closes, Now shows one line at the top. "Bonus cleared: +60 XP" when readiness and HRV held, the next key session came in as planned, and no linked pain was reported. "Foul: 10 mi on a rest call, then 2 days of low HRV · bonus void, −20 XP" when they didn't. The foul names its evidence and costs the voided bonus plus banked XP. It is filed on Stats next to the session that caused it. A foul costs the same whether a pain report or the data triggered it. A pain report of 4 or more, or the same spot on two days, also changes the next call to easy or rest and opens Ask Claude with the report attached.

### 4. Week
This screen answers "what is still planned this week?" Its headline is the sum of the sessions still on the calendar ("Still planned: 14 mi over 2 runs, and Strength B"), never the week's target minus what is done. The week is a seven-column calendar, Monday to Sunday. Each day shows its sport icon, its amount ("4 mi", "Str A", "Rest") and its status: a check for done, a hollow ring for missed, an outline for today. Tapping a day selects it, and its detail opens under the calendar with the screen's one primary action, "Move or skip". On the laptop the calendar fills the column width, with each day's full session name. Under the progress bars, one line states what a missed or eased day cost ("Wednesday's swim was missed. Today's easing takes off 1 mi.") as a fact, not as something to make up. A past day reads done, missed or changed. Future days show what is planned. The selected day's detail lists its sessions with planned against done, and the session steps (screen 2). Arrows or a swipe step to other weeks. On weeks before the current one, the headline becomes a summary of what happened and what it earned.

### 5. Change: move or skip
A change is a sheet over Now or Week with three steps. **Choose** asks move or skip, which day (this week's days as chips, or another date), and an optional reason picked from chips (Travel, Tired, Sore, Busy, Weather, Other). Only "Other" opens a text field. The reason is saved in the plan's log. **Check** previews exactly what changes in the plan, on Garmin and in the log, with any warnings from Garmlink. **Saved** confirms it with a check mark ("Moved to Sunday"), or lists anything that did not finish. A saved change is a followed plan: it costs no XP, and the moved session earns normally on its new day. If the plan or Garmin changed since the preview, nothing is saved, and the sheet shows the new preview with a line saying why. A write is never retried without a new tap.

### 6. Stats
This screen answers "how far have I come, and what is next?" It opens with the level, then the athlete's stats as large tiles, two to a row: weekly miles, longest run, VO2max, 5K prediction, sessions this month, and best lift. Each tile has one big number, its label, and its change over four weeks ("up 3.2 mi since Nov 19"). Tapping a tile opens that stat's history with the milestone it leads to. Under the tiles, The roadmap's phases (Rebuild base, NYRR 9+1, Olympic triathlon, marathon, the 70.3s, the full Ironman) form one path, read from the Long-Term Roadmap table each time the app loads. The athlete's position on the path is the current phase. Each phase holds its milestones, read from the plan's Milestones table (one row per milestone, with its phase and the reading that proves it): earned, next, or locked. A milestone based on Garmin's race predictions is earned only when the prediction holds for two weeks, or by a race or time trial.
- **Header:** the level and the XP to the next level, with this week's XP and where it came from (sessions, followed calls, bonuses, fouls, milestones, records). Garmlink returns the game state already computed from history, and the page keeps the summary of every finished week, since past days never change. The level shows "Updating…" until the current week's answer arrives.
- **Milestone:** tapping one opens what it needs and the athlete's current reading against it, such as "Long run 10 mi: longest lately 9.2 mi; the next can be up to 9.9 mi". It also shows when it was earned, if it was. A milestone with no reading behind it, such as a race finished, is earned when Garmin records an activity on the race date.
- **Records:** a new best shows on its tile as a "New best" mark until the next week. The full list of bests (fastest predicted 10K and half, FTP once there is one, longest swim, heaviest lift by exercise) sits in each stat's history.
- **When the plan changes:** milestones that moved go with their phase, new ones appear as locked or earned according to the data already there, and milestones the plan dropped stay in the collection, marked "no longer on the path".

### 7. Ask Claude
A sheet that opens from any reading, session, day, milestone or trend, with that context attached and shown as a chip at the top. It suggests two or three questions that fit the context ("Why is my HRV low?", "Should I still do the long run?") and has a free text field. The answer appears in the sheet, through the `sample` capability. Each question gets one answer, and a new question replaces the last answer, so the sheet never grows into a thread. The prompt carries the context, and Claude can call a few Garmlink reads the page exposes as tools (trends for HRV, sleep and recovery) to look past the one reading. The first question asks for consent, and when `sample` is unavailable or refused, the sheet offers only "Continue in chat". Ask Claude cannot change the plan. When the answer suggests a move or a skip, the sheet shows a button that opens the change flow (screen 5) with the change filled in, and the athlete still checks and confirms it. Closing the sheet returns to where it opened.

## Interaction Specifications

| Moment | Change | Timing |
|---|---|---|
| Open with data older than today | Stale readings are dimmed and marked "as of [time]". The call is hidden behind "Checking today…" until today's data arrives | Cache drawn at once. Live answers replace it in place, with no reflow above the fold |
| Something done (result arrives, check-in logged, change saved, milestone earned) | A check mark draws in, with a short burst of confetti for a result or a milestone | 400 ms check, confetti under 1 s. Only on the athlete's own completed action, never on opening the app or at random. A static check when reduced motion is on |
| Earning banner | Slides in from the top with the XP count rising, then settles | 300 ms in, count over 600 ms. Static when reduced motion is on |
| Level up | The badge in the header fills and the level number changes. Stats shows what the level marks | 400 ms. No modal and no sound |
| Change sheet, Check → Saved | The preview rows turn into confirmed rows, and the views behind it reload | Rows update as soon as the write answers. A reload follows |
| Plan or Garmin changed since preview | The sheet stays on Check and shows the new preview | Immediate, with nothing saved |
| Ask Claude | The answer streams into the sheet. Closing it mid-answer discards it | Starts when sent |
| Undo a change | None in the sheet. A saved move is reversed by moving the session again, and the log keeps both | — |

## Multi-Channel Map
- **App → Claude chat:** when an in-page answer is not enough, "Continue in chat" copies the question and its context as a prompt that the athlete pastes into a chat with Garmlink connected.
- **Claude chat → App:** a change made in a chat reaches the app on its next load through the plan, Garmin and the change log. The app shows changes it did not make the same way it shows its own: the day row reads "changed", and the log's reason sits in the day's detail.
- **App → Garmin watch:** a move or skip updates the Garmin calendar through `apply_session_change`. The watch picks it up at its next sync, which the app does not control. The Saved step says "on Garmin" only when Garmlink confirms it.

## Open Questions
- Should a rest day the data called for earn the same XP as a session done as planned, or less?
