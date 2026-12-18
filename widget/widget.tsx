// Home Screen widget for the "Training today" artifact: today's call from
// Garmlink, drawn the way the artifact's Now screen draws it. Tapping opens the
// artifact; when signed out, it opens this script to sign in.

import { Button, Circle, EnvironmentValuesReader, HStack, Image, RoundedRectangle, Script, Spacer, Text, VStack, Widget } from "scripting"
import { DotText, fit } from "./dots"
import { fetchToday, isSignedIn, readCache, SignedOut } from "./garmlink"
import { ACCENT, ARTIFACT_URL, GLASS, MONO, PAPER, Palette, SKY, tracking } from "./theme"
import { view, View } from "./today"

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
const now = new Date()
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const dateLine = (d: Date) => `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`
const clock = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`

// The palette for this render, chosen in main() from how iOS is drawing the widget.
let P: Palette = PAPER

type State =
  | { kind: "live"; v: View; at: Date }
  | { kind: "signedOut" }
  | { kind: "noData"; failedAt: Date }

async function load(): Promise<State> {
  if (!isSignedIn()) return { kind: "signedOut" }
  try {
    // WidgetKit gives a refresh little time, and Cloud Run may be starting from
    // cold: give up early and fall back to the last good answer.
    const t = await fetchToday(12)
    return { kind: "live", v: view(t), at: new Date() }
  } catch (e) {
    if (e instanceof SignedOut) return { kind: "signedOut" }
    const cached = readCache()
    if (cached && cached.today && cached.today.date === iso(now)) {
      return { kind: "live", v: view(cached.today), at: new Date(cached.at) }
    }
    return { kind: "noData", failedAt: now }
  }
}

// ---------------------------------------------------------------------------
// pieces, after web/src/theme.css

function Label({ text, size = 11, color }: { text: string; size?: number; color?: string }) {
  return (
    <Text font={size} {...MONO} kerning={tracking(size)} foregroundStyle={color ?? P.ink2} lineLimit={1}>
      {text}
    </Text>
  )
}

/** The artifact's header: red live dot, mono date, and when the data arrived. */
function Header({ s, compact }: { s: State; compact: boolean }) {
  let text = dateLine(now)
  if (!compact && s.kind === "live") text += ` · UPDATED ${clock(s.at)}`
  return (
    <HStack spacing={8}>
      <Circle fill={P.red} frame={{ width: 7, height: 7 }} />
      <Label text={text} />
      <Spacer />
    </HStack>
  )
}

/** The reading line under the call: moon, heart, then the note in ink2. */
function Reasons({ items, size = 13, max = 3 }: { items: string[]; size?: number; max?: number }) {
  const shown = items.slice(0, max)
  return (
    <HStack spacing={10}>
      {shown.map((r, i) => {
        const icon = r.startsWith("Sleep") || r.startsWith("No sleep") ? "moon" : r.startsWith("HRV") ? "heart" : null
        const note = !icon
        return (
          <HStack spacing={4}>
            {icon ? <Image systemName={icon} font={size - 1} fontWeight="semibold" foregroundStyle={P.ink2} /> : null}
            <Text font={size} foregroundStyle={note ? P.ink2 : P.ink} lineLimit={1}>{r}</Text>
          </HStack>
        )
      })}
    </HStack>
  )
}

function Call({ heading, width, height, lines, maxDot }: { heading: string; width: number; height: number; lines: number; maxDot: number }) {
  const f = fit(heading, width, height, lines, maxDot)
  return <DotText lines={f.lines} dot={f.dot} color={P.ink} />
}

function headingOf(s: State) {
  return s.kind === "live" ? s.v.heading : s.kind === "signedOut" ? "Sign in" : "No data"
}

function reasonsOf(s: State): string[] {
  if (s.kind === "live") return s.v.reasons
  if (s.kind === "signedOut") return ["Open this script in Scripting to connect Garmlink"]
  return [`Couldn't reach Garmlink at ${clock(s.failedAt)}`]
}

// ---------------------------------------------------------------------------
// sizes

function Small({ s, w }: { s: State; w: number }) {
  const v = s.kind === "live" ? s.v : null
  return (
    <VStack alignment="leading" spacing={0}>
      <Header s={s} compact={true} />
      <Spacer />
      <Label text={v && v.heading === "Done" ? "TODAY" : "TODAY'S CALL"} />
      <VStack frame={{ height: 6 }} />
      <Call heading={headingOf(s)} width={w} height={60} lines={2} maxDot={5} />
      <Spacer />
      {v && v.session
        ? <Text font={13} fontWeight="semibold" foregroundStyle={P.ink} lineLimit={1}>{v.session.title}</Text>
        : v && v.tomorrow
          ? <Text font={12} foregroundStyle={P.ink2} lineLimit={1}>Tomorrow: {v.tomorrow}</Text>
          : <Text font={12} foregroundStyle={P.ink2} lineLimit={2}>{reasonsOf(s)[0]}</Text>}
    </VStack>
  )
}

function Medium({ s, w }: { s: State; w: number }) {
  const v = s.kind === "live" ? s.v : null
  return (
    <VStack alignment="leading" spacing={0}>
      <Header s={s} compact={false} />
      <Spacer />
      <Call heading={headingOf(s)} width={w} height={46} lines={1} maxDot={5} />
      <VStack frame={{ height: 8 }} />
      <Reasons items={reasonsOf(s)} size={12} />
      <Spacer />
      {v && v.session ? (
        <HStack spacing={8}>
          <Label text={v.session.label} />
          <Text font={14} fontWeight="bold" foregroundStyle={P.ink} lineLimit={1}>{v.session.title}</Text>
          {v.more ? <Label text={`+${v.more}`} /> : null}
        </HStack>
      ) : v && v.tomorrow ? (
        <Text font={12} foregroundStyle={P.ink2} lineLimit={1}>Tomorrow: {v.tomorrow}</Text>
      ) : null}
    </VStack>
  )
}

/** The artifact's session card: frosted, mono label, headline, step rows. */
function Card({ session, maxSteps }: { session: NonNullable<View["session"]>; maxSteps: number }) {
  const steps = session.steps.slice(0, maxSteps)
  const left = session.steps.length - steps.length
  return (
    <VStack
      alignment="leading"
      spacing={0}
      padding={{ top: 14, leading: 16, trailing: 16, bottom: 10 }}
      frame={{ maxWidth: "infinity", alignment: "leading" }}
      background={<RoundedRectangle fill={P.card} cornerRadius={20} />}
    >
      <Label text={session.label} />
      <Text font={20} fontWeight="bold" foregroundStyle={P.ink} lineLimit={1} padding={{ top: 4, bottom: 6 }}>
        {session.title}
      </Text>
      {steps.map((st, i) => (
        <VStack spacing={0} alignment="leading">
          <Divider />
          <HStack spacing={12} padding={{ vertical: 6 }}>
            <Label text={String(i + 1)} />
            <Text font={13} fontWeight="semibold" foregroundStyle={P.ink} lineLimit={1}>{st.name}</Text>
            <Spacer />
            {st.amount ? <Text font={12} {...MONO} foregroundStyle={P.ink} lineLimit={1}>{st.amount}</Text> : null}
          </HStack>
        </VStack>
      ))}
      {left > 0 ? <Label text={`+${left} MORE`} /> : null}
    </VStack>
  )
}

function Divider() {
  return <VStack frame={{ maxWidth: "infinity", height: 1 }} background={P.line} />
}

function Large({ s, w }: { s: State; w: number }) {
  const v = s.kind === "live" ? s.v : null
  return (
    <VStack alignment="leading" spacing={0}>
      <Header s={s} compact={false} />
      <VStack frame={{ height: 18 }} />
      <Label text={v && v.heading === "Done" ? "TODAY" : "TODAY'S CALL"} />
      <VStack frame={{ height: 6 }} />
      <Call heading={headingOf(s)} width={w} height={64} lines={2} maxDot={7} />
      <VStack frame={{ height: 10 }} />
      <Reasons items={reasonsOf(s)} />
      <VStack frame={{ height: 14 }} />
      {v && v.session ? <Card session={v.session} maxSteps={4} /> : null}
      <Spacer />
      {v && v.tomorrow ? (
        <HStack><Spacer /><Text font={12} foregroundStyle={P.ink2}>Tomorrow: {v.tomorrow}</Text><Spacer /></HStack>
      ) : null}
    </VStack>
  )
}

/** Lock Screen: tinted by the system, so words only. */
function Rectangular({ s }: { s: State }) {
  const v = s.kind === "live" ? s.v : null
  return (
    <VStack alignment="leading" spacing={1}>
      <Label text="TODAY'S CALL" color="secondaryLabel" />
      <Text font={15} fontWeight="bold" lineLimit={1}>{headingOf(s)}</Text>
      <Text font={12} lineLimit={1}>{v && v.session ? v.session.title : v && v.tomorrow ? `Tomorrow: ${v.tomorrow}` : ""}</Text>
    </VStack>
  )
}

async function main() {
  const s = await load()
  const family = Widget.family
  const w = Widget.displaySize.width - 32
  const accessory = family === "accessoryRectangular" || family === "accessoryCircular"
  const ownBackdrop = Widget.isBlurMode || Widget.isTransparentMode || Widget.isTransparentBackground
  const body = (mode: string) => {
    P = mode !== "fullColor" ? ACCENT : ownBackdrop ? GLASS : PAPER
    return family === "systemSmall" ? <Small s={s} w={w} /> :
      family === "systemLarge" || family === "systemExtraLarge" ? <Large s={s} w={w} /> :
      accessory ? <Rectangular s={s} /> :
      <Medium s={s} w={w} />
  }

  // Try again in 30 minutes, sooner after a failure, and just after midnight
  // whatever happens, so a new day never shows yesterday's call.
  const midnight = new Date(now); midnight.setHours(24, 0, 30, 0)
  const next = new Date(now.getTime() + (s.kind === "live" ? 30 : 10) * 60 * 1000)

  // A tap. iOS sends a widget's URL to the app that owns the widget, so a
  // widgetURL opens Scripting first and Scripting passes the link on. On iOS 27
  // a button can instead run the first action in the widget's Shortcuts list
  // (Edit Widget → Shortcuts) without opening Scripting, so when one is set the
  // whole widget is that button. Signed out, a tap has to open this script.
  const viaShortcut = s.kind !== "signedOut" && Widget.shortcutCount > 0
  const content = (
    <EnvironmentValuesReader keys={["widgetRenderingMode"]}>
      {(env: any) => body(String(env.widgetRenderingMode ?? "fullColor"))}
    </EnvironmentValuesReader>
  )
  const fill = { maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" } as const

  Widget.present(
    <VStack
      // Scripting doesn't add WidgetKit's content margins, so the widget keeps its
      // own: 16pt, which is also what `w` above takes off the width.
      padding={accessory ? 0 : 16}
      frame={fill}
      widgetURL={viaShortcut ? undefined : s.kind === "signedOut" ? Script.createRunURLScheme(Script.name) : ARTIFACT_URL}
      widgetBackground={accessory ? undefined : SKY}
    >
      {viaShortcut
        ? <Button shortcutIndex={0} buttonStyle="plain"><VStack frame={fill}>{content}</VStack></Button>
        : content}
    </VStack>,
    { policy: "after", date: next < midnight ? next : midnight },
  )
}

main()
