// Analyze this run: refetch the run and its context from Garmlink, ask Claude,
// save what it said once, and record once what the athlete did with it.
// Nothing is kept in the page: the memory is Garmlink's run_analyses.
import { findTable, tableRows } from '../plan-lib/plan.ts';
import { tableHeaders } from '../plan-lib/markdown.ts';
import { LOST, NOT_SENT, asError, cap, explain, fmt, getPlan, mi, state, tool, val } from './store.svelte.ts';
import type { Activity, Analysis, AnalysisResult } from './types.ts';

let sample: ClaudeSample | null = null;
// Claude is reached through the page's sample capability; without it the link stays hidden.
export async function lookForClaude() {
  try { sample = await claude.use('sample'); } catch (e) { sample = null; }
  state.canAsk = !!sample;
}

const same = (a: Analysis) => !!state.analysis && state.analysis.run === a.run;
const set = (patch: Partial<Analysis>) => { state.analysis = state.analysis && { ...state.analysis, ...patch }; };
const words = (s?: string) => s ? cap(String(s)) : null;
export const felt = (a: Activity) => a.feel ? [words(a.feel), a.effort_label && words(a.effort_label) + ' effort'].filter(Boolean).join(' · ') : null;
export const did = (a: Activity) => [a.distance_mi && a.distance_mi + ' mi', a.duration_min && clock(a.duration_min), a.avg_pace_per_mile && a.avg_pace_per_mile + '/mi', a.avg_hr && 'avg HR ' + Math.round(a.avg_hr)].filter(Boolean).join(' · ');
const clock = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}:${String(r).padStart(2, '0')}` : r + ' min'; };

interface Lap { distance?: number; duration?: number; averageSpeed?: number; averageHR?: number; maxHR?: number }

// Garmin's laps in miles and min/mile. Splits arrive in metres, seconds and m/s.
function laps(splits: { lapDTOs?: Lap[]; laps?: Lap[] } | null) {
  const list = splits && (splits.lapDTOs || splits.laps);
  if (!Array.isArray(list)) return null;
  const pace = (mps?: number) => { if (!mps) return null; const s = 1609.34 / mps; return Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0'); };
  return list.slice(0, 40).map(l => ({ mi: l.distance ? mi(l.distance / 1609.34) : null, min: l.duration ? Math.round(l.duration / 6) / 10 : null, pace: pace(l.averageSpeed), hr: l.averageHR ? Math.round(l.averageHR) : null, max_hr: l.maxHR ? Math.round(l.maxHR) : null }));
}

function zones() {
  const plan = getPlan(), t = plan && findTable(plan.tokens, ['zone', 'range', 'use']);
  if (!t) return null;
  const h = tableHeaders(t);
  return tableRows(t).map(r => ({ zone: r.cells[h.indexOf('zone')], range: r.cells[h.indexOf('range')], use: r.cells[h.indexOf('use')] }));
}

const clip = (v: unknown, n: number) => { const s = JSON.stringify(v); return s && s.length > n ? s.slice(0, n) + '…' : s; };
const text = (v: unknown, n: number) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null;

function prompt(a: Analysis) {
  const r = a.run, d = a.data;
  return `You are looking at one run for an endurance athlete, inside their training app. Use only the data below. Distances in miles, pace in min/mile. Garmin holds nothing before early August 2026, so comparisons start there at the earliest.

The run: ${clip({ date: a.date, planned: a.planned, planned_mi: a.planned_mi, ...r, feel_on_watch: r.feel || null, effort_on_watch: r.effort || null }, 1500)}
Laps: ${clip(d.laps, 4000) || 'not available'}
Recent activities, newest first (compare with runs of the same kind): ${clip(d.recent, 6000) || 'not available'}
Training zones from the athlete's plan: ${clip(zones(), 1500) || 'not available'}
Recovery over the last two weeks: ${clip(val('sleep'), 3000) || 'not available'}
Earlier analyses of their runs, newest first, with what the athlete did with each suggestion: ${clip(d.past, 4000) || 'none yet'}

Write for someone who needs a low cognitive load: short, concrete, plain words, numbers where they help, no markdown, no praise, no hedging. Don't contradict an earlier analysis without saying why. Answer with JSON only:
{"against": "what you compared this run with, and since when, under 50 characters, e.g. \\"Your last 4 long runs · since Nov 21\\"",
 "findings": ["exactly three findings, each one sentence under 140 characters"],
 "interpretation": "one sentence under 200 characters on what the findings mean together",
 "suggestion": "one change to an upcoming session, as an imperative under 70 characters, or null if nothing should change"}`;
}

export async function openAnalysis({ run, planned, planned_mi, date }: { run: Activity; planned?: string; planned_mi?: number; date: string }) {
  state.analysis = { run, planned, planned_mi, date, step: 'reading', data: {} };
  // The run as the sheet holds it, so a later open of another run is told apart.
  const mine = state.analysis.run;
  const id = run.activity_id!;
  const [det, splits, recent, past] = await Promise.allSettled([
    tool('get_activity', { activity_id: id }), tool('get_activity_splits', { activity_id: id }),
    tool('get_activities', { limit: 20 }), tool('get_run_analyses', { limit: 8 })
  ]);
  if (!state.analysis || state.analysis.run !== mine) return;
  const lost = [det, splits, recent, past].find((x): x is PromiseRejectedResult => x.status === 'rejected' && LOST.includes(asError(x.reason).code));
  if (lost) { set({ step: 'failed', error: explain(asError(lost.reason)) }); return; }
  const v = det.status === 'fulfilled' && det.value || {};
  // The watch's answers are only in the activity's details.
  const merged = { ...$state.snapshot(run), ...(v.feel ? { feel: v.feel, effort: v.effort, effort_label: v.effort_label } : {}) };
  const data = {
    laps: splits.status === 'fulfilled' ? laps(splits.value) : null,
    recent: recent.status === 'fulfilled' && Array.isArray(recent.value) ? recent.value.filter((x: Activity) => x.activity_id !== id).slice(0, 15) : null,
    past: past.status === 'fulfilled' && past.value ? past.value.analyses : null
  };
  set({ run: merged, data });
  ask();
}

export async function ask() {
  if (!state.analysis || !sample) return;
  set({ step: 'asking', error: null });
  const a = state.analysis;
  let out: any;
  try {
    out = await sample.json(prompt(a));
  } catch (x) {
    if (!same(a)) return;
    const e = x as { code?: string } | null;
    if (e && e.code === 'not_granted') { state.canAsk = false; set({ step: 'failed', error: 'This page isn\'t allowed to ask Claude, so there\'s no analysis.' }); return; }
    set({ step: 'failed', error: e && e.code === 'rate_limited' ? 'Claude is busy right now, so there\'s no analysis yet. Try again in a few minutes.' : 'Claude couldn\'t answer, so there\'s no analysis yet.' });
    return;
  }
  if (!same(a)) return;
  const findings = Array.isArray(out && out.findings) ? (out.findings as unknown[]).map(f => text(f, 300)).filter((f): f is string => !!f).slice(0, 6) : [];
  const interpretation = text(out && out.interpretation, 400);
  if (!findings.length || !interpretation) { set({ step: 'failed', error: 'Claude\'s answer couldn\'t be read, so there\'s no analysis yet.' }); return; }
  const result: AnalysisResult = { against: text(out.against, 80), findings, interpretation, suggestion: text(out.suggestion, 200) };
  set({ step: 'shown', result });
  save(result);
}

// Once, as soon as it is shown. Never retried: a lost answer may have saved.
async function save(result: AnalysisResult) {
  const a = state.analysis!;
  try {
    const v = await tool<{ id?: string }>('save_run_analysis', { activity_id: a.run.activity_id, activity_date: a.date, findings: result.findings, interpretation: result.interpretation, ...(result.suggestion ? { suggestion: result.suggestion } : {}) }, { read: false });
    if (same(a)) set({ id: v && v.id });
  } catch (x) {
    if (same(a)) set({ saveError: NOT_SENT.includes(asError(x).code) ? 'This analysis wasn\'t saved, so later analyses won\'t see it.' : 'It\'s unclear whether this analysis was saved.' });
  }
}

// What the athlete did with the suggestion, sent once.
export async function respond(response: 'accepted' | 'dismissed' | 'ignored') {
  const a = state.analysis;
  if (!a || !a.id || a.responded) return;
  const id = a.id;
  set({ responded: response });
  try { await tool('set_run_analysis_response', { analysis_id: id, response }, { read: false }); } catch (e) { /* the analysis stands; only the response is missing */ }
}

export function closeAnalysis() {
  const a = state.analysis;
  if (a && a.result && a.result.suggestion && a.id && !a.responded) respond('ignored');
  state.analysis = null;
}

export const runLabel = (run: Activity, date: string) => [fmt(date, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', ''), run.distance_mi && run.distance_mi + ' mi'].filter(Boolean).join(' · ');
