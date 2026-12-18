// Ease today's run: preview what changes, then write the plan, log and watch once.
// The rule lives on the server (plan_edit.ease); the page only shows its answer.
import { LOST, NOT_SENT, asError, explain, refresh, state, tool } from './store.svelte.ts';
import type { ChangeView, Ease } from './types.ts';

// The server's rule, only to name the button before the preview answers:
// 80% of the distance, to the half mile, at least 1.5 mi.
export const easedMiles = (mi: number) => Math.max(1.5, Math.round(mi * 0.8 * 2) / 2);

const set = (patch: Partial<Ease>) => { state.ease = state.ease && { ...state.ease, ...patch }; };
const args = (e: Ease) => ({ date_str: e.date, session: e.session, reason: e.reason });

export async function openEase({ session, date, reason }: { session: string; date: string; reason?: string }) {
  state.note = null;
  state.ease = { session, date, reason: (reason || '').slice(0, 190), step: 'reading' };
  look();
}

export async function look() {
  const e = state.ease!;
  set({ step: 'reading', error: null });
  try {
    const v = await tool<ChangeView>('preview_eased_run', args(e));
    if (state.ease !== null && state.ease.session === e.session) set({ step: 'review', view: v });
  } catch (x) {
    if (!state.ease) return;
    const err = asError(x);
    set({ step: 'failed', error: err.code === 'tool_error' ? err.message : explain(err), sent: false });
  }
}

export async function put() {
  const e = state.ease;
  if (!e || e.step !== 'review') return;
  const input = { ...args(e), token: e.view!.token };
  set({ step: 'writing', error: null });
  try {
    // Once only: a write is never repeated without a new tap and a new preview.
    const v = await tool<{ watch: string; unfinished?: string[] }>('apply_eased_run', input, { read: false });
    state.ease = null;
    state.note = { title: v.watch + ' is on your watch. Sync it, then start it there.', lines: v.unfinished || [] };
  } catch (x) {
    const err = asError(x);
    if (LOST.includes(err.code) || NOT_SENT.includes(err.code) || err.code === 'tool_error') {
      // Garmlink said no, or the call never left: its message says what changed.
      set({ step: 'failed', error: err.code === 'tool_error' ? err.message : explain(err) + ' Nothing was changed.', sent: false });
      return;
    }
    state.ease = null;
    state.note = { title: 'No clear answer from Garmlink.', lines: ['The easier run may or may not be on your watch. Check today here and on Garmin before trying again.'] };
  }
  refresh();
}

export function closeEase() {
  if (state.ease && state.ease.step === 'writing') return;
  state.ease = null;
}
