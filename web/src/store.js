// All of the page's data and every call to Garmlink. No markup in here: the
// components read `state` and the helpers, and redraw when `emit` runs.
import { tokenize, plainText, tableHeaders } from '../plan-lib/markdown.js';
import {
  findTable, datedRows, isRaceRow, currentBlockWeek, primaryFamily, familyOf,
  matchMobility, mobilityRows, libraryDetails, datedSession, scopedList, tableRows
} from '../plan-lib/plan.js';

const SERVER = 'Garmlink';
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s, n) => { const d = day(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const mondayOf = s => add(s, -((day(s).getDay() + 6) % 7));
const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const today = () => iso(new Date());
const fmt = (s, o) => day(s).toLocaleDateString('en-US', o);
const short = s => fmt(s, { month: 'short', day: 'numeric' });
const mi = n => Math.round(n * 10) / 10;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/* ---- Data: live answers, with the last good ones kept on this device ---- */

const KEY = 'training.';
const read = k => { try { return JSON.parse(localStorage.getItem(KEY + k)); } catch (e) { return null; } };
const save = (k, v) => { try { v ? localStorage.setItem(KEY + k, JSON.stringify(v)) : localStorage.removeItem(KEY + k); } catch (e) { /* private mode */ } };

const CALLS = {
  plan: () => ['get_training_plan', {}],
  today: () => ['get_today', { date_str: today() }],
  volume: () => ['get_session_counts', { days: 90 }],
  fitness: () => ['get_progression_check', {}],
  sleep: () => ['get_recovery_trend', { days: 14 }],
  game: () => ['get_game', {}]
};
const PROGRESS = ['volume', 'fitness', 'sleep'];
const weekKey = monday => 'week:' + monday;
const callFor = k => k.startsWith('week:') ? ['get_plan_vs_actual', { days: 7, end_date: add(k.slice(5), 6) }] : CALLS[k]();
const data = {}, pending = {}, failed = {};
const val = k => data[k] && data[k].value;
const week = monday => val(weekKey(monday));

/* ---- What the plan says about a date ---- */

let plan = null;
function readPlan() {
  const p = val('plan');
  if (plan && plan.from === p) return;
  const parts = p.parts.map(x => ({ label: cap(x.path.split('/').pop().replace(/\.md$/, '')), tokens: tokenize(x.markdown) }));
  const tokens = parts.flatMap(x => x.tokens), table = findTable(tokens, ['week', 'date', 'distance']);
  const headers = table ? tableHeaders(table) : [], rows = table ? datedRows(table) : [];
  const weeks = rows.map(r => ({ row: r, date: iso(r.date), monday: mondayOf(iso(r.date)), miles: parseFloat(r.cells[headers.indexOf('week total')]), long: parseFloat(r.cells[headers.indexOf('distance')]) }));
  const race = weeks.find(w => isRaceRow(w.row, headers));
  plan = { from: p, parts, tokens, headers, rows, weeks, race, mobility: mobilityRows(tokens) };
  const at = tokens.indexOf(findTable(tokens, ['day', 'session']));
  plan.template = at > -1 ? tokens[at] : null;
  for (let i = at; i >= 0; i--) if (tokens[i].type === 'heading') {
    const m = plainText(tokens[i].tokens).match(/\(from (.+?)\)/i);
    // The template's first day, read the way the app reads every other date.
    if (m && weeks.length) plan.start = [0, -1, 1].map(n => iso(new Date(m[1] + ' ' + (day(weeks[0].date).getFullYear() + n)))).find(s => Math.abs(gap(s, weeks[0].date)) < 60);
    break;
  }
}

function plannedText(date) {
  const dated = datedSession(plan.tokens, day(date));
  if (dated) return dated.session;
  if (!plan.template || (plan.start && date < plan.start)) return '';
  const h = tableHeaders(plan.template), name = fmt(date, { weekday: 'long' });
  const row = tableRows(plan.template).find(r => r.cells[h.indexOf('day')] === name);
  return row ? row.cells[h.indexOf('session')] : '';
}

// Sessions on a date: Garmlink's answer when it has arrived, the plan until then.
function sessionsOn(date) {
  const w = week(mondayOf(date));
  if (w) return { list: w.sessions.filter(s => s.date === date), extra: w.unplanned.filter(a => a.date === date), blank: (w.days_without_a_plan || []).includes(date) };
  const text = date < today() ? '' : plannedText(date);
  return { list: text.split('→').map(s => s.trim()).filter(familyOf).map(planned => ({ date, planned, status: 'to do' })), extra: [], blank: false };
}


const runs = w => [...w.sessions.map(s => s.actual), ...w.unplanned].filter(a => a && a.sport === 'running' && a.distance_mi);

function plannedMiles(monday, w) {
  const row = plan.weeks.find(x => x.monday === monday);
  if (row && row.miles) return row.miles;
  // Before Garmlink has answered for a week, read the distances in the dated rows.
  const list = (w ? w.sessions : monday < mondayOf(today()) ? [] : [0, 1, 2, 3, 4, 5, 6].map(i => {
    const planned = plannedText(add(monday, i)), m = planned.match(/([\d.]+)\s*mi\b/);
    return { planned, planned_mi: m ? parseFloat(m[1]) : 0 };
  })).filter(s => primaryFamily(s.planned) === 'run');
  return list.length && list.every(s => s.planned_mi) ? mi(list.reduce((n, s) => n + s.planned_mi, 0)) : 0;
}

// "2026-W51" to the Monday that starts it.
function isoMonday(key) {
  const [y, w] = key.split('-W').map(Number);
  return add(mondayOf(y + '-01-04'), (w - 1) * 7);
}

// The snapshot is typed by hand and goes stale; Progress shows the live values.
function withoutSnapshot(tokens) {
  const at = tokens.findIndex(t => t.type === 'heading' && t.depth === 2 && /snapshot/i.test(plainText(t.tokens)));
  if (at < 0) return tokens;
  let end = at + 1;
  while (end < tokens.length && !(tokens[end].type === 'heading' && tokens[end].depth <= 2)) end++;
  return tokens.filter((t, i) => i < at || i >= end);
}


const OLD_TABS = { Today: 'Now', Progress: 'Stats', Plan: 'Now' };
const state = { tab: OLD_TABS[read('tab')] || read('tab') || 'Now', day: today(), week: mondayOf(today()), bar: null, doc: 'Plan', change: null, note: null, msg: null, busy: false };
const listeners = new Set();
let version = 0;
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const snapshot = () => version;
function emit() { if (val('plan')) readPlan(); version++; listeners.forEach(f => f()); }
const render = emit;
export const set = patch => { Object.assign(state, patch); emit(); };

const setChange = patch => { state.change = patch && { ...state.change, ...patch }; emit(); };
const argsOf = c => ({ action: c.action, date_str: c.date, session: c.session, reason: c.reason, ...(c.to ? { to_date: c.to } : {}) });

const canMove = date => !plan.race || date !== plan.race.date;
function startChange(session, date) {
  state.note = null; state.change = null;
  setChange({ session, date, action: canMove(date) ? 'move' : 'skip', reason: '', step: 'ask' });
}

// Codes that mean the call never reached Garmlink. Any other failed write may
// still have gone through.
const NOT_SENT = ['approval_required', 'consent_required', 'not_granted', 'not_in_manifest', 'blocked_by_policy', 'needs_reauth', 'server_not_connected', 'selection_required', 'none', 'bad_request'];
const LOST = ['needs_reauth', 'server_not_connected', 'user_changed'];

async function preview() {
  const c = state.change;
  setChange({ step: 'reading', error: null });
  const still = () => state.change && state.change.session === c.session && state.change.date === c.date && state.change.step === 'reading';
  try {
    mcp = mcp || await claude.use('mcp');
    if (!mcp) throw { code: 'none' };
    const v = (await mcp.callTool(SERVER, 'preview_session_change', argsOf(c), { cache: false })).payload;
    if (!still()) return;
    setChange(v.error ? { step: 'ask', error: v.error } : { step: 'review', view: v });
  } catch (e) {
    if (LOST.includes(e.code)) { state.change = null; fail(e); } else if (still()) setChange({ step: 'ask', error: explain(e) });
  }
}

async function apply() {
  const c = state.change;
  if (!c || c.step !== 'review') return;
  setChange({ step: 'writing', error: null });
  try {
    // Once only: a write is never repeated without a new tap.
    const v = (await mcp.callTool(SERVER, 'apply_session_change', { ...argsOf(c), token: c.view.token }, { cache: false })).payload;
    if (v.error && v.preview) { setChange({ step: 'review', view: v.preview, error: 'The plan or calendar changed since you looked, so nothing was saved. This is the new version.' }); return; }
    if (v.error) { setChange({ step: 'ask', error: [v.error, ...(v.unfinished || [])].join(' ') }); return; }
    state.change = null;
    state.note = { title: v.change + '.', lines: v.unfinished || [] };
  } catch (e) {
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
  emit(); window.scrollTo(0, 0);
  while (busy) await wait(200);
  load();
}

/* ---- Garmlink ---- */

const DENIED = ['needs_reauth', 'server_not_connected', 'blocked_by_policy', 'approval_required', 'not_in_manifest', 'not_granted', 'consent_required', 'selection_required', 'user_changed'];

function explain(e, kept = '') {
  return {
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
  }[e.code] || 'Something went wrong reaching Garmlink (' + (e.code || e) + ').' + kept;
}

// Why the level didn't load. A tool claude.ai hasn't heard of means its copy of
// Garmlink's tool list is older than the server, which a reconnect refreshes.
const MISSING = ['not_in_manifest', 'tool_not_found', 'unknown_tool', 'method_not_found'];
function gameReason(e) {
  if (MISSING.includes(e.code) || /unknown tool|not found|no such tool/i.test(e.message || ''))
    return 'claude.ai doesn\'t know Garmlink offers the game yet. Disconnect and reconnect Garmlink in claude.ai under Settings, Connectors, then reload this page.';
  return explain(e);
}

function tell(e) {
  state.msg = explain(e, val('plan') ? ' Showing the last data this page loaded.' : '');
}

function fail(e) {
  const err = e && e.code ? e : { code: 'upstream_error', message: String(e) };
  if (DENIED.includes(err.code)) {
    Object.keys(data).forEach(k => { delete data[k]; });
    try { Object.keys(localStorage).filter(k => k.startsWith(KEY) && k !== KEY + 'tab').forEach(k => localStorage.removeItem(k)); } catch (x) { /* private mode */ }
    plan = null;
  }
  tell(err);
}

let mcp = null, busy = false, last = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
const FRESH = 6e5;
const fresh = k => data[k] && Date.now() - data[k].at < FRESH;

// One call per key at a time; a repeat shares the one in flight.
const get = k => pending[k] = pending[k] || (async () => {
  const [tool, input] = callFor(k), go = () => mcp.callTool(SERVER, tool, input, { cache: false });
  let r;
  try {
    try { r = await go(); } catch (e) {
      if (!e.retryable) throw e;
      await wait(e.retryAfterMs ?? 1500 + Math.random() * 1500);
      r = await go();
    }
    const v = r.payload;
    if (!v || typeof v !== 'object') throw { code: 'tool_error', message: 'the answer was empty.' };
    if (v.error) throw { code: 'tool_error', message: v.error };
    data[k] = { value: v, at: Date.now() }; delete failed[k];
    // Other weeks are kept only while the page is open.
    if (!k.startsWith('week:')) save(k, data[k]); else if (k === weekKey(mondayOf(today()))) save('week', { key: k, ...data[k] });
  } catch (e) { failed[k] = true; throw e; } finally { delete pending[k]; }
})();

// One call outside the cached views: a read for a sheet, or a write. Writes go
// once; only a read is retried, and only when Garmlink says it may be.
async function tool(name, input, { read = true } = {}) {
  mcp = mcp || await claude.use('mcp');
  if (!mcp) throw { code: 'none' };
  const go = () => mcp.callTool(SERVER, name, input, { cache: false });
  let r;
  try { r = await go(); } catch (e) {
    if (!read || !e.retryable) throw e;
    await wait(e.retryAfterMs ?? 1500 + Math.random() * 1500);
    r = await go();
  }
  const v = r.payload;
  if (v && typeof v === 'object' && !Array.isArray(v) && v.error) throw { code: 'tool_error', message: v.error };
  return v;
}

// Fetch what a view needs, redrawing as each answer lands.
async function want(keys) {
  if (!mcp) return;
  const done = await Promise.allSettled(keys.filter(k => !fresh(k)).map(k => get(k).then(render)));
  const bad = done.find(x => x.status === 'rejected');
  if (bad) { fail(bad.reason); render(); }
}

async function load() {
  if (busy) return;
  busy = true; last = Date.now(); state.busy = true; emit();
  try {
    mcp = mcp || await claude.use('mcp');
    if (!mcp) throw { code: 'none' };
    // The plan first: it draws the page, wakes the server, and answers any
    // permission question once.
    await get('plan'); render();
    const keys = new Set(['today', weekKey(mondayOf(today())), weekKey(mondayOf(state.day)), weekKey(state.week)]);
    if (state.tab === 'Stats') PROGRESS.forEach(k => keys.add(k)); else PROGRESS.forEach(k => { if (data[k]) data[k].at = 0; });
    const rest = await Promise.allSettled([...keys].map(k => get(k).then(render)));
    const bad = rest.find(x => x.status === 'rejected');
    if (bad) throw bad.reason;
    state.msg = null;
  } catch (e) { fail(e); render(); }
  busy = false; state.busy = false; emit();
  if (mcp) loadGame();
}

// The game, after the day has drawn. A long history is counted a few weeks a
// call, so it asks again until Garmlink says it has caught up. A failure leaves
// the last level shown and never takes the day's screen with it.
let counting = false;
async function loadGame() {
  if (counting) return;
  counting = true; state.counting = true; state.gameError = null; emit();
  const good = val('game') && val('game').caught_up ? data.game : null;
  try {
    for (let i = 0; i < 12; i++) {
      if (data.game) data.game.at = 0;
      await get('game');
      if (val('game').caught_up) break;
      emit();
    }
  } catch (e) {
    // The level waits; the day doesn't. Keep the reason for Stats to show.
    state.gameError = gameReason(e && e.code ? e : { code: 'upstream_error', message: String(e) });
  }
  if (good && !(val('game') && val('game').caught_up)) { data.game = good; save('game', good); }
  counting = false; state.counting = false; emit();
}


export function show(tab) {
  state.tab = ['Now', 'Week', 'Stats'].includes(tab) ? tab : 'Now';
  save('tab', state.tab);
  if (state.tab === 'Stats') want(PROGRESS.filter(k => !fresh(k)));
  emit(); window.scrollTo(0, 0);
}
// Start a tab's reads before it is shown: a swipe draws the next tab while the finger is still moving.
export function prefetch(tab) { if (tab === 'Stats') want(PROGRESS.filter(k => !fresh(k))); }
export function openDay(date) { state.day = date; state.picked = true; want([weekKey(mondayOf(date))]); emit(); }
export function openWeek(monday) { state.week = monday; want([weekKey(monday)]); emit(); }
export const updatedAt = () => data.today && data.today.at || data.plan && data.plan.at;
export const getPlan = () => plan;

// What to do in a session: rows of name, amount and note where the plan writes
// them that way ("Lat pulldown \u2014 2 x 8\u201312, heavy"), plain lines otherwise.
export function details(planned, date) {
  const wk = plan.rows.length ? currentBlockWeek(plan.rows, plan.headers, day(date)) : null;
  return libraryDetails(plan.tokens, planned).map(entry => {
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
      mobility: matchMobility(plan.mobility, entry.title, entry.listText)
    };
  });
}

let seen = today();
export function boot() {
  Object.keys(CALLS).forEach(k => { const v = read(k); if (v && v.value) data[k] = v; });
  const kept = read('week'); if (kept && kept.key && kept.value) data[kept.key] = { value: kept.value, at: kept.at };
  try { emit(); } catch (e) { Object.keys(data).forEach(k => delete data[k]); plan = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    // Left open overnight: move to the new day.
    if (seen !== today()) { if (state.day === seen) state.day = today(); if (state.week === mondayOf(seen)) state.week = mondayOf(today()); seen = today(); load(); }
    else if (Date.now() - last > FRESH) load();
  });
  load();
}

export { loadGame, refresh, tool, explain, emit, LOST, NOT_SENT, state, val, week, weekKey, failed, PROGRESS, today, add, day, mondayOf, gap, fmt, short, mi, cap, sessionsOn, plannedText, plannedMiles, runs, isoMonday, withoutSnapshot, canMove, startChange, setChange, preview, apply, load, primaryFamily };
