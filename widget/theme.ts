// The artifact's "Paper and signal" tokens, from web/DESIGN.md and web/src/theme.css.
// Keep these in step with theme.css: the widget is meant to read as the same app.

export const ARTIFACT_URL = "https://claude.ai/artifact/LCz2Z8pMzACtWNhQmuUCHH"

export const C = {
  bg: "#F1EFEA",       // paper
  skyTop: "#D8E2E2",   // first stop of the sky glow over paper
  warm: "#F0E6DA",     // the low-sun glow, bottom right, flattened onto paper
  surface: "#FBFAF7",
  line: "#D9D6CE",
  ink: "#15171A",
  ink2: "#585B5F",
  dim: "#D6D3CB",      // unlit dots
  red: "#B4360F",      // signal: "live" and today only
  pillBg: "#15171A",
  pillInk: "#FBFAF7",
}

// The sky wash: navy-teal at the top fading through warm paper by ~half height,
// then the low-sun warmth at the bottom. WidgetKit has no blend modes or grain,
// so the radial glows are approximated with one vertical gradient.
export const SKY = {
  gradient: [
    { color: C.skyTop, location: 0 },
    { color: "#E9EAE5", location: 0.28 },
    { color: C.bg, location: 0.55 },
    { color: C.warm, location: 1 },
  ],
  startPoint: { x: 0.3, y: 0 },
  endPoint: { x: 0.7, y: 1 },
}

// Geist Mono caps labels: 11px, tracking .08em. Custom fonts can't ship inside
// a Scripting widget, so the system monospaced design stands in for Geist Mono
// and SF stands in for Plus Jakarta Sans. Doto is drawn dot by dot (dots.tsx).
export const MONO = { fontDesign: "monospaced" as const }
export const tracking = (size: number) => size * 0.08
