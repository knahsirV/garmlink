import { Fragment } from 'react';
// Stats: the athlete's numbers as tiles, and the road to the Ironman.
// The level and XP join this screen with the game layer.
import { findTable, tableRows } from '../plan-lib/plan.js';
import { tableHeaders } from '../plan-lib/markdown.js';
import { Dot } from './ui.jsx';
import { Header } from './Header.jsx';
import { Dropped, LevelRing, Milestones, game } from './Game.jsx';
import { PROGRESS, failed, fmt, getPlan, mi, val } from './store.js';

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
        {/* Garmin's race predictions, modelled from VO2max: never a time that was run. */}
        {c && <Tile label="5K · estimate" value={time(c.predicted_5k)} change={c.predicted_10k ? `10K est. ${time(c.predicted_10k)}` : "Garmin's prediction"} />}
      </div>
      {missing.length > 0 && <p className="foot" role="status">{missing.some(k => failed[k]) ? "Some stats didn't load. Tap the date at the top to try again." : 'Loading stats from Garmin…'}</p>}
      <Road />
      <Dropped />
    </div>
  );
}
