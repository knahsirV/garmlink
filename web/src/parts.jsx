// The app's own pieces: cards, rings, stat tiles and session rows.
import { fmt, primaryFamily } from './store.js';

export const STATUS = { 'to do': 'To do', 'skipped (optional)': 'Skipped', done: 'Done', moved: 'Moved', missed: 'Missed' };
export const finished = s => s.status === 'done' || s.status === 'moved';
const kindOf = s => s.status === 'missed' ? ' is-missed' : finished(s) ? ' is-done' : '';
export const facts = a => [a.distance_mi && a.distance_mi + ' mi', a.avg_pace_per_mile && a.avg_pace_per_mile + '/mi', a.avg_hr && Math.round(a.avg_hr) + ' bpm', Math.round(a.duration_min) + ' min'].filter(Boolean).join(' · ');

export const Card = ({ label, source, family, children, ...rest }) => (
  <div className="now-card" data-family={family || undefined} {...rest}>
    <div className="now-block">
      <div className="now-label">{label}{source && <span className="now-source">{source}</span>}</div>
      {children}
    </div>
  </div>
);

export const Adjust = ({ tag, children }) => (
  <div className="now-adjust">{tag && <span className="now-adjust-tag">{tag}</span>}<span className="now-adjust-text">{children}</span></div>
);

export const Stat = ({ label, value, context }) => (
  <div className="stat"><span className="stat-label">{label}</span><span className="stat-value">{value}</span>{context && <span className="stat-context">{context}</span>}</div>
);

export function Ring({ value, total, label, sub, family }) {
  const c = 2 * Math.PI * 46, part = total ? Math.min(1, value / total) : 0;
  return (
    <div className="ring-card" data-family={family}>
      <div className="ring">
        <svg className="ring-svg" viewBox="0 0 112 112" aria-hidden="true">
          <circle className="ring-track" cx="56" cy="56" r="46" />
          {part > 0 && <circle className="ring-arc" cx="56" cy="56" r="46" strokeDasharray={c} strokeDashoffset={c * (1 - part)} />}
        </svg>
        <div className="ring-center"><span className="ring-value">{value}</span>{total > 0 && <span className="ring-unit">of {total}</span>}</div>
      </div>
      <div className="ring-label">{label}</div>
      {sub && <div className="ring-sub">{sub}</div>}
    </div>
  );
}

// What the watch recorded, against the plan.
export function Result({ s }) {
  const a = s.actual;
  if (!a) return s.planned_mi && s.status === 'to do' ? <div className="now-dim">{s.planned_mi} mi at most</div> : null;
  const top = Math.max(s.planned_mi || 0, a.distance_mi || 0);
  return (
    <div>
      {s.planned_mi && a.distance_mi ? (
        <div className="bar-track wk-bar" role="img" aria-label={`${a.distance_mi} miles run, ${s.planned_mi} planned`}>
          <div className="bar-fill" style={{ width: a.distance_mi / top * 100 + '%' }} />
          {a.distance_mi > s.planned_mi * 1.02 && <i style={{ left: s.planned_mi / top * 100 + '%' }} />}
        </div>
      ) : null}
      <div className="now-dim">{facts(a)}{s.status === 'moved' && ' · on ' + fmt(a.date, { weekday: 'long' })}</div>
      {(s.flags || []).map(f => <div key={f} className="wk-flag">{f.charAt(0).toUpperCase() + f.slice(1)}</div>)}
      {s.flags && a.followed_workout === false && <div className="now-source-line">Started as a plain run, so the watch gave no alerts.</div>}
    </div>
  );
}

export const Item = ({ name, s, side, open, children }) => (
  <div className={'disclosure' + (open ? ' is-open' : '')} data-family={primaryFamily(name) || undefined}>
    <div className="wk-item">
      <div className="wk-head"><span className="disclosure-title">{name}</span>{side || <span className={'wk-status' + (s ? kindOf(s) : '')}>{s ? STATUS[s.status] || s.status : 'Not in plan'}</span>}</div>
    </div>
    {children}
  </div>
);
