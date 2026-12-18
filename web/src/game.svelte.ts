// The game's rules for showing it. Garmlink works it all out (get_game); the
// page only shows it, and remembers on this device which updates were seen.
import { fmt, today, val } from './store.svelte.ts';
import type { Game, GameEvent } from './types.ts';

const KEY = 'training.seen';
const stored = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) as string) || []; } catch (e) { return []; } };
const seen = $state({ ids: stored() });
export const id = (e: GameEvent) => [e.date, e.kind, e.status || '', e.text].join('|');
export const weekday = (d: string) => fmt(d, { weekday: 'long' });
export const signed = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n);

export const game = (): Game | null => { const g = val('game'); return g && g.caught_up ? g : null; };

// Earnings not yet seen, newest first. A foul stands in for the bonus it voided.
export function updates(): GameEvent[] {
  const g = game();
  if (!g) return [];
  const ids = new Set(seen.ids), fouled = new Set(g.recent.filter(e => e.kind === 'foul').map(e => e.date));
  return g.recent.filter(e => !ids.has(id(e)) && !(e.kind === 'bonus' && fouled.has(e.date)) && !(e.kind === 'record' && e.status === 'foul'));
}

export function dismiss(e: GameEvent) {
  seen.ids = [id(e), ...seen.ids].slice(0, 200);
  try { localStorage.setItem(KEY, JSON.stringify(seen.ids)); } catch (x) { /* private mode */ }
}

// XP the athlete is shown for an event: what it banked, or what it would.
export const shown = (e: GameEvent) => e.status === 'foul' ? e.voided : e.xp;

// What a bad report does to a pending bonus today.
export const pendingToday = () => { const g = game(); return g ? g.pending.filter(p => p.date === today() && p.kind === 'bonus') : []; };
