// Ease today's run: preview what changes, then write the plan, log and watch once.
// The rule lives on the server (plan_edit.ease); the page only shows its answer.
import { LOST, NOT_SENT, emit, explain, refresh, state, tool } from './store.js';

// The server's rule, only to name the button before the preview answers:
// 80% of the distance, to the half mile, at least 1.5 mi.
export const easedMiles = mi => Math.max(1.5, Math.round(mi * 0.8 * 2) / 2);

const set = patch => { state.ease = state.ease && { ...state.ease, ...patch }; emit(); };
const args = e => ({ date_str: e.date, session: e.session, reason: e.reason });

export async function openEase({ session, date, reason }) {
  state.note = null;
  state.ease = { session, date, reason: (reason || '').slice(0, 190), step: 'reading' };
  emit();
  look();
}

export async function look() {
  const e = state.ease;
  set({ step: 'reading', error: null });
  try {
    const v = await tool('preview_eased_run', args(e));
    if (state.ease !== null && state.ease.session === e.session) set({ step: 'review', view: v });
  } catch (x) {
    if (!state.ease) return;
    set({ step: 'failed', error: x.code === 'tool_error' ? x.message : explain(x), sent: false });
  }
}

export async function put() {
  const e = state.ease;
  if (!e || e.step !== 'review') return;
  set({ step: 'writing', error: null });
  try {
    // Once only: a write is never repeated without a new tap and a new preview.
    const v = await tool('apply_eased_run', { ...args(e), token: e.view.token }, { read: false });
    state.ease = null;
    state.note = { title: v.watch + ' is on your watch. Sync it, then start it there.', lines: v.unfinished || [] };
  } catch (x) {
    if (LOST.includes(x.code) || NOT_SENT.includes(x.code) || x.code === 'tool_error') {
      // Garmlink said no, or the call never left: its message says what changed.
      set({ step: 'failed', error: x.code === 'tool_error' ? x.message : explain(x) + ' Nothing was changed.', sent: false });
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
  emit();
}
