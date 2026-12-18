// The artifact's one big fact is set in Doto (round dots, weight 900). A widget
// can't load that font, so the same look is drawn here: each character is a
// grid of round dots, lit dots only, like Doto's ROND 100 axis. Glyphs are
// proportional, 7 rows above the baseline and 2 below for descenders.

import { Circle, HStack, VStack } from "scripting"
import { C } from "./theme"

const G: Record<string, string[]> = {
  " ": ["000", "000", "000", "000", "000", "000", "000"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["111", "010", "010", "010", "010", "010", "111"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  a: ["0000", "0000", "0110", "0001", "0111", "1001", "0111"],
  d: ["0001", "0001", "0111", "1001", "1001", "1001", "0111"],
  e: ["0000", "0000", "0110", "1001", "1111", "1000", "0111"],
  g: ["0000", "0000", "0111", "1001", "1001", "1001", "0111", "0001", "0110"],
  i: ["1", "0", "1", "1", "1", "1", "1"],
  k: ["1000", "1000", "1001", "1010", "1100", "1010", "1001"],
  l: ["1", "1", "1", "1", "1", "1", "1"],
  n: ["0000", "0000", "1110", "1001", "1001", "1001", "1001"],
  o: ["0000", "0000", "0110", "1001", "1001", "1001", "0110"],
  p: ["0000", "0000", "1110", "1001", "1001", "1001", "1110", "1000", "1000"],
  s: ["0000", "0000", "0111", "1000", "0110", "0001", "1110"],
  t: ["010", "010", "111", "010", "010", "010", "001"],
  y: ["0000", "0000", "1001", "1001", "1001", "1001", "0111", "0001", "0110"],
}

function glyph(ch: string) {
  return G[ch] ?? G[ch.toUpperCase()] ?? G.O
}

const gapOf = (dot: number) => Math.max(0.5, Math.round(dot * 0.3 * 2) / 2)
const lineGap = (dot: number) => 2 * gapOf(dot) // Doto sets lines nearly touching (line-height .95)
const LETTER_GAP = 1 // blank columns between letters

/** Width of a line in dot columns. */
function columns(line: string) {
  const cols = [...line].reduce((n, ch) => n + glyph(ch)[0].length, 0)
  return cols + Math.max(0, line.length - 1) * LETTER_GAP
}

/** Split into at most `maxLines` lines at spaces, as evenly as possible. */
function lines(text: string, maxLines: number): string[] {
  const words = text.split(" ")
  if (maxLines < 2 || words.length < 2) return [text]
  let best = [text], widest = columns(text)
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ")
    const w = Math.max(columns(a), columns(b))
    if (w < widest) { best = [a, b]; widest = w }
  }
  return best
}

/** The largest dot that fits `text` in the box, allowing up to `maxLines` lines. */
export function fit(text: string, width: number, height: number, maxLines = 1, maxDot = 9) {
  let choice = { dot: 1.5, lines: [text] }
  for (const n of Array.from({ length: maxLines }, (_, i) => i + 1)) {
    const ls = lines(text, n)
    for (let dot = maxDot; dot >= 1.5; dot -= 0.5) {
      const g = gapOf(dot), pitch = dot + g
      const w = Math.max(...ls.map(columns)) * pitch - g
      const h = ls.reduce((s, l) => s + rows(l), 0) * pitch - g + (ls.length - 1) * lineGap(dot)
      if (w <= width && h <= height) {
        if (dot > choice.dot) choice = { dot, lines: ls }
        break
      }
    }
  }
  return choice
}

function rows(line: string) {
  return [...line].some(ch => glyph(ch).length > 7) ? 9 : 7
}

function Line({ text, dot, color }: { text: string; dot: number; color: string }) {
  const g = gapOf(dot), n = rows(text), off = "rgba(0,0,0,0)"
  return (
    <VStack spacing={g} alignment="leading">
      {Array.from({ length: n }, (_, r) => (
        <HStack spacing={g}>
          {[...text].flatMap((ch, i) => {
            const row = glyph(ch)[r] ?? "0".repeat(glyph(ch)[0].length)
            const dots = row.split("").map(bit => (
              <Circle fill={bit === "1" ? color : off} frame={{ width: dot, height: dot }} />
            ))
            return i < text.length - 1
              ? [...dots, ...Array.from({ length: LETTER_GAP }, () => <Circle fill={off} frame={{ width: dot, height: dot }} />)]
              : dots
          })}
        </HStack>
      ))}
    </VStack>
  )
}

/** Text in dot-matrix, already split into lines by `fit`. */
export function DotText({ lines, dot, color = C.ink }: { lines: string[]; dot: number; color?: string }) {
  return (
    <VStack spacing={lineGap(dot)} alignment="leading">
      {lines.map(l => <Line text={l} dot={dot} color={color} />)}
    </VStack>
  )
}
