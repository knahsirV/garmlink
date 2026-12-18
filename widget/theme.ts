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

// What the widget draws with. The paper look needs its own background, which iOS
// takes away in two cases, so there are two more palettes:
// - GLASS: a Scripting Blur or Transparent Background widget. The system draws a
//   dark backdrop and leaves the colours alone, so ink turns light.
// - ACCENT: the Home Screen's Clear or Tinted style (WidgetKit's accented
//   rendering). iOS recolours everything itself and keeps only how opaque and
//   how dark each thing is, so the signal red is drawn in ink, or it vanishes.
export type Palette = { ink: string; ink2: string; dim: string; line: string; red: string; card: string }
export const PAPER: Palette = { ink: C.ink, ink2: C.ink2, dim: C.dim, line: C.line, red: C.red, card: "rgba(251,250,247,0.6)" }
export const GLASS: Palette = {
  ink: "#FFFFFF", ink2: "rgba(255,255,255,0.72)", dim: "rgba(255,255,255,0.28)",
  line: "rgba(255,255,255,0.18)", red: "#FF6A3D", card: "rgba(255,255,255,0.10)",
}
export const ACCENT: Palette = { ink: C.ink, ink2: C.ink2, dim: "rgba(21,23,26,0.3)", line: "rgba(21,23,26,0.25)", red: C.ink, card: "rgba(0,0,0,0)" }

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
