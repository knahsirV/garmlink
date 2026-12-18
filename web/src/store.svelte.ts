// All of the page's data and every call to Garmlink. No markup in here: the
// components read `state` and the helpers, and Svelte redraws whatever read
// something that changed.
import { tokenize, plainText, tableHeaders } from '../plan-lib/markdown.ts';
import type { Token, Table } from '../plan-lib/markdown.ts';
import {
  findTable, datedRows, isRaceRow, currentBlockWeek, primaryFamily, familyOf,
  matchMobility, mobilityRows, libraryDetails, datedSession, scopedList, tableRows
} from '../plan-lib/plan.ts';
import type { DatedRow, MobilityRow } from '../plan-lib/plan.ts';
import type { Activity, CallError, Change, ChangeView, Reads, Session, SavedNote, Step, Tab, Week, Analysis, Ease, CheckinForm } from './types.ts';

const SERVER = 'Garmlink';
const iso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s: string, n: number) => { const d = day(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const mondayOf = (s: string) => add(s, -((day(s).getDay() + 6) % 7));
const gap = (a: string, b: string) => Math.round((+day(b) - +day(a)) / 864e5);
const today = () => iso(new Date());
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => day(s).toLocaleDateString('en-US', o);
const short = (s: string) => fmt(s, { month: 'short', day: 'numeric' });
const mi = (n: number) => Math.round(n * 10) / 10;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/* ---- Data: live answers, with the last good ones kept on this device ---- */

const KEY = 'training.';
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(KEY + k) as string); } catch (e) { return null; } };
const save = (k: string, v: unknown) => { try { v ? localStorage.setItem(KEY + k, JSON.stringify(v)) : localStorage.removeItem(KEY + k); } catch (e) { /* private mode */ } };

type ReadKey = keyof Reads;
const CALLS: Record<ReadKey, () => [string, Record<string, unknown>]> = {
  plan: () => ['get_training_plan', {}],
  today: () => ['get_today', { date_str: today() }],
  volume: () => ['get_session_counts', { days: 90 }],
  fitness: () => ['get_progression_check', {}],
  sleep: () => ['get_recovery_trend', { days: 14 }],
  game: () => ['get_game', {}]
};
const PROGRESS: ReadKey[] = ['volume', 'fitness', 'sleep'];
const weekKey = (monday: string) => 'week:' + monday;
const callFor = (k: string): [string, Record<string, unknown>] => k.startsWith('week:') ? ['get_plan_vs_actual', { days: 7, end_date: add(k.slice(5), 6) }] : CALLS[k as ReadKey]();

interface Entry { value: any; at: number }
const data = $state<Record<string, Entry>>({});
const failed = $state<Record<string, boolean>>({});
const pending: Record<string, Promise<void> | undefined> = {};
function val<K extends ReadKey>(k: K): Reads[K] | undefined;
function val(k: string): unknown;
function val(k: string) { return data[k] && data[k].value; }
const week = (monday: string): Week | undefined => val(weekKey(monday)) as Week | undefined;

/* ---- What the plan says about a date ---- */

interface PlanWeek { row: DatedRow; date: string; monday: string; miles: number; long: number }
export interface Plan {
  from: unknown;
  parts: { label: string; tokens: Token[] }[];
  tokens: Token[];
  headers: string[];
  rows: DatedRow[];
  weeks: PlanWeek[];
  race: PlanWeek | undefined;
  mobility: MobilityRow[];
  template: Table | null;
  start?: string;
}

// Parsed once per plan answer. Raw state: the tokens are read, never changed.
let plan = $state.raw<Plan | null>(null);
function readPlan() {
  const p = val('plan')!;
  if (plan && plan.from === p) return;
  const parts = p.parts.map(x => ({ label: cap(x.path.split('/').pop()!.replace(/\.md$/, '')), tokens: tokenize(x.markdown) }));
  const tokens = parts.flatMap(x => x.tokens), table = findTable(tokens, ['week', 'date', 'distance']);
  const headers = table ? tableHeaders(table) : [], rows = table ? datedRows(table) : [];
  const weeks = rows.map(r => ({ row: r, date: iso(r.date), monday: mondayOf(iso(r.date)), miles: parseFloat(r.cells[headers.indexOf('week total')]), long: parseFloat(r.cells[headers.indexOf('distance')]) }));
  const race = weeks.find(w => isRaceRow(w.row, headers));
  const next: Plan = { from: p, parts, tokens, headers, rows, weeks, race, mobility: mobilityRows(tokens), template: null };
  const at = tokens.indexOf(findTable(tokens, ['day', 'session'])!);
  next.template = at > -1 ? tokens[at] as Table : null;
  for (let i = at; i >= 0; i--) {
    const t = tokens[i];
    if (t.type !== 'heading') continue;
    const m = plainText(t.tokens).match(/\(from (.+?)\)/i);
    // The template's first day, read the way the app reads every other date.
    if (m && weeks.length) next.start = [0, -1, 1].map(n => iso(new Date(m[1] + ' ' + (day(weeks[0].date).getFullYear() + n)))).find(s => Math.abs(gap(s, weeks[0].date)) < 60);
    break;
  }
  plan = next;
}

function plannedText(date: string): string {
  const p = plan!, dated = datedSession(p.tokens, day(date));
  if (dated) return dated.session;
  if (!p.template || (p.start && date < p.start)) return '';
  const h = tableHeaders(p.template), name = fmt(date, { weekday: 'long' });
  const row = tableRows(p.template).find(r => r.cells[h.indexOf('day')] === name);
  return row ? row.cells[h.indexOf('session')] : '';
}

// Sessions on a date: Garmlink's answer when it has arrived, the plan until then.
function sessionsOn(date: string): { list: Session[]; extra: Activity[]; blank: boolean } {
  const w = week(mondayOf(date));
  if (w) return { list: w.sessions.filter(s => s.date === date), extra: w.unplanned.filter(a => a.date === date), blank: (w.days_without_a_plan || []).includes(date) };
  const text = date < today() ? '' : plannedText(date);
  return { list: text.split('→').map(s => s.trim()).filter(familyOf).map(planned => ({ date, planned, status: 'to do' })), extra: [], blank: false };
}

const runs = (w: Week) => [...w.sessions.map(s => s.actual), ...w.unplanned].filter((a): a is Activity & { distance_mi: number } => !!a && a.sport === 'running' && !!a.distance_mi);

function plannedMiles(monday: string, w?: Week): number {
  const p = plan!, row = p.weeks.find(x => x.monday === monday);
  if (row && row.miles) return row.miles;
  // Before Garmlink has answered for a week, read the distances in the dated rows.
  const list = (w ? w.sessions : monday < mondayOf(today()) ? [] : [0, 1, 2, 3, 4, 5, 6].map(i => {
    const planned = plannedText(add(monday, i)), m = planned.match(/([\d.]+)\s*mi\b/);
    return { planned, planned_mi: m ? parseFloat(m[1]) : 0 };
  })).filter(s => primaryFamily(s.planned || '') === 'run');
  return list.length && list.every(s => s.planned_mi) ? mi(list.reduce((n, s) => n + (s.planned_mi || 0), 0)) : 0;
}

// "2026-W51" to the Monday that starts it.
function isoMonday(key: string): string {
  const [y, w] = key.split('-W').map(Number);
  return add(mondayOf(y + '-01-04'), (w - 1) * 7);
}

// The snapshot is typed by hand and goes stale; Progress shows the live values.
function withoutSnapshot(tokens: Token[]): Token[] {
  const at = tokens.findIndex(t => t.type === 'heading' && t.depth === 2 && /snapshot/i.test(plainText(t.tokens)));
  if (at < 0) return tokens;
  let end = at + 1;
  const h = (t: Token) => t.type === 'heading' && t.depth <= 2;
  while (end < tokens.length && !h(tokens[end])) end++;
  return tokens.filter((t, i) => i < at || i >= end);
}

export interface UiState {
  tab: Tab;
  day: string;
  week: string;
  picked?: boolean;
  bar: null;
  doc: string;
  change: Change | null;
  note: SavedNote | null;
  msg: string | null;
  busy: boolean;
  counting?: boolean;
  gameError?: string | null;
  canAsk?: boolean;
  analysis: Analysis | null;
  ease: Ease | null;
  checkin: CheckinForm | null;
}

const OLD_TABS: Record<string, Tab> = { Today: 'Now', Progress: 'Stats', Plan: 'Now' };
const keptTab = read<string>('tab');
const state = $state<UiState>({
  tab: (keptTab && (OLD_TABS[keptTab] || keptTab)) as Tab || 'Now', day: today(), week: mondayOf(today()), bar: null, doc: 'Plan',
  change: null, note: null, msg: null, busy: false, counting: false, gameError: null, canAsk: false, analysis: null, ease: null, checkin: null
});

// Re-read the plan when its answer has changed. Called after every answer, so a
// plan that can't be parsed fails the call that brought it, not a redraw.
function emit() { if (val('plan')) readPlan(); }
const render = emit;
export const set = (patch: Partial<UiState>) => { Object.assign(state, patch); };

const setChange = (patch: Partial<Change> | null) => { state.change = patch && { ...state.change, ...patch } as Change; };
const argsOf = (c: Change) => ({ action: c.action, date_str: c.date, session: c.session, reason: c.reason, ...(c.to ? { to_date: c.to } : {}) });

const canMove = (date: string) => !plan || !plan.race || date !== plan.race.date;
function startChange(session: string, date: string) {
  state.note = null; state.change = null;
  setChange({ session, date, action: canMove(date) ? 'move' : 'skip', reason: '', step: 'ask' });
}

// Codes that mean the call never reached Garmlink. Any other failed write may
// still have gone through.
const NOT_SENT = ['approval_required', 'consent_required', 'not_granted', 'not_in_manifest', 'blocked_by_policy', 'needs_reauth', 'server_not_connected', 'selection_required', 'none', 'bad_request'];
const LOST = ['needs_reauth', 'server_not_connected', 'user_changed'];

const asError = (e: unknown): CallError => e && typeof e === 'object' && 'code' in e ? e as CallError : { code: 'upstream_error', message: String(e) };

async function connect(): Promise<ClaudeMcp> {
  mcp = mcp || await claude.use('mcp');
  if (!mcp) throw { code: 'none' };
  return mcp;
}

async function preview() {
  const c = state.change!;
  setChange({ step: 'reading', error: null });
  const still = () => state.change && state.change.session === c.session && state.change.date === c.date && state.change.step === 'reading';
  try {
    const m = await connect();
    const v = (await m.callTool(SERVER, 'preview_session_change', argsOf(c), { cache: false })).payload as ChangeView & { error?: string };
    if (!still()) return;
    setChange(v.error ? { step: 'ask', error: v.error } : { step: 'review', view: v });
  } catch (x) {
    const e = asError(x);
    if (LOST.includes(e.code)) { state.change = null; fail(e); } else if (still()) setChange({ step: 'ask', error: explain(e) });
  }
}

async function apply() {
  const c = state.change;
  if (!c || c.step !== 'review') return;
  const args = { ...argsOf(c), token: c.view!.token };
  setChange({ step: 'writing', error: null });
  try {
    // Once only: a write is never repeated without a new tap.
    const v = (await mcp!.callTool(SERVER, 'apply_session_change', args, { cache: false })).payload as { error?: string; preview?: ChangeView; unfinished?: string[]; change: string };
    if (v.error && v.preview) { setChange({ step: 'review', view: v.preview, error: 'The plan or calendar changed since you looked, so nothing was saved. This is the new version.' }); return; }
    if (v.error) { setChange({ step: 'ask', error: [v.error, ...(v.unfinished || [])].join(' ') }); return; }
    state.change = null;
    state.note = { title: v.change + '.', lines: v.unfinished || [] };
  } catch (x) {
    const e = asError(x);
    if (LOST.includes(e.code)) { state.change = null; fail(e); return; }
    if (NOT_SENT.includes(e.code)) { setChange({ step: 'review', error: e.code === 'approval_required' ? 'This needs your approval, so nothing was saved. Try again and choose Allow.' : explain(e) + ' Nothing was saved.' }); return; }
    state.change = null;
    state.note = { title: 'No clear answer from Garmlink.', lines: ['The change may or may not have been saved. Check both days here and on Garmin before trying again.'] };
  }
  refresh();
}

// After a write: everything is stale, so reload it all.
async function refresh() {
  Object.keys(data).forEach(k => { data[k].at = 0; });
  window.scrollTo(0, 0);
  while (busy) await wait(200);
  load();
}

/* ---- Garmlink ---- */

const DENIED = ['needs_reauth', 'server_not_connected', 'blocked_by_policy', 'approval_required', 'not_in_manifest', 'not_granted', 'consent_required', 'selection_required', 'user_changed'];

function explain(e: CallError, kept = ''): string {
  const said: Record<string, string> = {
    needs_reauth: 'Garmlink needs you to sign in again. Reconnect it in claude.ai under Settings, Connectors, then try again.',
    server_not_connected: 'Garmlink isn\'t connected. Check claude.ai under Settings, Connectors, then try again.',
    selection_required: 'You have more than one connector called Garmlink. Choose one when claude.ai asks, then try again.',
    not_in_manifest: 'This page isn\'t allowed to use Garmlink. Allow it in the page\'s permissions, then try again.',
    not_granted: 'This page isn\'t allowed to use Garmlink. Allow it in the page\'s permissions, then reload.',
    consent_required: 'This page needs your permission to use Garmlink. Try again to be asked.',
    approval_required: 'Reading your plan needs your approval. Try again and choose Allow.',
    blocked_by_policy: 'Garmlink\'s tools aren\'t available to this page.',
    server_unavailable: 'Garmlink didn\'t answer. It may still be starting, so try again in a minute.' + kept,
    tool_error: 'Garmlink answered with an error: ' + e.message + kept,
    none: 'This view can\'t reach Garmlink. Open the page in claude.ai or the Claude app.' + kept
  };
  return said[e.code] || 'Something went wrong reaching Garmlink (' + (e.code || e) + ').' + kept;
}

// Why the level didn't load. A tool claude.ai hasn't heard of means its copy of
// Garmlink's tool list is older than the server, which a reconnect refreshes.
const MISSING = ['not_in_manifest', 'tool_not_found', 'unknown_tool', 'method_not_found'];
function gameReason(e: CallError): string {
  if (MISSING.includes(e.code) || /unknown tool|not found|no such tool/i.test(e.message || ''))
    return 'claude.ai doesn\'t know Garmlink offers the game yet. Disconnect and reconnect Garmlink in claude.ai under Settings, Connectors, then reload this page.';
  return explain(e);
}

function tell(e: CallError) {
  state.msg = explain(e, val('plan') ? ' Showing the last data this page loaded.' : '');
}

function fail(x: unknown) {
  const err = asError(x);
  if (DENIED.includes(err.code)) {
    Object.keys(data).forEach(k => { delete data[k]; });
    try { Object.keys(localStorage).filter(k => k.startsWith(KEY) && k !== KEY + 'tab').forEach(k => localStorage.removeItem(k)); } catch (e) { /* private mode */ }
    plan = null;
  }
  tell(err);
}

let mcp: ClaudeMcp | null = null, busy = false, last = 0;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const FRESH = 6e5;
const fresh = (k: string) => !!data[k] && Date.now() - data[k].at < FRESH;

// One call per key at a time; a repeat shares the one in flight.
const get = (k: string): Promise<void> => pending[k] = pending[k] || (async () => {
  const [tool, input] = callFor(k), go = () => mcp!.callTool(SERVER, tool, input, { cache: false });
  let r;
  try {
    try { r = await go(); } catch (x) {
      const e = asError(x);
      if (!e.retryable) throw e;
      await wait(e.retryAfterMs ?? 1500 + Math.random() * 1500);
      r = await go();
    }
    const v = r.payload as { error?: string } | null;
    if (!v || typeof v !== 'object') throw { code: 'tool_error', message: 'the answer was empty.' };
    if (v.error) throw { code: 'tool_error', message: v.error };
    data[k] = { value: v, at: Date.now() }; delete failed[k];
    // Other weeks are kept only while the page is open.
    if (!k.startsWith('week:')) save(k, data[k]); else if (k === weekKey(mondayOf(today()))) save('week', { key: k, ...data[k] });
  } catch (e) { failed[k] = true; throw e; } finally { delete pending[k]; }
})();

// One call outside the cached views: a read for a sheet, or a write. Writes go
// once; only a read is retried, and only when Garmlink says it may be.
async function tool<T = any>(name: string, input: Record<string, unknown>, { read = true } = {}): Promise<T> {
  const m = await connect(), plain = $state.snapshot(input);
  const go = () => m.callTool(SERVER, name, plain, { cache: false });
  let r;
  try { r = await go(); } catch (x) {
    const e = asError(x);
    if (!read || !e.retryable) throw e;
    await wait(e.retryAfterMs ?? 1500 + Math.random() * 1500);
    r = await go();
  }
  const v = r.payload as T & { error?: string };
  if (v && typeof v === 'object' && !Array.isArray(v) && v.error) throw { code: 'tool_error', message: v.error };
  return v;
}

// Fetch what a view needs, redrawing as each answer lands.
async function want(keys: string[]) {
  if (!mcp) return;
  const done = await Promise.allSettled(keys.filter(k => !fresh(k)).map(k => get(k).then(render)));
  const bad = done.find((x): x is PromiseRejectedResult => x.status === 'rejected');
  if (bad) fail(bad.reason);
}

async function load() {
  if (busy) return;
  busy = true; last = Date.now(); state.busy = true;
  try {
    await connect();
    // The plan first: it draws the page, wakes the server, and answers any
    // permission question once.
    await get('plan'); render();
    const keys = new Set<string>(['today', weekKey(mondayOf(today())), weekKey(mondayOf(state.day)), weekKey(state.week)]);
    if (state.tab === 'Stats') PROGRESS.forEach(k => keys.add(k)); else PROGRESS.forEach(k => { if (data[k]) data[k].at = 0; });
    const rest = await Promise.allSettled([...keys].map(k => get(k).then(render)));
    const bad = rest.find((x): x is PromiseRejectedResult => x.status === 'rejected');
    if (bad) throw bad.reason;
    state.msg = null;
  } catch (e) { fail(e); }
  busy = false; state.busy = false;
  if (mcp) loadGame();
}

// The game, after the day has drawn. A long history is counted a few weeks a
// call, so it asks again until Garmlink says it has caught up. A failure leaves
// the last level shown and never takes the day's screen with it.
let counting = false;
async function loadGame() {
  if (counting) return;
  counting = true; state.counting = true; state.gameError = null;
  const caughtUp = () => { const g = val('game'); return !!g && g.caught_up; };
  const good = caughtUp() ? data.game : null;
  try {
    for (let i = 0; i < 12; i++) {
      if (data.game) data.game.at = 0;
      await get('game');
      if (caughtUp()) break;
    }
  } catch (e) {
    // The level waits; the day doesn't. Keep the reason for Stats to show.
    state.gameError = gameReason(asError(e));
  }
  if (good && !caughtUp()) { data.game = good; save('game', good); }
  counting = false; state.counting = false;
}

export function show(tab: string) {
  state.tab = (['Now', 'Week', 'Stats'] as const).find(t => t === tab) || 'Now';
  save('tab', state.tab);
  if (state.tab === 'Stats') want(PROGRESS.filter(k => !fresh(k)));
  window.scrollTo(0, 0);
}
// Start a tab's reads before it is shown: a swipe draws the next tab while the finger is still moving.
export function prefetch(tab: string) { if (tab === 'Stats') want(PROGRESS.filter(k => !fresh(k))); }
export function openDay(date: string) { state.day = date; state.picked = true; want([weekKey(mondayOf(date))]); }
export function openWeek(monday: string) { state.week = monday; want([weekKey(monday)]); }
export const updatedAt = () => data.today && data.today.at || data.plan && data.plan.at;
export const getPlan = () => plan;

export interface Detail { prose: string; steps: Step[]; mobility: MobilityRow[] }

// What to do in a session: rows of name, amount and note where the plan writes
// them that way ("Lat pulldown \u2014 2 x 8\u201312, heavy"), plain lines otherwise.
export function details(planned: string, date: string): Detail[] {
  const p = plan!, wk = p.rows.length ? currentBlockWeek(p.rows, p.headers, day(date)) : null;
  return libraryDetails(p.tokens, planned).map(entry => {
    const list = scopedList(entry.list, wk);
    return {
      prose: plainText(entry.prose).trim(),
      steps: (list ? list.items : []).map(i => {
        // Only this week's line is left, so it needn't say which week it is.
        const text = plainText(i.tokens).trim().replace(/^Weeks?\s+[\d\u2013\u2014-]+\s*[,:]\s*/i, ''), m = text.match(/^(.+?)\s+\u2014\s+(.+)$/);
        if (!m) return { name: cap(text) };
        const [amount, ...note] = m[2].split(/,\s*/);
        return { name: m[1], amount: amount.replace(/(\d) x (\d)/g, '$1 \u00d7 $2'), note: note.join(', ') };
      }),
      mobility: matchMobility(p.mobility, entry.title, entry.listText)
    };
  });
}

/* ---- Kept across a republish ---- */

// claude.ai reloads an open page when a new version is published; claude.hot
// carries this across it. Only resting steps travel: a sheet caught mid-read or
// mid-write comes back at the step before, or closed, and nothing resumes a
// write. A write whose answer the reload cut off may or may not have saved, so
// its sheet closes with a note that says so.
interface Kept {
  tab: Tab; day: string; week: string; picked?: boolean;
  change: Change | null; checkin: CheckinForm | null; ease: Ease | null; analysis: Analysis | null; note: SavedNote | null;
}

const UNSURE = (what: string): SavedNote => ({ title: 'No clear answer from Garmlink.', lines: [what] });
const UNSAVED: Record<'change' | 'checkin' | 'ease', SavedNote> = {
  change: UNSURE('The page reloaded while saving, so the change may or may not have been saved. Check both days here and on Garmin before trying again.'),
  checkin: UNSURE('The page reloaded while saving, so the check-in may or may not be saved. Look for it here before logging it again.'),
  ease: UNSURE('The page reloaded while saving, so the easier run may or may not be on your watch. Check today here and on Garmin before trying again.')
};

function plainState(): Kept {
  const s = $state.snapshot(state), c = s.change, k = s.checkin, e = s.ease, a = s.analysis;
  return {
    tab: s.tab, day: s.day, week: s.week, picked: s.picked, note: s.note,
    // A read in flight goes back to the choice it started from.
    change: c && (c.step === 'ask' || c.step === 'review' ? c : c.step === 'reading' ? { ...c, step: 'ask' } : { ...c, step: 'writing' }),
    checkin: k && (k.step === 'ask' ? k : { ...k, step: 'writing' }),
    ease: e && (e.step === 'review' || e.step === 'writing' ? e : null),
    analysis: a && a.step === 'shown' ? a : null
  };
}

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
function restore(k: Partial<Kept>) {
  if (!k || typeof k !== 'object') return;
  if (k.tab === 'Now' || k.tab === 'Week' || k.tab === 'Stats') state.tab = k.tab;
  if (isDate(k.day)) state.day = k.day;
  if (isDate(k.week)) state.week = k.week;
  if (k.picked) state.picked = true;
  if (k.note) state.note = k.note;
  // Never resume a write: one caught in flight closes its sheet with a note.
  const unsent = (name: 'change' | 'checkin' | 'ease', step: string) => { if (step !== 'writing') return false; state.note = UNSAVED[name]; return true; };
  if (k.change && !unsent('change', k.change.step)) state.change = { ...k.change, step: k.change.step === 'review' && k.change.view ? 'review' : 'ask' };
  if (k.checkin && !unsent('checkin', k.checkin.step)) state.checkin = { ...k.checkin, step: 'ask' };
  if (k.ease && !unsent('ease', k.ease.step) && k.ease.view) state.ease = { ...k.ease, step: 'review' };
  if (k.analysis && k.analysis.step === 'shown' && k.analysis.result) state.analysis = k.analysis;
}

let seen = today();
export function boot() {
  const hot = window.claude?.hot as ClaudeHot<Kept> | undefined;
  hot?.snapshot(plainState);
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
}

function start(back: Partial<Kept>) {
  try { restore(back); } catch (e) { /* a version that kept something else: start fresh */ }
  (Object.keys(CALLS) as ReadKey[]).forEach(k => { const v = read<Entry>(k); if (v && v.value) data[k] = v; });
  const kept = read<Entry & { key: string }>('week'); if (kept && kept.key && kept.value) data[kept.key] = { value: kept.value, at: kept.at };
  try { emit(); } catch (e) { Object.keys(data).forEach(k => delete data[k]); plan = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    // Left open overnight: move to the new day.
    if (seen !== today()) { if (state.day === seen) state.day = today(); if (state.week === mondayOf(seen)) state.week = mondayOf(today()); seen = today(); load(); }
    else if (Date.now() - last > FRESH) load();
  });
  load();
}

export { loadGame, refresh, tool, explain, emit, asError, LOST, NOT_SENT, state, val, week, weekKey, failed, PROGRESS, today, add, day, mondayOf, gap, fmt, short, mi, cap, sessionsOn, plannedText, plannedMiles, runs, isoMonday, withoutSnapshot, canMove, startChange, setChange, preview, apply, load, primaryFamily };
