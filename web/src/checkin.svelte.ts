// Pain check-in: where it hurts and how much, saved once through Garmlink.
// The rule that turns a report into an easier call lives on the server
// (garmlink/tools/checkins.py, pain_call); the page only says what will happen.
import { LOST, NOT_SENT, add, asError, explain, refresh, state, today, tool, val } from './store.svelte.ts';
import type { CheckinForm, Today } from './types.ts';

export const PLACES = ['foot', 'ankle', 'calf', 'shin', 'knee', 'hip', 'back', 'other'];
export const SIDES = ['left', 'right', 'both'];
// 1 to 10, in words: the athlete sets a feeling, never a number.
export const WORDS = ['', 'Barely there', 'Noticeable, then gone', 'Noticeable while running', 'Bothers me while running',
  'Bothers me after, too', 'Changes how I run', 'Hurts walking around', 'Hurts at rest', 'Hard to walk', "Can't run on it"];
// The server's thresholds, only to say what a report will do before it is sent.
export const PAIN_EASY = 4, PAIN_REST = 7;

const set = (patch: Partial<CheckinForm>) => { state.checkin = state.checkin && { ...state.checkin, ...patch }; };

// The check-ins get_today returned for a date and moment.
export const logged = (t: Today, date: string, moment: 'after' | 'morning') => (t.checkins || []).filter(c => c.checkin_date === date && c.moment === moment);

// Pain in this spot the day before `date`, which makes the call easy at any level.
export function sameSpot(t: Today, c: CheckinForm): boolean {
  const before = add(c.date, -1);
  return !!c.pain && !!c.where && (t.checkins || []).some(o => o.pain && o.checkin_date === before && o.where === c.where &&
    (!o.side || !c.side || o.side === c.side || o.side === 'both' || c.side === 'both'));
}

export function openCheckin({ moment, about, activity_id, watch }: { moment: 'after' | 'morning'; about: string; activity_id?: number | string; watch?: string | null }) {
  state.note = null;
  state.checkin = { moment, about, activity_id, watch, date: today(), pain: null, where: null, side: null, level: null, note: '', noting: false, step: 'ask' };
}

export const change = (patch: Partial<CheckinForm>) => set({ ...patch, error: null });

export const ready = (c: CheckinForm) => c.pain === false || (c.pain === true && !!c.where && !!c.level);

export async function logIt() {
  const c = state.checkin;
  if (!c || c.step !== 'ask' || !ready(c)) return;
  const form = $state.snapshot(c);
  set({ step: 'writing', error: null });
  const input: Record<string, unknown> = { checkin_date: form.date, moment: form.moment, pain: form.pain };
  if (form.pain) Object.assign(input, { where: form.where, level: form.level }, form.side && { side: form.side });
  if (form.activity_id) input.activity_id = form.activity_id;
  if (form.note.trim()) input.note = form.note.trim().slice(0, 300);
  try {
    // Once only: a write is never repeated without a new tap.
    const v = await tool<{ next_call?: string }>('save_pain_checkin', input, { read: false });
    state.checkin = null;
    // The server judges one report; the same spot two days running needs yesterday's too.
    const t = val('today');
    const next = v.next_call === 'rest' ? 'rest' : v.next_call === 'easy' || (t && sameSpot(t, form)) ? 'easy' : null;
    const when = form.moment === 'morning' ? "Today's call" : "Tomorrow's call";
    state.note = { plain: true, title: 'Check-in logged.', lines: next ? [`${when} turns ${next}.`] : [] };
  } catch (x) {
    const err = asError(x);
    if (LOST.includes(err.code) || NOT_SENT.includes(err.code) || err.code === 'tool_error') {
      set({ step: 'ask', error: err.code === 'tool_error' ? err.message : explain(err) + ' Nothing was saved.' });
      return;
    }
    state.checkin = null;
    state.note = { title: 'No clear answer from Garmlink.', lines: ['The check-in may or may not be saved. Look for it here before logging it again.'] };
  }
  refresh();
}

export function closeCheckin() {
  if (state.checkin && state.checkin.step === 'writing') return;
  state.checkin = null;
}
