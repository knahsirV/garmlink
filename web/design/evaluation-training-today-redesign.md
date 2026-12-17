# Training today redesign: journeys and wireframes

## Anti-Pattern Verdict
Minor Issues. None of the patterns is manipulative, but some reward rules pull against the recovery call that the design puts first.

## Priority Issues

### Major (significant friction, potential user harm)

**Rewards can pay the athlete for training through an easy or rest call**
- **What happens:** Records ("+40 XP · New longest run"), unplanned activities ("still earns XP and records") and milestones such as "Long run 10 mi" all earn whatever the day's call was ([journey](journey-training-today.md), screens 3 and 6). On a rest morning, a 10 mi run earns the milestone's +100 XP and gives up the rest card's +20, so overriding the call earns more than following it.
- **Why it matters:** This athlete's training has drifted from the plan and sleep is the binding constraint, so a reward for a longer run on a bad night works against the injury evidence the server is built on.
- **Breaks:** the brief's principle that recovery changes the session, and the rule that rewards track capability, never attendance ([decisions.md](decisions.md)).
- **Change:** Award records, milestones and session XP only to activities inside the day's call and under the progression ceiling. Show anything done outside them as a plain fact with no reward attached, and let following a rest call earn no less than the session it replaced.

**After an eased morning, the result does not say which version of the session it judged**
- **What happens:** Now after a session shows "Planned / Done" against "9 mi long, Z2" ([wireframes](wireframes-training-today.html), Now · result and earning), but on an easy day the target shown that morning was the eased session, and the journey only says "planned against done".
- **Why it matters:** If the athlete runs the original 6 mi with strides on an easy day, the result could read "as planned", which praises ignoring the call, or "over", which contradicts the plan.
- **Breaks:** consistency and standards.
- **Change:** Judge the day against the session as the call shaped it, name that target on the result card, and show the plan as written as a second, quieter line.

**The week headline invites making up missed miles**
- **What happens:** Week leads with "14 mi and 1 core session left, 4 days to go", computed as the week's target minus what is done ([wireframes](wireframes-training-today.html), Week). After an eased or missed day, the remaining sessions no longer add up to that number.
- **Why it matters:** A deficit stated as the week's headline reads as a to-do. Cramming the shortfall into later days is the opposite of what the progression rules allow.
- **Breaks:** match between system and the real world (the plan does not ask for make-up miles), and Loss Framing.
- **Change:** Lead with what is still planned (the sum of the sessions left on the calendar), and state the distance a missed or eased day cost as a fact under the bars, never as something owed.

**The eased session has no source the athlete can check**
- **What happens:** The easy-call card reads "5 mi easy, HR under 150 · Strides dropped today" as a prescription. `get_today` returns only a recommendation (normal, easy or rest) with reasons. No tool returns an eased session, so the page would have to compose one from the zones table and the session library.
- **Why it matters:** On the mornings that matter most, the main card could show numbers nobody wrote, presented with the same authority as the plan.
- **Breaks:** visibility of system status, and Opaque Personalization.
- **Change:** Derive the eased session from a rule written in the plan, cite that rule in one line on the card, and when no rule covers the session, show the planned session with the call's reason instead of an invented variant.

**Roadmap milestones have nothing in the plan to come from**
- **What happens:** Arc shows milestones such as "4 weeks over 15 mi" and "Sub-24 5K prediction" inside each phase. The Long-Term Roadmap table carries only Phase, Target and Timing, and several targets are prose ("consistency over volume").
- **Why it matters:** Without a source, either the milestones are hardcoded in the page, which breaks the designer's requirement that the game adapts when the plan changes, or Arc shows phases with nothing to earn.
- **Breaks:** consistency and standards (the plan is the source of truth for everything else in the app).
- **Change:** Add a milestones table to the plan, one row per milestone with its phase and the reading that proves it, read by column name like every other table, so editing the plan moves the game with it.

**Working out XP from history needs months of answers on every load**
- **What happens:** XP is "derived, never stored" from Garmin history and the plan's versions since August ([brief](brief-training-today-redesign.md), Proposed Scope). The page has only per-week `get_plan_vs_actual` and the trend tools, so it would need about 20 weekly calls, plus activity and strength history, on a server that can take a minute to start.
- **Why it matters:** The level and the Arc screen would be the slowest things on the page, and could be wrong while weeks are still loading.
- **Breaks:** visibility of system status.
- **Change:** Compute the game state where the history already lives, as a derived summary that Garmlink returns, and have the page keep the summary of every finished week, since past days are frozen and never change.

### Minor (degraded experience, recoverable)

**There is no way to ask for fresh data**
- **What happens:** Every header shows "Updated 6:42 AM", but no screen has a refresh control. The current app has one.
- **Why it matters:** After a sync on the watch or a change made in a chat, the athlete cannot pull it in, and stale data is the one state the design takes care to mark.
- **Breaks:** user control and freedom.
- **Change:** Make the "Updated" line a refresh control on every view.

**Tapping a reading opens Claude, not the reading**
- **What happens:** Sleep, HRV and readiness on Now each open the Ask Claude sheet directly.
- **Why it matters:** The common question is "is this low for me?", which a week of values answers faster than a generated answer, and a sheet that starts a Claude call on a tap is surprising.
- **Breaks:** match between system and the real world.
- **Change:** Open the reading's recent trend first, with Ask Claude as an action inside it.

**Prediction milestones can be earned on a passing estimate**
- **What happens:** "Sub-24 5K prediction" turns on Garmin's predicted time, which moves with each VO2max estimate.
- **Why it matters:** A milestone earned on one good day's estimate and lost the next week stays "earned", so it records the estimate rather than the fitness.
- **Breaks:** consistency and standards.
- **Change:** Earn prediction milestones on a value held across several readings, or on a race or time trial.

## Positive Findings
- On Now, the call is the headline, with its reason in one sentence and the evidence under it.
- The plan as written is always one tap from the eased session.
- The cold start says it is checking, and never shows yesterday's call as today's.
- Every change goes through a preview with Garmlink's warnings above the confirm button.
- Result flags state facts ("Last mile over the cap") with no praise or shame wording.
- A move or skip costs no XP, and a milestone the plan drops stays in the collection.
- Ask Claude never writes. A suggested change opens the change flow, filled in, for the athlete to confirm.
- "Pain isn't in this data" stays on Now.
