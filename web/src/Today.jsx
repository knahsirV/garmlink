import Change from './Change.jsx';
import { Adjust, Card, Item, Result, STATUS, Stat, facts, finished } from './parts.jsx';
import { add, day, details, fmt, mondayOf, openDay, plannedText, primaryFamily, sessionsOn, set, setChange, short, startChange, state, today, val } from './store.js';

function Strip() {
  const monday = mondayOf(state.day), now = today();
  return (
    <div className="day-strip" role="group" aria-label="Pick a day">
      {[0, 1, 2, 3, 4, 5, 6].map(i => {
        const date = add(monday, i), { list } = sessionsOn(date);
        const kind = list.some(s => s.status === 'missed') ? ' is-missed' : list.length && list.every(finished) ? ' is-done' : '';
        return (
          <button key={date} type="button" className={'day' + kind + (date === now ? ' is-today' : '')} data-family={(list.length && primaryFamily(list[0].planned)) || undefined}
            aria-pressed={date === state.day} onClick={() => openDay(date)}
            aria-label={fmt(date, { weekday: 'long', month: 'long', day: 'numeric' }) + ': ' + (list.map(s => s.planned + ', ' + (STATUS[s.status] || s.status)).join('; ') || 'nothing planned')}>
            <span className="day-letter">{fmt(date, { weekday: 'narrow' })}</span><span className="day-num">{day(date).getDate()}</span><span className="day-dot" />
          </button>
        );
      })}
    </div>
  );
}

const Steps = ({ planned, date }) => details(planned, date).map((d, i) => (
  <div key={i}>
    {d.prose && <p className="now-dim" style={{ margin: '8px 0 0' }}>{d.prose}</p>}
    <ul className="sets">{d.steps.map((s, j) => <li key={j}><span>{s.name}</span>{s.amount && <b>{s.amount}{s.note && <small>{s.note}</small>}</b>}</li>)}</ul>
    {d.mobility.map(m => <div key={m.session} className="mobility"><div className="wk-head"><span className="mobility-title">Mobility after</span><span className="wk-status">{m.duration}</span></div><p>{m.focus}</p></div>)}
  </div>
));

function Session({ s, date }) {
  const open = s.status === 'to do' && date >= today(), c = state.change;
  const changing = open && c && c.date === date && c.session === s.planned ? c : null;
  const side = open && <button type="button" className="quiet" onClick={() => changing ? setChange(null) : startChange(s.planned, date)}>{changing ? 'Cancel' : 'Change'}</button>;
  return (
    <Item name={s.planned} s={s} side={side} open={open}>
      {changing ? <Change c={changing} /> : <><Result s={s} />{(open || s.status === 'missed') && <Steps planned={s.planned} date={date} />}</>}
    </Item>
  );
}

function Day() {
  const date = state.day, now = today(), { list, extra, blank } = sessionsOn(date);
  return (
    <Card label={date === now ? 'Today' : fmt(date, { weekday: 'long' })} source={short(date)} family={list.length && primaryFamily(list[0].planned)}>
      {list.map((s, i) => <Session key={s.planned + i} s={s} date={date} />)}
      {extra.map((a, i) => <Item key={'x' + i} name={a.name}><div className="now-dim">{facts(a)}</div></Item>)}
      {!list.length && !extra.length && <div className="now-line"><span className="now-strong">{(date >= now && plannedText(date)) || (blank ? 'Nothing written in the plan' : 'Rest')}</span></div>}
    </Card>
  );
}

const CALL = { normal: 'Train as planned', easy: 'Keep it easy', rest: 'Take a rest day', unknown: 'Not enough data' };

function Recovery({ r }) {
  const s = r.sleep, h = r.hrv, m = r.readiness_this_morning, n = s && s.last_night;
  return (
    <Card label="Recovery" source="this morning">
      <div className="now-line"><span className="now-strong">{CALL[r.recommendation] || r.recommendation}</span></div>
      {r.reasons && <div className="now-note">{r.reasons.join(' ')}</div>}
      {r.progression === 'HOLD' && <Adjust tag="Don't add distance">{s.nights_under_7h_last_7} of {s.nights_recorded_last_7} recorded nights this week were under 7 hours.</Adjust>}
      <div className="stats live-stats">
        <Stat label="Sleep" value={n ? n.hours + 'h' : '–'} context={n ? (n.score ? 'score ' + n.score : 'last night') : 'not recorded'} />
        <Stat label="HRV" value={h && h.last_night_avg != null ? h.last_night_avg : '–'} context={h && h.balanced_range ? 'range ' + h.balanced_range.join('–') : 'not recorded'} />
        <Stat label="Readiness" value={m ? m.score : '–'} context={m ? (m.level || '').toLowerCase() : 'not recorded'} />
      </div>
      <div className="now-source-line">Pain isn't in this data. If something hurts, that comes first.</div>
    </Card>
  );
}

function Note() {
  const n = state.note;
  return (
    <Card label={n.lines.length ? 'Needs a look' : 'Saved'} role="status">
      <div className="now-line"><span className="now-strong">{n.title}</span></div>
      {n.lines.length ? n.lines.map(x => <Adjust key={x}>{x}</Adjust>) : <div className="now-note">The plan and its log are updated, and Garmin with them if the workout was there.</div>}
      <button type="button" className="back" onClick={() => set({ note: null })}>Dismiss</button>
    </Card>
  );
}

export default function Today() {
  const t = val('today'), live = t && t.date === today() && state.day === today();
  const last = live && t.last_3_days && t.last_3_days.sessions.filter(s => s.actual && s.actual.sport === 'running').pop();
  return (
    <>
      <Strip />
      {state.day !== today() && <button type="button" className="back" onClick={() => openDay(today())}>Back to today</button>}
      {live && t.conflicts.length > 0 && <Card label="Check first" family="run">{t.conflicts.map(c => <Adjust key={c}>{c}</Adjust>)}</Card>}
      {state.note && <Note />}
      <div className="cols">
        <Day />
        {live && <div>
          {last && last.flags && <Card label="Last run" source={fmt(last.date, { weekday: 'long' })} family="run"><Result s={last} /></Card>}
          <Recovery r={t.recovery} />
        </div>}
      </div>
    </>
  );
}
