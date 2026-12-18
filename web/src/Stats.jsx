import { Fragment } from 'react';
// Stats: the athlete's numbers as tiles, and the road to the Ironman.
// The level and XP join this screen with the game layer.
import { findTable, tableRows } from '../plan-lib/plan.js';
import { tableHeaders } from '../plan-lib/markdown.js';
import { Dot } from './ui.jsx';
import { Header } from './Header.jsx';
import { Dropped, LevelRing, Milestones, game } from './Game.jsx';
import { PROGRESS, failed, fmt, gap, getPlan, mi, today, val } from './store.js';

const time = s => s ? s.replace(/^0:/, '') : '–';

// Up to eight columns of dots, scaled so the tallest is five.
function Hist({ values }) {
  const top = Math.max(...values, 1);
  return (
    <div className="hist" aria-hidden="true">
      {values.map((v, j) => <b key={j} className={j === values.length - 1 ? 'last' : ''}>{Array.from({ length: Math.max(v > 0 ? 1 : 0, Math.round(v / top * 5)) }, (_, k) => <i key={k} />)}</b>)}
    </div>
  );
}

const Tile = ({ label, value, change, history }) => (
  <div className="tile">
    <span className="label">{label}</span>
    <Dot>{value}</Dot>
    {[].concat(change || []).map(c => <span key={c} className="ch">{c}</span>)}
    {history && history.length > 1 && <Hist values={history} />}
  </div>
);

// The longest run of the last 30 days, which sets the next one, and the
// longest since Garmin's data starts, from the game's records.
function LongRun({ f }) {
  const g = game(), best = g && g.records.run_mi;
  const lines = [best && (best.value > (f.longest_mi || 0)
    ? `Best ${mi(best.value)} mi · ${fmt(best.date, { month: 'short', day: 'numeric' })}`
    : 'Your best yet'),
  f.next_session_ceiling_mi ? `next up to ${mi(f.next_session_ceiling_mi)} mi` : null].filter(Boolean);
  return <Tile label={`Long run · ${f.days} days`} value={f.longest_mi ? f.longest_mi : '–'} change={lines} />;
}

/* ---- The next race and Garmin's estimate for it ---- */

const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const RACES = [['5k', 3.107], ['10k', 6.214], ['half_marathon', 13.109], ['marathon', 26.219]];
const secs = t => t ? t.split(':').reduce((n, x) => n * 60 + Number(x), 0) : 0;
const clock = n => { n = Math.round(n); const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), s = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };

// A race's distance in miles, from its name ("NYRR BK 5K", "NYC Half") or the
// distance the plan gives it.
function raceMiles(name, given) {
  const n = name.toLowerCase();
  if (/\bhalf\b/.test(n)) return 13.109;
  if (/\bmarathon\b/.test(n)) return 26.219;
  const k = n.match(/\b(\d+(?:\.\d+)?)\s*k\b/), m = n.match(/\b(\d+(?:\.\d+)?)\s*(?:mi|miler|mile)s?\b/);
  if (k) return parseFloat(k[1]) * 0.621371;
  if (m) return parseFloat(m[1]);
  return given > 0 ? given : null;
}

// The first race on or after today: a race week in the block's progression, or
// a dated row of the event calendar (Event date / Event). Rows without a day,
// such as "March 2027" or "TBD", are skipped.
function nextRace(plan, now) {
  const found = [];
  if (plan.race) found.push({ date: plan.race.date, name: (plan.race.row.cells[plan.headers.indexOf('note')] || plan.race.row.cells[plan.race.row.cells.length - 1] || '').replace(/^race:\s*/i, ''), miles: plan.race.long });
  const t = findTable(plan.tokens, ['event date', 'event']);
  if (t) {
    const h = tableHeaders(t);
    for (const r of tableRows(t)) {
      const when = (r.cells[h.indexOf('event date')] || '').replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '');
      if (!/[A-Za-z]{3,}\.?\s+\d{1,2}\b/.test(when)) continue;
      const d = new Date(/\d{4}/.test(when) ? when : `${when} ${now.slice(0, 4)}`);
      if (!isNaN(d)) found.push({ date: iso(d), name: r.cells[h.indexOf('event')] || '', miles: null });
    }
  }
  return found.filter(r => r.name && r.date >= now).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
}

// Garmin's prediction for the race's distance; for any other distance, scaled
// from the nearest prediction with Riegel's formula (time grows as distance^1.06).
function estimate(c, miles) {
  const known = RACES.filter(([k]) => c['predicted_' + k]);
  if (!known.length || !miles) return null;
  const [k, d] = known.reduce((a, b) => Math.abs(Math.log(b[1] / miles)) < Math.abs(Math.log(a[1] / miles)) ? b : a);
  const exact = Math.abs(d - miles) < 0.15;
  return { time: exact ? time(c['predicted_' + k]) : clock(secs(c['predicted_' + k]) * Math.pow(miles / d, 1.06)), from: exact ? null : k.replace('_', ' ').replace(/^(\d+)k$/, '$1K') };
}

// Garmin's race predictions are modelled from VO2max: never a time that was run.
function RaceTile({ c }) {
  const plan = getPlan(), now = today(), race = plan && nextRace(plan, now), est = race && estimate(c, raceMiles(race.name, race.miles));
  if (!est) return <Tile label="5K · estimate" value={time(c.predicted_5k)} change={c.predicted_10k ? `10K est. ${time(c.predicted_10k)}` : "Garmin's prediction"} />;
  const days = gap(now, race.date), when = fmt(race.date, { month: 'short', day: 'numeric' });
  return <Tile label={race.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()} value={est.time}
    change={[`Estimate · ${when}`, days === 0 ? 'Race day' : days === 1 ? 'Tomorrow' : `In ${days} days`, est.from && `Scaled from your ${est.from}`].filter(Boolean)} />;
}

function Miles({ v }) {
  const rv = v.running_volume, partial = rv.partial_weeks_not_in_mean || [];
  const full = Object.entries(rv.by_week).filter(([k]) => !partial.includes(k)).map(([, n]) => n).slice(-8);
  if (!full.length) return <Tile label="Miles / wk" value="–" change="no full weeks yet" />;
  const last = full[full.length - 1], before = full.length > 4 ? full[full.length - 5] : null, d = before == null ? null : mi(last - before);
  return <Tile label="Miles / wk" value={mi(last)} change={d == null ? `average ${rv.mean_miles_per_week}` : `${d >= 0 ? '+' : ''}${d} on 4 weeks ago`} history={full} />;
}

// The Long-Term Roadmap table, bound by its column names like the plan's other tables.
function Road() {
  const plan = getPlan(), table = plan && findTable(plan.tokens, ['phase', 'target', 'timing']);
  if (!table) return null;
  const h = tableHeaders(table), rows = tableRows(table).map(r => ({ name: r.cells[h.indexOf('phase')], when: r.cells[h.indexOf('target')] + ' ' + r.cells[h.indexOf('timing')] }));
  return (
    <>
      <div className="label">Road to the Ironman</div>
      <ol className="road">
        {rows.map((r, i) => {
          const year = (r.when.match(/\b20\d\d\b/g) || []).pop();
          const cls = ['leg', i === 0 && 'now first', i === rows.length - 1 && 'last'].filter(Boolean).join(' ');
          return <Fragment key={r.name}><li className={cls}><span className="pt" /><span className="nm">{r.name}</span><span className="yr">{i === 0 ? 'NOW' : year || ''}</span></li><Milestones phase={r.name} now={i === 0} /></Fragment>;
        })}
      </ol>
    </>
  );
}

export default function Stats() {
  const v = val('volume'), f = val('fitness'), c = f && f.capability, missing = PROGRESS.filter(k => !val(k));
  return (
    <div className="scroll">
      <Header />
      <LevelRing />
      <div className="tiles">
        {v && <Miles v={v} />}
        {f && <LongRun f={f} />}
        {c && <Tile label="VO2max" value={c.vo2max || '–'} change="running" />}
        {c && <RaceTile c={c} />}
      </div>
      {missing.length > 0 && <p className="foot" role="status">{missing.some(k => failed[k]) ? "Some stats didn't load. Tap the date at the top to try again." : 'Loading stats from Garmin…'}</p>}
      <Road />
      <Dropped />
    </div>
  );
}
