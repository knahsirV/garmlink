# Design

Nothing's design language with the calm of the Oura app, on paper-white with colour only where it signals something. One dot-matrix fact owns each screen; everything else steps back into hairline rows. Reference build: `design/visual-training-today.html`.

## Colour

Paper and signal: an almost-neutral off-white and near-black ink, so the few colours that remain each mean one thing. The only other tint is a navy-teal sky glow at the top of every screen. The app is light only.

| Token | Value | Job |
|---|---|---|
| `--bg` | `#F1EFEA` paper | ground |
| `--surface` / `--surface2` | `#FBFAF7` / `#F5F3EE` | cards, tab bar, sheets, update banners |
| `--line` | `#D9D6CE` | 1px hairlines and card borders |
| `--ink` | `#15171A` near-black | text, today's lit dot |
| `--ink2` | `#585B5F` | secondary text, labels, icons |
| `--dim` | `#D6D3CB` | unlit dots |
| `--teal` (progress green) | `#2C7A3F` | your normal range, progress, done (range bands, XP ring, done dots, history, roadmap line). The token keeps its old name. |
| `--red` (signal) | `#B4360F` | "live" only: today, the update dot, the level's next dot, new best |
| `--gold` / `--gold-ink` / `--gold-on-pill` | `#A3731C` / `#7E5610` / `#F2BE5C` | XP only: the level pill's lit dots, XP amounts in text, and the XP on the primary button. Never prose. |
| `--pink` (confetti) | `#D2603F` | confetti only, never text |
| `--pill-bg` / `--pill-ink` | `#15171A` / `#FBFAF7` | the one primary button, the active tab, selected chips |

Contrast on paper: ink2 5.9:1, signal red 5.3:1, gold-ink 5.7:1, gold on the button 10.5:1; progress green is never body text.

Material: a sky wash at the top, navy-teal `#A9CBD4` at 35% fading through a warm paper band by 48% of the height; a soft low-sun glow from the bottom-right `rgba(233,185,138,.24)`; a faint navy-teal glow at the left; and a film grain overlay (`--grain` .10). Navy-teal appears nowhere else: not on buttons, text, icons or links. Sheet scrims are near-black at 30%.

## Type

- **Doto** (round-dot axis `ROND 100`, weight 900): the one big fact per screen. Never below 32px. Call 62px, week miles 72px, "Done" 56px, level 54px, tiles 34px. Doto's own decimal point and colon read as plus signs, so in numbers they are drawn instead: a decimal is one round dot (0.105em, ink) on the baseline, a colon is two stacked round dots. Never let Doto set `.` or `:` between digits.
- **Plus Jakarta Sans**: all text, a geometric sans. Body 15px/400, card headline 24px/700 at -0.025em, buttons 16px/700.
- **Geist Mono**: caps labels and measurements, 11px, tracking .08em. Values 14px.
- Fonts are self-hosted from `assets/fonts/` (OFL) and inlined into the artifact. Tabular numerals everywhere.

## Signature: the dot meter

Every measurement is a row of 7px dots. The athlete's normal range is outlined with a 1px rounded band, labelled USUAL in 10px mono caps (ink2) centred under it, today's value is the one lit dot (9px). The same grammar runs through the app:
- Level: a ring of 48 dots filled green with XP, the next dot signal red.
- Stat tiles: eight dot columns of weekly history, the latest in ink.
- Calendar day status: green done, hollow planned, dash missed, signal red today.
- Weekly progress: a dot bar.

## Frost

Layered elements are frosted glass: the tab bar, cards, stat tiles, the update banner, the level pill and the selected calendar day.
- Fill `--frost` `rgba(251,250,247,.5)` (paper surface at 50%), `backdrop-filter: blur(20px) saturate(150%)`.
- 1px edge `--frost-edge` (paper surface at 70%) and a 1px inner top highlight `--frost-hi` (warm paper at 70%).
- Soft two-part shadow `--frost-shadow` `0 1px 2px rgba(30,30,30,.05), 0 4px 14px rgba(30,30,30,.07)`. Cards should read as clearly separate from the page, resting on it rather than floating above it.
- The glows are larger so there is colour to blur, and content scrolls under the tab bar.
- The primary button and text never frost: the one action stays solid.

## Icons

Phosphor Icons (v2.1.1, MIT), bold weight, filled in `currentColor`. On Phosphor's 256 grid the bold stroke is 24 units, about 1.7px at 18px, which holds up beside 14–15px text. Only the icons in use are inlined; no icon font. Icons always sit beside a text label, never alone, except the close (×), back and send controls, which carry an accessible name.
- Tabs: Now `sun`, Week `calendar-dots`, Stats `chart-bar`.
- Watch: `watch`, on the watch line and every button that sends to it.
- Readings: `moon` for sleep, `heartbeat` for HRV, in ink2.
- Sessions: run `sneaker-move`, strength `barbell`.
- Actions: Move or skip `arrows-left-right`, Follow along `list-numbers`, Ask Claude `chat-circle-text`, Analyze this run and its sheet `magnifying-glass`. No sparkle anywhere. The "On your watch" status line uses `watch`, like everything else about the watch.
- Controls: close `x`, back and previous week `caret-left`, next week `caret-right`, send `arrow-up`.
A new discipline or action takes its icon from Phosphor's bold set, never a drawn one.
Sizes: 16px in labels and reading lines, 18px in notes, links and tabs, 20px in primary pills.

## Components

- Header: red live dot + mono date and when the data last arrived, always labelled: "THU DEC 17 · UPDATED 10:43", or the date ("UPDATED DEC 16") when it is not from today, and "UPDATING" while it loads. Tapping it refreshes. Level pill (mono "LV 12" + 9 mini dots).
- Contributor row (Oura): name, mono value, dot meter, one-line note; hairlines between.
- Card: 24px radius, frosted, mono label, 26px headline.
- Workout steps: every session card lists its steps or exercises by name, because Garmin does not show exercise names. Each row is a mono step number, the name (14.5px/600), the target on the right in mono ("10 min", "3 × 10 · 35 lb"), and an optional ink2 line under the name ("HR under 150"). Strength rows drop the second line so six exercises fit.
- Primary: 56px full-width pill, one per screen. Secondary: underlined text link.
- Update banner: one at a time, red dot, title + line, "1 MORE" in mono.
- Tab bar: frosted floating pill with three segments, each an 18px icon plus its label (Now: sun, Week: calendar, Stats: bars); the active one is ink-filled.
- Swipe between tabs (phone): a horizontal drag past 10px moves the page 1:1 over the still sky, with the next tab beside it drawn from its top, and the tab pill sliding in step. The header (date, updated time, level) is drawn once above the pages and never moves; the incoming page slides in under it. The tab labels change colour with the pill under them, so the one it is reaching turns light as the pill arrives, not when the tab is taken. On release the flick is projected (iOS deceleration, 0.998) and the page lands on whichever tab that reaches past halfway, at most one tab per swipe, carrying the finger's speed into a critically damped spring. A finger that stopped before lifting has no speed. Past Now and Stats it rubber-bands. Touching a page that is still settling catches it, anywhere on the screen; if it was landing on a tab, that tab is taken there and then, so a second quick swipe carries on from it. The landing tab is chosen by where the flick would come to rest, so a flick from a page still a little to one side can go the other way. Vertical drags scroll, the 20px at each screen edge are left to the system, and a mouse never swipes.
- Completion: 88px ink check pops in (400ms overshoot), 13 dots (ink, grass and pink) burst outward under 1s. With reduced motion both are static.
- Sheet: for anything that writes or asks (watch swap, change, Ask Claude). Springs up from the bottom edge (critically damped, 0.38s response) and leaves the same way, the scrim fading with its position. On the phone it drags down to dismiss: it tracks the finger 1:1 after 10px, rubber-bands if pulled up, and on release projects the flick (iOS deceleration, 0.998) to decide close or stay, handing the release speed to the spring (0.8 damping when it springs back). A sheet that scrolls drags only by its top strip. On the laptop it scales in from 96% with a fade. With reduced motion it only fades. Over the current screen it has a 30% near-black scrim; 32px top radius, near-opaque cream with blur, a 40×5px handle, a mono label over a 22px/700 title. One primary pill, then a text link to back out.
- Preview list (watch swap, change check): hairline rows, a mono caps key (REMOVE, ADD, SAT DEC 19, GARMIN, LOG) in a 76px column, the value beside it; removed values struck through in ink2, changes written "before → after".
- Chips: 38px pills with a line border; selected is ink-filled with cream text. Used for every choice a person would otherwise type.
- Segmented control (Move / Skip): chips joined in one bordered track, selected segment ink-filled. The ink pill slides to the new choice (and the tab bar's likewise), never blinks.
- Press: every control answers on the press, not the release: pills scale to 97%, chips, tabs and round buttons to 94%, calendar days and banners to 97%, text links dim. In 80ms, back out in 180ms. The pain slider ticks (where the device can vibrate) on each detent.
- Watch answers line: on How it felt, directly under the title (8px), a note with the watch icon repeating what the athlete answered on the watch after the activity, in words: "On your watch: Normal feel · Hard effort". Read-only; the app never asks feel or effort again. When the watch questions were skipped the line is left out, with no prompt.
- Pain slider: words, never a number. The current level as a phrase (18px/600) above a row of 11 dots (8px, ink up to the thumb, `--dim` after); a 28px ink thumb with a 3px paper ring on a 44px-tall touch track; "Barely there" and "Can't run on it" at the ends in 12px ink2. It snaps to the 11 positions and stores 0–10 underneath, so the 4-or-more rule still works. Phrases by position: 0–1 Barely there, 2–3 Noticeable, 4–5 Bothers me while running, 6–7 Changes how I run, 8–10 Can't run on it. The heads-up box appears from "Bothers me while running" up, labelled "At this level or worse". Screen readers get the phrase as the value text.
- Bullets: 5px ink2 dots, one fact per line, no paragraphs.
- Heads up: a dashed-line box with a mono label, for a warning that does not block the action.
- Foul: a frosted banner like an update, red live dot, the cost in gold XP, two evidence bullets, and an × to dismiss. It appears once.
- Stat history: one column of 8px dots per week, green, the latest week signal red; mono first and last dates under it.
- Run analysis: a magnifying-glass text link on Done ("Analyze this run"), shown only when Garmlink returns a finished activity for the day. It opens a sheet titled "This run": a mono context chip naming the activity and that it came from Garmin, Planned, Did and Felt (the watch answers, against the session's intent) as preview rows, three finding bullets, one ink2 line of interpretation, any suggested change as the one primary pill, and "Continue in chat". A third preview row, "Against", names the comparison window ("Your last 4 long runs · since Nov 21").
- Ask Claude: a mono context chip naming the reading the question is about, suggested questions as chips, the asked question as an ink bubble on the right, the answer as plain 15px text, its suggested change as the one primary pill, and a 50px input at the bottom.
- Laptop (1280×800): a top bar with the name, the tab pill inline and the header on the right; Now in a 400px column beside the week, whose calendar shows full session names. Now keeps the one filled primary; the week's action is an outlined pill.
- Task screens (pain check-in) drop the tab bar and get an × at the top right.

## Spacing and shape

Every value is on the 4px grid. Radii: cards 24, tiles 22, pills full, phone 44.

Screen rhythm, one set of steps on every screen and sheet:
- **8px** inside an action cluster: the primary button to the link under it, a footnote to its link, a status line ("On your watch") to its link.
- **12px** from a status line to the button it leads to ("Your watch still has…" to "Put 5 mi easy on my watch").
- **16px** between blocks: the stack gap of every screen and sheet, with no per-screen override.
- **24px** between groups: the header to today's call (16 plus the call's 8px top padding), the actions to the readings below them, and above a section heading (Road to the Ironman: 28px above, 16px below).

Inside components: screen padding 20px sides, 54px top, 120px bottom above the tab bar. Cards 20px sides, 20px top, 16px bottom. Primary button 56px tall, 20px side padding. Workout step rows 10px top and bottom (8px in the tight list for strength), a 20px number column and a 12px gap. Bullets 8px apart (4px in the foul banner). The reading line under the call 4px between lines, 12px between items. Tabs 12px before the icon, 8px icon to label, 16px after.

On the phone, everything up to the last action clears the tab bar by at least 12px; readings and history below it scroll under the bar.

## States

Every state keeps the Now layout: the "Today's call" label, a Doto heading and one line of reasons under it, so the screen never changes shape. Problems use a warning-circle note in signal red; nothing else on the screen turns red.

- Rest day: the heading is "Rest" with sleep and HRV. Optional mobility goes in the usual card, with a "Follow along" outline button and tomorrow's session as a foot line. There's no watch action.
- Loading: three static dim dots stand in for the heading, with a single reason line ("Reading last night's sleep and HRV", hourglass icon) and a grey skeleton of the session card. No spinner; the tab bar stays live.
- Sleep and HRV not synced: the heading is "As planned", with the reason "Sleep and HRV haven't synced · so this is the plan alone". The full session and steps still show, followed by a "Sync your watch, then check again" link. The call is never guessed without the data.
- No sleep recorded: the watch has synced today but holds no sleep (not worn overnight, or the battery died), so HRV is usually missing too. Waiting won't help, so there's no sync link. The call runs on what is left: resting HR, the last 3 nights and recent load. It eases the day only if those are off, and never invents a sleep figure. The reason line reads "No sleep recorded last night · going on resting HR 52 and the last 3 nights". Under it is one optional moon chip, "I slept badly"; tapping it lets the call ease the day, and ignoring it changes nothing. There's no reminder to wear the watch, even after several nights in a row. Stats leaves those nights out of the sleep averages instead of counting them as zero.
- Garmlink unreachable: the heading is "No data", with a link-break reason giving the time it failed. Two bullets: the watch still has the planned workout, and nothing was changed or sent. Then one "Try again" button. No session card, because there is nothing true to show.
- Sending to the watch failed: the same sheet as the swap, titled "Didn't reach your watch". It shows what's on the watch and what was wanted, says nothing changed, and points to the steps on Now. "Try once more" is a manual retry; the app never retries by itself.
- Run analysis unavailable: the sheet keeps the Planned, Did and Felt rows, which come from Garmlink, then a warning note that Claude couldn't answer and an outline "Try again". With no finished activity from Garmlink, the "Analyze this run" link doesn't appear at all.
