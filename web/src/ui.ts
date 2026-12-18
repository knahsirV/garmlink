// Shared helpers for the app's pieces, in the language of design/visual-training-today.html.
import type { Step } from './types.ts';

export const SPORT_ICON: Record<string, string> = { running: 'run', strength: 'lift', swimming: 'swim', cycling: 'bike', mobility: 'mobility' };

// "Romanian deadlift — 4 x 3–5, heavy" to name, amount and note.
export function parseStep(text: string): Step {
  const m = String(text).match(/^(.+?)\s+—\s+(.+)$/);
  if (!m) return { name: text };
  const [amount, ...note] = m[2].split(/,\s*/);
  return { name: m[1], amount: amount.replace(/(\d) x (\d)/g, '$1 × $2'), note: note.join(', ') };
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
