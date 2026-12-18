// get_today → what the widget shows. Pure, and the same rules as the artifact's
// Now screen (web/src/Now.svelte), so the two never disagree about the call.

const CALL: Record<string, string> = { normal: "As planned", easy: "Keep it easy", rest: "Rest", unknown: "As planned" }
const strip = (s: string) => String(s).replace(/^(strength|run|swim|bike|ride|mobility)\s*[:—-]\s*/i, "")
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export type Step = { name: string; amount?: string }

export type View = {
  heading: string        // the dot-matrix call: "As planned", "Keep it easy", "Rest", "Done"
  reasons: string[]      // the reading line: ["Sleep 7.2 h", "HRV 60", "both in your usual"]
  session?: { label: string; title: string; steps: Step[] }
  more: number           // further open sessions today, after `session`
  tomorrow?: string
}

/** "Romanian deadlift — 4 x 3-5, heavy" → name and amount, as web/src/ui.ts's parseStep. */
export function parseStep(text: string): Step {
  const m = String(text).match(/^(.+?)\s+—\s+(.+)$/)
  if (!m) return { name: text }
  const [amount] = m[2].split(/,\s*/)
  return { name: m[1], amount: amount.replace(/(\d) x (\d)/g, "$1 × $2") }
}

function reasons(r: any): string[] {
  const n = r.sleep && r.sleep.last_night, h = r.hrv, range = h && h.balanced_range
  const hrv = h && h.last_night_avg != null
  if (!n) return ["No sleep recorded", hrv ? "going on HRV" : "the plan alone"]
  const sleepLow = n.hours < 7
  const hrvOff = hrv && range && (h.last_night_avg < range[0] || h.last_night_avg > range[1])
  const said = sleepLow && hrvOff ? "both under your usual" : sleepLow ? "sleep under 7 h" : hrvOff ? "HRV outside your usual" : "both in your usual"
  return [`Sleep ${n.hours} h`, ...(hrv ? [`HRV ${h.last_night_avg}`] : []), said]
}

export function view(t: any): View {
  const parts: any[] = (t.planned && t.planned.parts) || []
  const r = t.recovery || {}
  const doneToday: any[] = t.done_today || []
  const isDone = (p: any) => doneToday.some(d => d.planned === p.session)
  const done = doneToday.length > 0 && parts.every(isDone)
  const resting = !parts.length || parts.every(p => !p.sport || /^rest\b/i.test(p.session))
  const heading = done ? "Done" : resting ? "Rest" : CALL[r.recommendation] || "As planned"
  const open = parts.filter(p => !isDone(p))

  let session: View["session"]
  if (!done && !resting && open.length) {
    const p = open[0]
    const time = (p.summary || "").match(/^\s*([\d–-]+\s*min)/i)
    session = {
      label: [cap(p.sport || "session"), time && time[1].replace(/(\d)min/, "$1 min")].filter(Boolean).join(" · ").toUpperCase(),
      title: strip(p.session),
      steps: (p.steps || []).map((s: any) => (typeof s === "string" ? parseStep(s) : s)),
    }
  }
  return {
    heading,
    reasons: done ? [] : reasons(r),
    session,
    more: Math.max(0, open.length - 1),
    tomorrow: t.tomorrow || undefined,
  }
}
