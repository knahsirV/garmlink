// Pain check-in: where it hurts and how much, saved once through Garmlink.
// The rule that turns a report into an easier call lives on the server
// (garmlink/tools/checkins.py, pain_call); the page only says what will happen.
import { LOST, NOT_SENT, add, emit, explain, refresh, state, today, tool, val } from './store.js';

export const PLACES = ['foot', 'ankle', 'calf', 'shin', 'knee', 'hip', 'back', 'other'];
export const SIDES = ['left', 'right', 'both'];
// 1 to 10, in words: the athlete sets a feeling, never a number.
export const WORDS = ['', 'Barely there', 'Noticeable, then gone', 'Noticeable while running', 'Bothers me while running',
  'Bothers me after, too', 'Changes how I run', 'Hurts walking around', 'Hurts at rest', 'Hard to walk', "Can't run on it"];
// The server's thresholds, only to say what a report will do before it is sent.
export const PAIN_EASY = 4, PAIN_REST = 7;

const set = patch => { state.checkin = state.checkin && { ...state.checkin, ...patch }; emit(); };

// The check-ins get_today returned for a date and moment.
export const logged = (t, date, moment) => (t.checkins || []).filter(c => c.checkin_date === date && c.moment === moment);

// Pain in this spot the day before `date`, which makes the call easy at any level.
export function sameSpot(t, c) {
  const before = add(c.date, -1);
  return c.pain && c.where && (t.checkins || []).some(o => o.pain && o.checkin_date === before && o.where === c.where &&
    (!o.side || !c.side || o.side === c.side || o.side === 'both' || c.side === 'both'));
}

export function openCheckin({ moment, about, activity_id, watch }) {
  state.note = null;
  state.checkin = { moment, about, activity_id, watch, date: today(), pain: null, where: null, side: null, level: null, note: '', noting: false, step: 'ask' };
  emit();
}

export const change = patch => set({ ...patch, error: null });

export const ready = c => c.pain === false || (c.pain === true && c.where && c.level);

export async function logIt() {
  const c = state.checkin;
  if (!c || c.step !== 'ask' || !ready(c)) return;
  set({ step: 'writing', error: null });
  const input = { checkin_date: c.date, moment: c.moment, pain: c.pain };
  if (c.pain) Object.assign(input, { where: c.where, level: c.level }, c.side && { side: c.side });
  if (c.activity_id) input.activity_id = c.activity_id;
  if (c.note.trim()) input.note = c.note.trim().slice(0, 300);
  try {
    // Once only: a write is never repeated without a new tap.
    const v = await tool('save_pain_checkin', input, { read: false });
    state.checkin = null;
    // The server judges one report; the same spot two days running needs yesterday's too.
    const next = v.next_call === 'rest' ? 'rest' : v.next_call === 'easy' || (val('today') && sameSpot(val('today'), c)) ? 'easy' : null;
    const when = c.moment === 'morning' ? "Today's call" : "Tomorrow's call";
    state.note = { plain: true, title: 'Check-in logged.', lines: next ? [`${when} turns ${next}.`] : [] };
  } catch (x) {
    if (LOST.includes(x.code) || NOT_SENT.includes(x.code) || x.code === 'tool_error') {
      set({ step: 'ask', error: x.code === 'tool_error' ? x.message : explain(x) + ' Nothing was saved.' });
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
  emit();
}
