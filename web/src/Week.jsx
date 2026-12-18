// Week: what is still planned, the seven days, and the chosen day.
import { Icon } from './icons.jsx';
import { DotBar, Dot, Pill, SPORT_ICON } from './ui.jsx';
import { Header } from './Header.jsx';
import { AnalyzeLink } from './Analysis.jsx';
import { Fragment } from 'react';
import { SavedNote } from './Change.jsx';
import { useDesk } from './desk.js';
import { add, day, failed, fmt, gap, getPlan, mi, mondayOf, openDay, openWeek, plannedMiles, plannedText, primaryFamily, runs, sessionsOn, short, startChange, state, today, week, weekKey } from './store.js';

const FAMILY_ICON = { run: 'run', strength: 'lift', swim: 'swim', bike: 'bike', mobility: 'mobility' };
const SHORT = { run: 'RUN', strength: 'STR', swim: 'SWIM', bike: 'BIKE', mobility: 'MOB' };
const NOUN = { run: ['run', 'runs'], strength: ['strength session', 'strength sessions'], swim: ['swim', 'swims'], bike: ['ride', 'rides'], mobility: ['mobility session', 'mobility sessions'] };
// "2 runs and Strength: Posterior Chain"; past one of a kind, a count.
function said(list) {
  const by = {};
  list.forEach(s => { const f = primaryFamily(s.planned) || 'other'; (by[f] = by[f] || []).push(s.planned); });
  const bits = Object.entries(by).map(([f, l]) => f === 'run' || l.length > 1 ? `${l.length} ${(NOUN[f] || ['session', 'sessions'])[l.length > 1 ? 1 : 0]}` : l[0]);
  return bits.join(', ').replace(/, ([^,]*)$/, ' and $1');
}
const finished = s => s.status === 'done' || s.status === 'moved';

function tag(list, date, now, desk) {
  if (!list.length) return desk ? (date >= now && plannedText(date)) || 'Rest' : (date >= now && plannedText(date)) ? '' : 'REST';
  const s = list[0], fam = primaryFamily(s.planned);
  // The laptop has room to name the session: "Easy 3mi", "Posterior Chain".
  if (desk) return s.planned.replace(/^[^:—–]+[:—–]\s*/, '').replace(/\s*\(optional\)/i, '');
  return fam === 'run' && s.planned_mi ? s.planned_mi + ' MI' : SHORT[fam] || '';
}

function status(list, extra, date, now) {
  if (list.some(s => s.status === 'missed')) return 'miss';
  if ((list.length && list.every(finished)) || (!list.length && extra.length)) return 'done';
  if (date === now) return 'today';
  return list.length ? 'plan' : '';
}

function Day({ date }) {
  const now = today(), { list, extra } = sessionsOn(date), desk = useDesk();
  const open = list.filter(s => s.status === 'to do' && date >= now);
  const move = open.length > 0 && <Pill icon="move" ghost={desk} onClick={() => startChange(open[0].planned, date)}>Move or skip {fmt(date, { weekday: 'long' })}</Pill>;
  const cards = (
    <>
      {list.map((s, i) => {
        const fam = primaryFamily(s.planned), a = s.actual;
        return (
          <Fragment key={i}>
          <div className="card">
            <div className="label"><Icon name={FAMILY_ICON[fam] || 'steps'} size={16} />{fmt(date, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')} · {s.status === 'to do' ? 'planned' : s.status}</div>
            <div className="big">{s.planned}</div>
            {a && <div className="meta">{[a.distance_mi && a.distance_mi + ' mi', a.avg_pace_per_mile && a.avg_pace_per_mile + '/mi', a.avg_hr && a.avg_hr + ' bpm', a.duration_min && Math.round(a.duration_min) + ' min'].filter(Boolean).join(' · ')}</div>}
            {(s.flags || []).map(f => <div key={f} className="meta" style={{ color: 'var(--ink2)', marginTop: 6 }}>{f.charAt(0).toUpperCase() + f.slice(1)}</div>)}
          </div>
          <AnalyzeLink run={a} planned={s.planned} planned_mi={s.planned_mi} date={date} />
          </Fragment>
        );
      })}
      {extra.map((a, i) => <Fragment key={'x' + i}><div className="card"><div className="label"><Icon name={SPORT_ICON[a.sport] || 'check'} size={16} />Not in the plan</div><div className="big">{a.name}</div></div><AnalyzeLink run={a} date={date} /></Fragment>)}
      {!list.length && !extra.length && <div className="card"><div className="label">{fmt(date, { weekday: 'long' })}</div><div className="big">{(date >= now && plannedText(date)) || 'Rest'}</div></div>}
    </>
  );
  // On the laptop the day's card and its one action sit side by side.
  return desk ? <div className="split"><div className="stack">{cards}</div>{move}</div> : <>{cards}{move}</>;
}

export default function Week() {
  const desk = useDesk(), monday = state.week, now = today(), here = mondayOf(now), w = week(monday), off = gap(here, monday) / 7, race = getPlan().race;
  const name = off === 0 ? 'This week' : off === -1 ? 'Last week' : off === 1 ? 'Next week' : 'Week of ' + short(monday);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => add(monday, i));
  // On the laptop Now already shows today, so the week opens on the next planned day.
  const next = desk && !state.picked && state.day === now && days.find(d => d > now && sessionsOn(d).list.length);
  const chosen = next || (days.includes(state.day) ? state.day : days.includes(now) ? now : days[0]);
  const ahead = days.filter(d => d >= now).flatMap(d => sessionsOn(d).list.filter(s => s.status === 'to do'));
  const leftMi = mi(ahead.reduce((n, s) => n + (s.planned_mi || 0), 0));
  const runsLeft = ahead.filter(s => primaryFamily(s.planned) === 'run').length, others = ahead.filter(s => primaryFamily(s.planned) !== 'run');
  const core = w && w.sessions.filter(s => !/\(optional\)/i.test(s.planned)).length;
  const ran = w ? mi(runs(w).reduce((n, a) => n + a.distance_mi, 0)) : 0, goal = w ? plannedMiles(monday, w) : 0;
  const loading = !w && monday < here;

  return (
    <div className="scroll">
      <Header />
      {!desk && <SavedNote />}
      <div className="weekhdr">
        <button type="button" className="chev" aria-label="Previous week" onClick={() => openWeek(add(monday, -7))}><Icon name="back" size={16} /></button>
        <div style={{ textAlign: 'center' }}><div style={{ fontWeight: 600 }}>{name}</div><div className="label">{short(monday)} – {fmt(add(monday, 6), { day: 'numeric' })}</div></div>
        <button type="button" className="chev" aria-label="Next week" disabled={!!race && monday >= race.monday} onClick={() => openWeek(add(monday, 7))}><Icon name="next" size={16} /></button>
      </div>
      {loading ? <p className="foot" role="status">{failed[weekKey(monday)] ? "This week didn't load. Tap the date at the top to try again." : 'Loading the week…'}</p> : (
        <>
          {add(monday, 6) >= now && ahead.length > 0 ? (
            <div><div className="label">Still planned</div><Dot size={72}>{leftMi ? leftMi + ' mi' : ahead.length + (ahead.length === 1 ? ' session' : ' sessions')}</Dot>
              <div style={{ fontSize: 15, marginTop: 6 }}>{said(ahead)}</div></div>
          ) : (
            <div><div className="label">{monday < here ? 'Ran' : 'Planned'}</div><Dot size={72}>{(monday < here ? ran : goal) + ' mi'}</Dot></div>
          )}
          <div className="cal" role="group" aria-label="Days of the week">
            {days.map(date => {
              const { list, extra } = sessionsOn(date), st = status(list, extra, date, now);
              return (
                <button key={date} type="button" className={'cd' + (date === chosen ? ' sel' : '') + (date === now ? ' today' : '')} aria-pressed={date === chosen} onClick={() => openDay(date)}
                  aria-label={fmt(date, { weekday: 'long', month: 'long', day: 'numeric' }) + ': ' + (list.map(s => s.planned + ', ' + s.status).join('; ') || 'rest')}>
                  <span className="label">{fmt(date, { weekday: 'narrow' })}</span><span className="n">{day(date).getDate()}</span>
                  <span className={'st ' + st} /><span className="a">{tag(list, date, now, desk)}</span>
                </button>
              );
            })}
          </div>
          <Day date={chosen} />
          {w && (
            <div className="bars">
              <div><div className="label" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Miles</span><span>{ran}/{goal || '–'}</span></div><DotBar on={goal ? Math.round(Math.min(1, ran / goal) * 12) : 0} label={`${ran} of ${goal} miles`} /></div>
              <div><div className="label" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Core</span><span>{w.core_done}/{core}</span></div><DotBar on={core ? Math.round(w.core_done / core * 12) : 0} label={`${w.core_done} of ${core} core sessions`} /></div>
            </div>
          )}
          {w && w.warning && <p className="foot">{w.warning}</p>}
        </>
      )}
    </div>
  );
}
