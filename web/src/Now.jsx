import { Fragment } from 'react';
// Now: today's call, the session with its steps, and what to do next.
import { Icon } from './icons.jsx';
import { Bullets, Dot, Link, Note, Pill, SPORT_ICON, Steps } from './ui.jsx';
import { Header } from './Header.jsx';
import { AnalyzeLink } from './Analysis.jsx';
import { EaseButton } from './Ease.jsx';
import { SavedNote } from './Change.jsx';
import { GameUpdate, checkinXp } from './Game.jsx';
import { logged, openCheckin } from './checkin.js';
import { add, fmt, load, startChange, state, today, val } from './store.js';

const CALL = { normal: 'As planned', easy: 'Keep it easy', rest: 'Rest', unknown: 'As planned' };
const strip = s => String(s).replace(/^(strength|run|swim|bike|ride|mobility)\s*[:—-]\s*/i, '');
const facts = a => [a.distance_mi && a.distance_mi + ' mi', a.avg_pace_per_mile && a.avg_pace_per_mile + '/mi', a.avg_hr && Math.round(a.avg_hr) + ' bpm', a.duration_min && Math.round(a.duration_min) + ' min'].filter(Boolean).join(' · ');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayLabel = d => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');
const watchSaid = a => a.feel ? cap(a.feel) + ' feel' + (a.effort_label ? ' · ' + cap(a.effort_label) + ' effort' : '') : null;

// After today's session: log how it felt, or say it is logged. `primary` on Done.
function AfterCheckin({ t, primary }) {
  if (!t.checkins) return null;
  const last = t.done_today[t.done_today.length - 1], a = last && (last.actual || last);
  if (!a) return null;
  if (logged(t, today(), 'after').length) return <Note icon="check">Pain check-in logged</Note>;
  const open = () => openCheckin({ moment: 'after', about: [dayLabel(today()), facts(a) || a.name].filter(Boolean).join(' · '), activity_id: a.activity_id || a.id, watch: watchSaid(a) });
  return primary ? <Pill icon="check" onClick={open}>Log how it felt{checkinXp()}</Pill> : <Link icon="check" onClick={open}>Log how it felt</Link>;
}

// The morning after a session: ask again, once.
function MorningCheckin({ t }) {
  if (!t.checkins || !t.last_3_days || t.done_today.length) return null;
  const y = add(today(), -1);
  const did = [...t.last_3_days.sessions.filter(s => s.date === y && s.status === 'done').map(s => s.planned), ...t.last_3_days.unplanned.filter(u => u.date === y).map(u => u.name)];
  if (!did.length) return null;
  if (logged(t, today(), 'morning').length) return <Note icon="check">Morning check-in logged</Note>;
  return <Link icon="check" onClick={() => openCheckin({ moment: 'morning', about: `This morning · after ${fmt(y, { weekday: 'long' })}'s ${strip(did[0])}` })}>Any pain from {fmt(y, { weekday: 'long' })}?</Link>;
}

// Why the call is what it is: last night's sleep and HRV against the usual.
function Why({ r }) {
  const n = r.sleep && r.sleep.last_night, h = r.hrv, range = h && h.balanced_range;
  if (!n) return (
    <div className="why"><span><Icon name="moon" size={16} />No sleep recorded last night</span>
      <span className="u">{h && h.last_night_avg != null ? 'going on HRV and the last few nights' : 'so this is the plan alone'}</span></div>
  );
  const sleepLow = n.hours < 7, hrvOff = h && h.last_night_avg != null && range && (h.last_night_avg < range[0] || h.last_night_avg > range[1]);
  const said = sleepLow && hrvOff ? 'both under your usual' : sleepLow ? 'sleep under 7 h' : hrvOff ? 'HRV outside your usual' : 'both in your usual';
  return (
    <div className="why">
      <span><Icon name="moon" size={16} />Sleep {n.hours} h</span>
      {h && h.last_night_avg != null && <span><Icon name="heart" size={16} />HRV {h.last_night_avg}</span>}
      <span className="u">{said}</span>
    </div>
  );
}

function Session({ part }) {
  const time = (part.summary || '').match(/^\s*([\d–-]+\s*min)/i);
  return (
    <div className="card">
      <div className="label"><Icon name={SPORT_ICON[part.sport] || 'steps'} size={16} />{[cap(part.sport || 'session'), time && time[1].replace(/(\d)min/, '$1 min')].filter(Boolean).join(' · ')}</div>
      <div className="big">{strip(part.session)}</div>
      <Steps steps={part.steps} />
    </div>
  );
}

function Done({ t }) {
  return (
    <>
      <div className="callwrap"><div className="label">Today</div><Dot className="call" size={56}>Done</Dot></div>
      {t.done_today.map((s, i) => {
        const a = s.actual || s;
        return (
          <Fragment key={i}>
          <div className="card">
            <div className="label"><Icon name={SPORT_ICON[a.sport] || 'check'} size={16} />{s.planned ? strip(s.planned) : a.name}</div>
            <div className="big">{facts(a) || a.name}</div>
            {a.feel && <div className="note" style={{ marginTop: 10 }}><Icon name="watch" size={18} /><span>On your watch: {watchSaid(a)}</span></div>}
            <Bullets items={(s.flags || []).map(cap)} warn />
          </div>
          <AnalyzeLink run={s.actual || s} planned={s.planned} planned_mi={s.planned_mi} date={today()} />
          </Fragment>
        );
      })}
      <AfterCheckin t={t} primary />
    </>
  );
}

function Loading() {
  return (
    <>
      <div className="callwrap"><div className="label">Today's call</div>
        <div className="ld" aria-hidden="true"><i /><i /><i /></div>
        <div className="why"><span className="u" role="status"><Icon name="wait" size={16} />Reading last night's sleep and HRV</span></div>
      </div>
      <div className="card skel" aria-hidden="true">
        <span className="sk" style={{ width: 96, height: 12 }} /><span className="sk" style={{ width: 150, height: 22 }} />
        <span className="sk" style={{ width: '100%', height: 12 }} /><span className="sk" style={{ width: '85%', height: 12 }} /><span className="sk" style={{ width: '70%', height: 12 }} />
      </div>
      <p className="foot">The first load can take up to a minute while Garmlink starts.</p>
    </>
  );
}

function NoData() {
  return (
    <>
      <div className="callwrap"><div className="label">Today's call</div><Dot className="call">No data</Dot>
        <div className="why"><span className="u"><Icon name="unlinked" size={16} />{state.msg}</span></div></div>
      <Bullets items={["Your watch still has today's planned workout: start it there as usual", 'Nothing was changed or sent']} />
      <Pill icon="retry" onClick={load}>Try again</Pill>
    </>
  );
}

export default function Now() {
  const t = val('today'), live = t && t.date === today();
  if (!live) return <div className="scroll"><Header />{state.msg && !state.busy ? <NoData /> : <Loading />}</div>;

  const parts = (t.planned && t.planned.parts) || [], r = t.recovery || {};
  const done = t.done_today && t.done_today.length > 0 && parts.every(p => t.done_today.some(d => d.planned === p.session));
  const resting = !parts.length || parts.every(p => !p.sport || /^rest\b/i.test(p.session));
  const heading = done ? null : resting ? 'Rest' : CALL[r.recommendation] || 'As planned';
  const open = parts.filter(p => !t.done_today.some(d => d.planned === p.session));
  const easing = r.recommendation === 'easy' || r.recommendation === 'rest';

  return (
    <div className="scroll">
      <Header />
      <SavedNote />
      <GameUpdate />
      {state.msg && <Note icon="warn" err>{state.msg}</Note>}
      {done ? <Done t={t} /> : (
        <>
          <div className="callwrap">
            <div className="label">Today's call</div>
            <Dot className="call" size={`min(62px, calc((100vw - 40px) / ${(heading.length * 0.64).toFixed(2)}))`}>{heading}</Dot>
            <Why r={r} />
          </div>
          {easing && !resting && <Bullets items={r.reasons} />}
          {open.map(p => <Session key={p.session} part={p} />)}
          {t.done_today.filter(d => (d.actual || d).sport === 'running').map((d, i) => <AnalyzeLink key={'a' + i} run={d.actual || d} planned={d.planned} planned_mi={d.planned_mi} date={today()} />)}
          {t.done_today.length > 0 && <AfterCheckin t={t} />}
          <MorningCheckin t={t} />
          {t.conflicts.map(c => <Note key={c} icon="warn" err>{c}</Note>)}
          <EaseButton t={t} open={open} />
          {!resting && !t.conflicts.length && t.garmin_calendar && t.garmin_calendar.length > 0 && !(r.recommendation === 'easy' && open.some(p => p.sport === 'running')) && <Note icon="watch">On your watch · sync, then start it there</Note>}
          {!resting && open.length > 0 && <Link icon="move" onClick={() => startChange(open[0].session, today())}>Move or skip</Link>}
        </>
      )}
      {t.tomorrow && <p className="foot">Tomorrow: {t.tomorrow}</p>}
    </div>
  );
}
