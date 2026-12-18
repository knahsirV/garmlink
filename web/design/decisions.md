## 2026-12-17 · The ethical stance rules out streaks, completion scores and praise or shame copy
- Decided by: Intent, default
- Why: The athlete's training has drifted from the plan. Gamified adherence would push compliance over recovery, and recovery is what the coaching tools put first.
- Rejected: Adherence streaks, because they create a loss when the athlete takes a rest day the recovery data calls for.
- Rests on: Garmlink server instructions (sleep outranks training load); context-training-today.md

## 2026-12-17 · Design artifacts live in garmlink/web/design/
- Decided by: Intent, default
- Why: They sit next to the source of the artifact they describe. They hold no personal data, so they can stay in the public repository.
- Rejected: The workspace root, because it is not a git repository and the files would go unversioned.
- Rests on: CLAUDE.md (each subdirectory is its own repository; both are public)

## 2026-12-17 · The app acts, Claude reasons
- Decided by: the designer
- Why: The app stays fast and glanceable. Analysis and rewriting the plan need conversation.
- Rejected: An all-in-one app, which duplicates Claude. A read-only app, which loses quick moves and skips.
- Rests on: Intake answer, 2026-12-17

## 2026-12-17 · Three moments (Now, This week, Trend) replace the four data-source tabs
- Decided by: Intent, default
- Why: The athlete opens the app to decide something, and each tab answers only part of a decision.
- Rejected: Keeping four tabs and restyling them, which leaves "what now" unanswered. A single scrolling page, which buries the week and the trend on the phone.
- Rests on: Intake answers, 2026-12-17; src/App.jsx

## 2026-12-17 · The rendered plan documents leave the app in phase 1
- Decided by: Intent, default
- Why: The athlete wrote the documents and Claude reads them, so rendering them again costs layout for little use.
- Rejected: Keeping the Plan tab as it is.
- Rests on: brief-training-today-redesign.md, Gap

## 2026-12-17 · The app is gamified, and its rewards track capability and followed calls, never attendance
- Decided by: the designer (gamify); the rules for rewards are an Intent default
- Why: The designer wants it as a motivator. Tying rewards to capability keeps them from fighting recovery: this athlete's training has drifted from the plan, and sleep outranks load.
- Rejected: Training streaks and daily-open streaks (Streak Manipulation), because a rest day the data asks for would break them. Loss-framed nudges. Completion percentages (Artificial Incompleteness).
- Rests on: Designer's request, 2026-12-17; Garmlink server instructions on sleep

## 2026-12-17 · The roadmap comes back, as the Arc view
- Decided by: the designer
- Why: Seeing progress against the long-term goals matters to the designer.
- Rejected: Dropping every plan document (the previous default). Trend as its own view: it now sits under the roadmap as the evidence for it.
- Rests on: Designer's answer, 2026-12-17; the Long-Term Roadmap table in reference.md

## 2026-12-17 · Mechanics: roadmap unlocks, level and XP, personal records. Game state is derived and adapts to plan changes
- Decided by: the designer (mechanics, adaptability); computing the state from data instead of storing it is an Intent default
- Why: The plan changes weekly and its roadmap moves. If the game state is computed from Garmin history and the plan's frozen versions, nothing can drift, and changing the plan never costs progress already earned.
- Rejected: Badges (not chosen). A stored XP ledger, because it needs migrating whenever the plan changes, and the artifact has no backend except localStorage or the db capability.
- Rests on: Designer's answer, 2026-12-17; context-training-today.md, Constraints; Firestore keeps every version of the plan (CLAUDE.md)

## 2026-12-17 · Ask Claude never writes to the plan. A suggested change opens the change flow, filled in, for the athlete to confirm
- Decided by: Intent, default
- Why: Every write is previewed and confirmed with a tap. An answer from Claude is advice, not consent.
- Rejected: Letting Ask Claude apply a change directly, which skips the preview and the explicit tap.
- Rests on: context-training-today.md, Ethical stance

## 2026-12-17 · An earning shows once, as a banner on Now, then is filed on Arc. Nothing asks the athlete to come back
- Decided by: Intent, default
- Why: The celebration stays tied to the session that earned it, which avoids notification spam and nagging.
- Rejected: A modal for each level-up, which blocks the screen. A "see what you can earn today" prompt, which turns rewards into a reason to train through an easy call.
- Rests on: brief-training-today-redesign.md, Guiding Principles

## 2026-12-17 · On an easy call, Now leads with the eased session, and the planned session is a "Planned:" link under it
- Decided by: the designer
- Why: Now has to answer "what do I do?" at a glance. The original stays one tap away.
- Rejected: The planned session with the easing marked over it, struck through like a tracked change, which is busier to read mid-preparation.
- Rests on: Designer's answer, 2026-12-17

## 2026-12-17 · The level sits in every header and opens Arc. Arc shows where this week's XP came from
- Decided by: Intent, default
- Why: Keeps the game in view without a fourth tab. Showing the XP sources makes it plain that rest and followed calls earn, which keeps rewards from pushing the athlete to train through an easy call.
- Rejected: A separate Rewards tab, which splits the roadmap from the progress along it. An XP total with no breakdown, which hides what earns.
- Rests on: brief-training-today-redesign.md, Guiding Principles (reward capability)

## 2026-12-17 · On the laptop, Now and Week sit side by side with a side rail. Arc takes the full width
- Decided by: Intent, default
- Why: Planning on the laptop means reading today against the rest of the week.
- Rejected: A wider copy of the phone layout, which wastes the width.
- Rests on: journey-training-today.md, User Context & Variations

## 2026-12-17 · Ask Claude has a free text field as well as suggested questions, and gives one answer per question with no thread
- Decided by: the designer (free text); one answer per question is an Intent default
- Why: Free text covers questions the suggestions miss. One answer per question keeps the app from turning into a second, worse chat, which "the app acts, Claude reasons" rules out.
- Rejected: Suggested questions only, which the designer turned down. A threaded follow-up conversation inside the sheet.
- Rests on: Designer's answer, 2026-12-17; the artifact capability `sample` (memoryless, single call, page tools allowed)

## 2026-12-17 · Evaluation of the journeys and wireframes: what it did not cover
- Decided by: Intent, default
- Why: The evaluation read the design as drawn. It did not test with the athlete, and it did not audit accessibility beyond the kit's built-in floors (focus rings, labelled icon buttons, type sizes).
- Rejected: An accessibility audit at this stage, which belongs to the visual pass once styling exists.
- Rests on: evaluation-training-today-redesign.md

## 2026-12-17 · Going beyond the call earns a pending bonus. A foul, from recovery data, later performance or a linked pain report, voids it and costs banked XP
- Decided by: the designer (extra effort earns XP, fouls judged by what follows and by pain, fouls cost banked XP). The 72-hour window, the 4-out-of-10 pain threshold, and equal cost for every trigger are Intent defaults
- Why: The designer wants going the extra mile rewarded, and overreach deterred by what it actually caused. Making a foul cost the same whatever triggers it limits how much hiding pain can save.
- Rejected: No reward for anything outside the call, which the designer turned down. Fouls that only void the bonus, which the designer turned down as too weak a deterrent. Pain reports that never count toward a foul, which the designer turned down.
- Accepted risk: Once a foul costs banked XP, there is a reason to under-report pain when the data looks clean. The bet in the brief watches for this.
- Rests on: Designer's answers, 2026-12-17; evaluation-training-today-redesign.md, first Major finding

## 2026-12-17 · Fixes from the review: the result is judged against the eased target, Week leads with what is still planned, readings open their trend, and the header line refreshes
- Decided by: the designer (apply the fixes); the details are Intent defaults
- Why: Each one fixes a major or minor finding from the review, without adding a screen beyond the reading trend.
- Rejected: Leaving Week on target minus done (Loss Framing). Opening Ask Claude straight from a reading.
- Rests on: evaluation-training-today-redesign.md

## 2026-12-17 · Two new plan tables, Easy Days (Session type, On an easy call) and Milestones (Phase, Milestone, Measure), plus a Garmlink game-state summary
- Decided by: Intent, default
- Why: Eased sessions and milestones need a source in the plan to stay plain markdown and to move with plan changes. Working out XP from history belongs where the history is.
- Rejected: Rules and milestones hardcoded in the page, which break adaptability. Working out XP in the page from about 20 weekly calls.
- Rests on: evaluation-training-today-redesign.md; CLAUDE.md (tables are read by column name, and both readers change together)

## 2026-12-17 · The screens follow low-cognitive-load rules: one primary action, the key fact about 3× larger, bullets over paragraphs, taps over typing, and immediate feedback on completion
- Decided by: the designer
- Why: The athlete needs a low cognitive load, and it is the difference between opening the app and avoiding it.
- Rejected: Confetti or rewards on random events or on opening the app, which are variable rewards that drive compulsive checking. Feedback marks only what the athlete finished.
- Rests on: Designer's message and cognitive-load UI rules, 2026-12-17

## 2026-12-17 · Arc becomes Stats, with large stat tiles above the roadmap. Week becomes a seven-column calendar
- Decided by: the designer (stats easy to see, a calendar week); the tile set and the "Stats" name are Intent defaults
- Why: Stats are the athlete's main motivator, so they lead the third tab. A calendar shows the week's shape at a glance.
- Rejected: A stats strip on Now, which competes with the call (one thing per screen). Keeping Week as a list.
- Rests on: Designer's message, 2026-12-17

## 2026-12-17 · Now's primary action before a session gets today's version onto the watch. The app never starts a workout
- Decided by: the designer (workouts start on the watch); the watch swap is an Intent default
- Why: An eased or moved session in the app means nothing if the watch still runs the original. Putting the right workout on the watch is the one thing the app can do before a session.
- Rejected: "Start this run", which the watch does. No primary action at all, which leaves the eased session stuck in the app.
- Rests on: Designer's message, 2026-12-17; Garmlink update_workout and schedule_workout; get_today returns garmin_calendar

## 2026-12-17 · The visual design combines Nothing's design language with the Oura app
- Decided by: the designer
- Why: The athlete named it after two dealt rounds (transition-zone signs, orienteering map, season planner, Munich '72, the usual) missed. Its calm, monochrome, one-fact-per-screen look fits the cognitive-load rules, and Oura's score-plus-contributors layout matches the call and its reasons.
- Rejected: the six dealt looks above; colour-coding each sport, which the monochrome world leaves out.
- Rests on: Designer's message, 2026-12-17; PRODUCT.md; DESIGN.md

## 2026-12-17 · Red marks "live" only, and the dot meter carries every measurement
- Decided by: Claude (default)
- Why: Nothing keeps red for what is happening now. A dot row with the normal range outlined answers "is this low for me?" at a glance, which the Reading screen otherwise has to.
- Rejected: Oura-style coloured rings per score, which the athlete ruled out as generic fitness-app design.
- Rests on: DESIGN.md

## 2026-12-17 · The palette takes the colour grade of an autumn lakeside photo
- Decided by: the designer (the grade); the token mapping is a Claude default
- Why: The athlete wanted the Nothing × Oura look to carry the photo's grade. Teal (the water) marks your normal range and progress; rust (the maples) replaces red as the "live" colour; forest-teal and sand are the dark and light grounds; cream is the ink.
- Rejected: pure black and white with signal red, which the photo replaces; sport colour-coding, still left out.
- Rests on: Designer's message and reference photo, 2026-12-17; DESIGN.md

## 2026-12-17 · The palette moves to a golden-hour park grade
- Decided by: the designer (the grade); the token mapping is a Claude default
- Why: The athlete preferred a second reference photo, golden hour in a deer park. Grass green replaces teal for range and progress, the lamppost's red-brown is "live", crepe-myrtle pink joins only as confetti and glow, and light mode gets a sky-to-peach wash.
- Rejected: the autumn lakeside grade (forest-teal and rust), which this replaces.
- Rests on: Designer's message and reference photo, 2026-12-17; DESIGN.md

## 2026-12-17 · Navy is the dark ground and the light theme's ink and primary button
- Decided by: the designer (navy); where it goes is a Claude default
- Why: The athlete asked for navy. Giving it the ground in dark mode and the ink and button in light mode lets it carry weight without adding a fifth accent; dark mode reads as blue hour after the golden-hour light theme.
- Rejected: navy as one more accent colour, which would compete with green and the lamppost red; the tree-shade green it replaces.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · The navy leans toward teal
- Decided by: the designer
- Why: The athlete asked for the navy to move slightly toward teal. Hue moves from about 220° to about 200°; lightness is unchanged, so contrast holds.
- Rejected: the bluer navy (#121A2B dark ground, #16213A light ink).
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Layered elements are frosted glass; the primary button stays solid
- Decided by: the designer (frost); which elements frost is a Claude default
- Why: The athlete asked for frost on some layered elements. It goes on what floats over something (tab bar, cards, tiles, update banner, level pill, selected day), so the blur shows real content or glow behind it. The one primary button stays solid so it still reads as the single action.
- Rejected: frosting every surface, including buttons, which would flatten the hierarchy.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Text is set in Sora, a geometric sans
- Decided by: the designer (geometric); Sora is a Claude default
- Why: The athlete wanted something more geometric than Geist. Sora has round bowls and a circular o that echo the dot-matrix display, and reads modern rather than 1920s.
- Rejected: Geist (too neutral); Jost (Futura revival, reads period); faces on the overused list (DM Sans, Outfit, Plus Jakarta Sans, Space Grotesk).
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Text is set in Outfit
- Decided by: the designer
- Why: The athlete chose Outfit over Sora.
- Rejected: Sora.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Text is set in Urbanist, the free stand-in for Gilroy
- Decided by: the designer
- Why: The athlete wanted Gilroy, which is commercial and can't be embedded in a public repo without a web license. Urbanist is the closest free geometric match. Body text runs at weight 500 so small notes hold up outdoors.
- Rejected: Gilroy (license); Outfit (body weight too thin); Plus Jakarta Sans and Manrope.
- Rests on: Designer's messages, 2026-12-17; DESIGN.md

## 2026-12-17 · Text is set in Plus Jakarta Sans
- Decided by: the designer
- Why: The athlete chose Plus Jakarta Sans over Urbanist. It runs wider, so card headlines drop to 24px and buttons to 16px, both at 700.
- Rejected: Urbanist.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Dark mode sits near black
- Decided by: the designer
- Why: The athlete wanted every dark mode much darker. Grounds drop to roughly 4–6% lightness with only a trace of the palette's hue; cards, lines and unlit dots drop with them so the layering holds.
- Rejected: the mid-dark grounds (#0F1F29 and the equivalents in the other palettes).
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Dark grounds are desaturated
- Decided by: the designer
- Why: The athlete wanted the dark backgrounds less colourful. Ground, card, line and unlit-dot colours keep their hue at about a third of the saturation, so the palette's colour lives in the accents and glows, not the black.
- Rejected: the tinted near-black grounds.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Golden hour, light only
- Decided by: the designer
- Why: After comparing six palettes, the athlete chose Golden hour and only its light theme. The app's main moment is outdoors before or after a run, where a light ground reads best in daylight.
- Rejected: Autumn lakeside, Alpine sunrise, Night pool, Coastal fog and Tokyo dusk; every dark theme, including Golden hour's teal-navy dusk.
- Rests on: Designer's message, 2026-12-17; design/palettes-training-today.html; DESIGN.md

## 2026-12-17 · The grass green leans slightly blue
- Decided by: the designer
- Why: The athlete wanted the greens ever so slightly bluer. Hue moves about 14° toward blue at the same lightness and saturation, so contrast is unchanged.
- Rejected: the yellower grass green #4E7F27.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · The grass green leans a little further toward blue
- Decided by: the designer
- Why: The athlete asked for a little more blue after the first nudge. Hue moves another 12°, same lightness and saturation.
- Rejected: #397F27.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Gold dust specks the background and the confetti
- Decided by: the designer (gold specks); placement and density are a Claude default
- Why: The athlete asked for specks of gold. They sit as fixed dust in the sunlit areas, the way golden-hour light catches particles in the air, and as smaller confetti pieces. Gold never marks text or state, so it adds no meaning to learn.
- Rejected: gold as an accent on controls or numbers, which would compete with the lamppost red for "live" and the grass green for progress.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Gold is a warmth in the light, not specks
- Decided by: the designer (subtle gold); where it goes is a Claude default
- Why: The athlete meant a subtle touch of gold, not literal specks. The low-sun glow turns golden, the sky wash passes through a pale gold band, the ground warms slightly, and the frosted cards catch a gold-white top edge.
- Rejected: gold dust specks and gold confetti (the previous entry), which read too literally.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · The lamppost red moves toward true red; the gold toward orange
- Decided by: the designer
- Why: The athlete asked for the red a little more red and the gold a little more orange. Both hues move 8° at the same lightness: red becomes #9E2922 (6.1:1 on the ground), and the sun glow, gold band and card highlights take an orange-gold.
- Rejected: #9E3A22 and the yellower gold.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Gold marks XP
- Decided by: the designer (a little gold in the UI); XP as its job is a Claude default
- Why: The athlete wanted the orange-gold in the interface, just a little. Giving it one meaning, XP, keeps it from competing with green (progress) and red (today): the level pill's lit dots, "+40 XP" after a session, "+40 this week" on Stats, and "+5 XP" on the Log button.
- Rejected: gold on headings, borders or the tab bar, where it would be decoration with no meaning.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · The range band is labelled "usual"
- Decided by: the designer
- Why: The athlete couldn't tell what the outlined capsule on the dot meter meant. A small USUAL label under each band names it, so the meter reads without having to be learned.
- Rejected: the range's end values at the capsule's ends (more to read); an unlabelled band.
- Rests on: Designer's question and answer, 2026-12-17; DESIGN.md

## 2026-12-17 · Frosted elements sit flat
- Decided by: the designer
- Why: The athlete found the layered elements popped out too much. The drop shadow drops to a 1–3px hint, the top highlight to 45%, the edge to 55% and the fill to 40%, so cards read as tinted glass laid on the page rather than raised off it.
- Rejected: the 10/30px shadow and full-strength highlight.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Frost depth sits between raised and flat
- Decided by: the designer
- Why: The flat version made cards hard to tell from the page. Fill 48%, edge 68%, highlight 70%, and a short two-part shadow (2px contact plus 14px soft) make cards read as resting on the page.
- Rejected: the 10/30px floating shadow (popped too much) and the 1–3px flat shadow (too hard to tell apart).
- Rests on: Designer's messages, 2026-12-17; DESIGN.md

## 2026-12-17 · The remaining screens are styled in Golden hour light
- Decided by: Claude default, from the approved wireframes
- Why: The athlete asked to style the rest. Watch swap, change and Ask Claude become sheets over the screen they start from, so the person never loses their place; choices are chips and a stepper; the laptop shows Now beside the week with one filled primary.
- Rejected: full-screen pages for the sheets, which hide where the change came from; a second filled pill on the laptop, which would break one primary action per screen.
- Rests on: design/wireframes-training-today.html; DESIGN.md

## 2026-12-17 · The pain check-in drops the tab bar
- Decided by: Claude default
- Why: The check-in is a short task with its own exit (×), and its chips, stepper and warning need the room. The wireframe kept the tab bar.
- Rejected: keeping the tab bar, which pushed "Log it" off the first screen.
- Rests on: design/visual-training-today.html

## 2026-12-17 · Now shows the whole workout, step by step
- Decided by: the designer (see the exact workout on Now); the layout is a Claude default
- Why: Garmin doesn't show exercise names, so the athlete needs them here. The session card lists every step or exercise with its target. To fit, sleep and HRV become one icon line under the call, and their dot meters move below the actions on the phone. A strength day gets "Follow along" as its primary, since the exercises are read from the phone while lifting.
- Rejected: steps behind a "See the steps" button (one tap too many for the main question); keeping the dot meters above the workout.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Icons sit beside labels on tabs, actions and readings
- Decided by: the designer (more icons); the set and where it goes is a Claude default
- Why: The athlete wanted more icons. One line set, always with its label so nothing has to be learned: sun, calendar and bars on the tabs; watch, move, list and spark on actions; moon and heart on readings; shoe and barbell on sessions.
- Rejected: icon-only tabs and buttons, which conflict with the label rule for this athlete.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Decimals and colons in Doto are drawn as round dots
- Decided by: the designer (the problem); the fix is a Claude default
- Why: Doto's own period and colon read as plus signs, which misled the athlete on numbers like 9.2 and 24:40. Between digits they are replaced with drawn round dots in the text colour.
- Rejected: switching numbers out of Doto, which would lose the dot-matrix fact; Doto's square-dot variant, rejected earlier.
- Rests on: Designer's message, 2026-12-17; DESIGN.md

## 2026-12-17 · Now's heading is always today's call
- Decided by: the designer (spotted the inconsistency); the fix is a Claude default
- Why: The "on your watch" state replaced the call with "On your watch" in Doto, so one Now screen read differently from the rest. Every Now state now leads with "Today's call" and the call itself; the watch status is the small line under the card. The Done screen keeps "Done", since it marks a finished session rather than a morning call.
- Rejected: a status as the big fact on Now.
- Rests on: Designer's message, 2026-12-17

## 2026-12-17 · Done offers "Analyze this run" when Garmin has the activity
- Decided by: the designer (the feature); placement and the sheet are a Claude default
- Why: The athlete wants Claude to analyse a finished workout from inside the app. The link appears only when get_plan_vs_actual returns a finished activity for the day, and sends the plan, the activity and its splits to Claude through the artifact's sample capability. It is a link, not a pill, so "Log how it felt" stays the one primary action. The result is a sheet with planned vs did, three findings and at most one suggested change.
- Rejected: a primary button (two primaries on Done); a background check that alerts after a run, which an artifact cannot do.
- Rests on: Designer's message, 2026-12-17; describe_capabilities (sample); garmlink/server/src/garmlink/schedule.py

## 2026-12-17 · The app saves only what Garmlink cannot return (storage superseded below)
- Decided by: the designer
- Why: Each analysis starts fresh, so past analyses have to be saved to be remembered, but readings and the plan can always be refetched. The artifact's per-person db keeps only Claude's findings, interpretation, suggestion, the athlete's response, and the activity ID they refer to. Every number is refetched through Garmlink on each analysis.
- Rejected: copying activity data into the artifact (duplicates Garmin and Firestore, and spreads readings to one more store); writing analyses into the plan's adjustment log, which records plan changes.
- Rests on: Designer's message, 2026-12-17; describe_capabilities (db, sample); PRODUCT.md "Run analysis memory"

## 2026-12-17 · Saved analyses live in Firestore, behind Garmlink
- Decided by: the designer
- Why: Firestore keeps the records in the service's private, versioned store beside the plan, lets a Claude chat read them through the connector, and keeps them when the artifact is replaced. Two new Garmlink tools append and list records, in a collection separate from the plan document. The artifact stores nothing of its own.
- Rejected: the artifact's per-person db, which only the artifact can reach, is lost if the artifact is rebuilt as a new one, and adds a second store holding summaries of health readings; the plan's adjustment log, which records plan changes.
- Rests on: Designer's message, 2026-12-17; PRODUCT.md "Run analysis memory"; CLAUDE.md (PLAN_BACKEND firestore)

## 2026-12-17 · The palette is Paper and signal, with a navy-teal sky
- Decided by: the designer
- Why: The athlete preferred the quietest option: almost-neutral paper and near-black ink, so colour only appears where it signals progress, today, XP or confetti. Navy-teal stays only as the sky glow at the top of each screen. Replaces Golden hour.
- Rejected: Golden hour, Morning sage, Clay and cobalt, Clear morning and Lilac dusk; navy-teal on buttons and tabs (too heavy); navy-teal on icons and their text (the designer kept it to the glow).
- Rests on: Designer's messages, 2026-12-17; design/palettes-light-training-today.html

## 2026-12-17 · Spacing follows one rhythm: 8, 12, 16 and 24
- Decided by: Claude default (the designer asked for a spacing check)
- Why: Screens used three different stack gaps (14, 16 and 18px) and per-screen negative margins between the button and its link (6, 8 or 10px), so the same relationship looked different from screen to screen. Every screen and sheet now stacks at 16px, action clusters close to 8px, a status line sits 12px above its button, and groups separate at 24px. Off-grid component values (3.5, 7, 15, 17, 18px) moved to the 4px grid.
- Rejected: tuning each screen by hand, which is what produced the drift.
- Rests on: rendered gap measurements of all 14 phone screens; impeccable layout scan

## 2026-12-17 · Icons come from Phosphor, bold weight
- Decided by: the designer (Phosphor); the weight is a Claude default
- Why: The mockup's icons were hand-drawn, which makes every new icon a one-off. Phosphor is MIT-licensed, has fitness icons (sneaker-move, barbell, heartbeat), and its bold weight matches the 1.7px stroke the screens were tuned to; regular reads thin at 16px beside the text.
- Rejected: Lucide (offered first); keeping hand-drawn icons; Phosphor regular, for its thinner stroke.
- Rests on: Designer's message, 2026-12-17; @phosphor-icons/core 2.1.1

## 2026-12-17 · No sparkle icon for Claude
- Decided by: the designer (no sparkles); the replacements are a Claude default
- Why: The athlete doesn't want the sparkle. Each Claude entry point gets an icon for what it does instead: a chat bubble (`chat-circle-text`) for Ask Claude, a magnifying glass for Analyze this run.
- Rejected: the sparkle; Claude's own mark, which is a brand logo rather than an icon of the action.
- Rests on: Designer's message, 2026-12-17

## 2026-12-17 · Pain is set on a worded slider, not a number
- Decided by: the designer (slider, hard to rate with numbers); the phrases are a Claude default
- Why: The athlete finds numeric ratings hard. Dragging along a dot row while a plain phrase updates ("Bothers me while running") asks for a feeling, not a score. Underneath it is still 0–10, so the rule that 4 or more turns tomorrow easy is unchanged; the heads-up box now says "At this level or worse".
- Rejected: the − 4 + stepper "out of 10"; a slider with numbers shown; five tap buttons, which take more room.
- Rests on: Designer's message, 2026-12-17

## 2026-12-17 · Feel and effort are read from the watch, never asked again
- Decided by: the designer (use Garmin's perceived effort); the read-only line and the analysis row are a Claude default
- Why: The watch already asks feel and perceived effort after each activity, and Garmin stores them (`directWorkoutFeel`, `directWorkoutRpe`, confirmed on a recent run through Garmlink). Asking again is a second rating for an athlete who finds ratings hard. How it felt shows the answers in words and keeps its own question to pain; the run analysis adds a Felt row and reads effort against the session's intent.
- Rejected: an effort slider in the app; showing the 1–10 number.
- Rests on: Designer's message, 2026-12-17; get_activity response fields

## 2026-12-17 · States keep the Now layout and say what is still true
- Decided by: Claude default; the designer asked for the states to be designed
- Why: For a reader who needs a low cognitive load, a screen that changes shape on failure reads as a new problem. Each state keeps the call heading, says in one line why, and says what is still safe (the watch has the planned workout; nothing was sent). Without sleep and HRV the call falls back to the plan instead of guessing. Failures get one manual retry, matching the never-retry rule for writes.
- Rejected: a spinner or a blank screen while loading; a toast for errors; easing the session by default when data is missing; showing a reset time for Claude's limit, which the app can't know.
- Rests on: Designer's message, 2026-12-17; PRODUCT.md writes are never retried

## 2026-12-17 · A night with no sleep recorded falls back to the other signals
- Decided by: the designer (add the state); the fallback signals and the single chip are a Claude default
- Why: Once the watch has synced, missing sleep won't arrive later, so it is a separate state from "not synced yet". The call uses resting HR, the last 3 nights and load rather than guessing. One "I slept badly" chip lets the athlete add what the watch missed without rating anything.
- Rejected: a sleep-quality rating; a reminder to wear the watch overnight; counting the night as zero in the averages.
- Rests on: Designer's message, 2026-12-17

## 2026-12-17 · The rebuilt artifact has three tabs, Now, Week and Stats; the Plan tab is gone
- Decided by: Claude, default
- Why: the design has no Plan screen, and the brief defers reading the plan document in the app; Claude answers plan questions in chat.
- Rejected: keeping the old Plan tab in the old look, since it would be the one screen outside the design.
- Rests on: PRODUCT.md, design/visual-training-today.html

## 2026-12-17 · The analysis's suggestion is recorded, not carried out
- Decided by: Claude, default
- Why: Claude's suggestion is free text ("Keep Friday's run to 3 mi"), and the page can only move or skip a session, so tapping it records "accepted" and points to Move or skip or chat. "Not this time" records "dismissed", and closing without either records "ignored".
- Rejected: turning the suggestion into a plan change in the page, which would write model output to the plan and Garmin without a preview; "Continue in chat", since a page can't open a chat carrying the run's context without putting health data in a URL.
- Rests on: PRODUCT.md, Run analysis memory; DESIGN.md, Run analysis

## 2026-12-17 · The eased run comes from a fixed server rule
- Decided by: the athlete
- Why: the same call always eases the same way, it can be tested, and no model text reaches the watch. The rule: an easy run at 80% of the planned distance, to the half mile and at least 1.5 mi, with a heart rate alert above the plan's easy-running cap.
- Rejected: Claude writing the eased steps, which is faster to build but puts model output on the watch with only a preview to catch it.
- Rests on: DESIGN.md, the Now screen's watch line; server `plan_edit.ease`

## 2026-12-17 · Part 3 ships pain check-ins first, and the game layer after
- Decided by: the designer
- Why: Check-ins protect the athlete right away, and the game needs them before it can judge a foul.
- Rejected: building both halves together; the game layer first.
- Rests on: Designer's answer, 2026-12-17

## 2026-12-17 · Following the call earns the same XP whether it says train, easy or rest
- Decided by: the designer
- Why: The game must never pay the athlete to override a rest or easy call. Answers the journey's open question.
- Rejected: less XP for a rest day.
- Rests on: Designer's answer, 2026-12-17; journey-training-today.md, Open questions

## 2026-12-17 · Doing more than the call earns bonus points only when performance holds
- Decided by: the designer ("if we overachieve without sacrificing our performance, that should be bonus points"); the XP values are left for the game layer
- Why: Matches the pending bonus that clears when recovery and the next key session hold, and turns into a foul when they don't.
- Rests on: Designer's answer, 2026-12-17

## 2026-12-17 · The Milestones table is added to the plan with the game layer, rows shown before writing
- Decided by: the designer
- Why: The table changes the real plan, so it waits for the work that reads it.
- Rests on: Designer's answer, 2026-12-17

## 2026-12-17 · Pain check-ins live in Firestore behind Garmlink, and get_today folds them into the call
- Decided by: Claude default, following the brief ("Check-ins are stored through Garmlink, not in the browser")
- Why: The rule runs where the call is made, so the artifact and a chat see the same call. A report of 4 or more out of 10, dated yesterday or today, makes the call easy and 7 or more makes it rest; pain in the same spot two days running makes it easy at any level. The reason is listed first. A chat logs a check-in when the athlete mentions pain.
- Rejected: working the rule out in the page, which a chat would never see; a stored "pain flag" on the plan, which would mix reports into plan text.
- Rests on: brief-training-today-redesign.md, Proposed Scope; garmlink/server/src/garmlink/tools/checkins.py

## 2026-12-17 · Seven or more out of 10 turns the call to rest, and the slider's ten phrases
- Decided by: Claude default
- Why: The design said a bad report turns the call "easy or rest" without a line between them. Seven, "Hurts walking around", is where running on it stops making sense. Each phrase describes what the pain stops, so the athlete sets a feeling, not a number: Barely there, Noticeable then gone, Noticeable while running, Bothers me while running, Bothers me after too, Changes how I run, Hurts walking around, Hurts at rest, Hard to walk, Can't run on it.
- Rejected: one threshold for both; a 0 on the slider, since "None" already says no pain.
- Rests on: decisions.md, "Pain is set on a worded slider"

## 2026-12-17 · The check-in shows no XP until the game layer counts it
- Decided by: Claude default
- Why: The mockup's "+5 XP" and "bonus becomes a foul" lines describe a game that does not exist yet. Showing them would promise points nothing records. They return with the game layer.
- Rests on: visual-training-today.html, Pain check-in

## 2026-12-18 · The game's starting XP table
- Decided by: Claude default, from the table offered to the designer; the principle is the designer's ("if we overachieve without sacrificing our performance, that should be bonus points")
- Why: Small, even numbers keep the sources comparable. Call followed +20, check-in +5 (two a day at most), record +40, milestone +100. A bonus is +10 a mile past the call, or +10 for a session beyond it, at most +30. A foul voids the bonus and costs −20. A level takes 100 XP plus 10 for each level already reached. All live in `garmlink/server/src/garmlink/game.py`.
- Rejected: XP that scales with distance or duration, which pays volume rather than following the call.
- Rests on: Designer's answer, 2026-12-17

## 2026-12-18 · A bonus on a day the call was not followed is capped at +10
- Decided by: Claude default
- Why: Ten miles on a rest call would otherwise earn a +30 bonus against +20 for resting, so overriding the call would pay more than following it, the review's first major finding.
- Rests on: evaluation-training-today-redesign.md, first Major finding

## 2026-12-18 · A bonus clears or fouls by three mornings, the next key run and pain
- Decided by: the designer (the triggers); the thresholds are Claude defaults
- Why: Two of the three mornings after with an easy or rest call, the next quality or long run missed or cut short, or a pain check-in of 4 or more within two days, each make a foul. With none of them, the bonus clears on the fourth day.
- Rests on: decisions.md, "Going beyond the call earns a pending bonus"

## 2026-12-18 · Records count after four weeks of history, and milestones read only results that stood
- Decided by: Claude default
- Why: Without a baseline every early session would be a record. A record set beyond the call stands or falls with its bonus, and a milestone is earned only from activities whose bonus cleared, so overreach can't pay through a milestone.
- Rests on: brief-training-today-redesign.md, "Reward capability, never attendance"

## 2026-12-18 · Settled weeks are kept in Firestore beside the check-ins, not in the page
- Decided by: Claude default (supersedes "the page keeps the summary of every finished week")
- Why: Saved analyses and check-ins already live behind Garmlink, so the game can be read from a chat too. A week is kept once its last bonus window and the key session after it are past, so it never changes. The summaries are a cache keyed by a rules version, so a rule change judges every week again. Recovery is fetched only for days with training or a missed session, and for the mornings after a bonus. A long history is counted three weeks a call, and the page asks again until it has caught up.
- Rejected: the page's localStorage, which a chat can't read and a new device starts empty; working out every week on every load, which costs Garmin hundreds of calls.
- Rests on: evaluation-training-today-redesign.md, "Working out XP from history"

## 2026-12-18 · One update at a time on Now, remembered as seen on this device
- Decided by: Claude default, from the journey ("only one update shows at the top of Now at a time")
- Why: Tapping an update files it and opens Stats. A foul stands in for the bonus it voided, so the athlete reads one fact, not two. Which updates were seen is kept in this device's localStorage, like the page's last answers; another device shows them once more.
- Rests on: journey-training-today.md, screen 3

## 2026-12-18 · The laptop layout starts at 1024px, and its bar has two tabs, Now & Week and Stats
- Decided by: Claude default
- Why: Now and Week share one screen on the laptop, so a third tab would open the same screen as another. Below 1024px, including the narrow panel beside a Claude chat, the phone layout stays.
- Rejected: Three tabs as drawn in the mockup, where Now and Week would both open the two columns. The side rail named in the journey, which the mockup replaced with a top bar.
- Rests on: journey-training-today.md, User Context & Variations; visual-training-today.html, Laptop

## 2026-12-18 · On the laptop the Week column opens on the next planned day
- Decided by: Claude default
- Why: The Now column already shows today's session, so opening Week on today would show it twice. A day the athlete picks stays picked.
- Rests on: visual-training-today.html, Laptop (Saturday selected beside Thursday's Now)
