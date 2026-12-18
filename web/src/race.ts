// The next race and Garmin's estimate for it, for the Stats tile.
import { findTable, tableRows } from '../plan-lib/plan.ts';
import { tableHeaders } from '../plan-lib/markdown.ts';
import type { Plan } from './store.svelte.ts';
import type { Capability } from './types.ts';

export const time = (s?: string) => s ? s.replace(/^0:/, '') : '–';

const iso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const RACES: [string, number][] = [['5k', 3.107], ['10k', 6.214], ['half_marathon', 13.109], ['marathon', 26.219]];
const secs = (t?: string) => t ? t.split(':').reduce((n, x) => n * 60 + Number(x), 0) : 0;
const clock = (n: number) => { n = Math.round(n); const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), s = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };

// A race's distance in miles, from its name ("NYRR BK 5K", "NYC Half") or the
// distance the plan gives it.
export function raceMiles(name: string, given: number | null): number | null {
  const n = name.toLowerCase();
  if (/\bhalf\b/.test(n)) return 13.109;
  if (/\bmarathon\b/.test(n)) return 26.219;
  const k = n.match(/\b(\d+(?:\.\d+)?)\s*k\b/), m = n.match(/\b(\d+(?:\.\d+)?)\s*(?:mi|miler|mile)s?\b/);
  if (k) return parseFloat(k[1]) * 0.621371;
  if (m) return parseFloat(m[1]);
  return given && given > 0 ? given : null;
}

export interface Race { date: string; name: string; miles: number | null }

// The first race on or after today: a race week in the block's progression, or
// a dated row of the event calendar (Event date / Event). Rows without a day,
// such as "March 2027" or "TBD", are skipped.
export function nextRace(plan: Plan, now: string): Race | null {
  const found: Race[] = [];
  if (plan.race) found.push({ date: plan.race.date, name: (plan.race.row.cells[plan.headers.indexOf('note')] || plan.race.row.cells[plan.race.row.cells.length - 1] || '').replace(/^race:\s*/i, ''), miles: plan.race.long });
  const t = findTable(plan.tokens, ['event date', 'event']);
  if (t) {
    const h = tableHeaders(t);
    for (const r of tableRows(t)) {
      const when = (r.cells[h.indexOf('event date')] || '').replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '');
      if (!/[A-Za-z]{3,}\.?\s+\d{1,2}\b/.test(when)) continue;
      const d = new Date(/\d{4}/.test(when) ? when : `${when} ${now.slice(0, 4)}`);
      if (!isNaN(+d)) found.push({ date: iso(d), name: r.cells[h.indexOf('event')] || '', miles: null });
    }
  }
  return found.filter(r => r.name && r.date >= now).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
}

// Garmin's prediction for the race's distance; for any other distance, scaled
// from the nearest prediction with Riegel's formula (time grows as distance^1.06).
export function estimate(c: Capability, miles: number | null): { time: string; from: string | null } | null {
  const known = RACES.filter(([k]) => c['predicted_' + k]);
  if (!known.length || !miles) return null;
  const [k, d] = known.reduce((a, b) => Math.abs(Math.log(b[1] / miles)) < Math.abs(Math.log(a[1] / miles)) ? b : a);
  const exact = Math.abs(d - miles) < 0.15, given = c['predicted_' + k] as string;
  return { time: exact ? time(given) : clock(secs(given) * Math.pow(miles / d, 1.06)), from: exact ? null : k.replace('_', ' ').replace(/^(\d+)k$/, '$1K') };
}
