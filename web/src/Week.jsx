import { Card, Item, Result, Ring, facts } from './parts.jsx';
import { add, failed, fmt, gap, getPlan, mi, mondayOf, openDay, openWeek, plannedMiles, plannedText, runs, sessionsOn, short, state, today, week, weekKey } from './store.js';

export default function Week() {
  const monday = state.week, now = today(), here = mondayOf(now), w = week(monday), off = gap(here, monday) / 7, race = getPlan().race;
  const name = off === 0 ? 'This week' : off === -1 ? 'Last week' : off === 1 ? 'Next week' : short(monday);
  const core = w && w.sessions.filter(s => !/\(optional\)/i.test(s.planned)).length;
  const ran = w && mi(runs(w).reduce((n, a) => n + a.distance_mi, 0)), goal = w && plannedMiles(monday, w);
  return (
    <>
      <div className="week-nav">
        <button type="button" className="step" aria-label="Previous week" onClick={() => openWeek(add(monday, -7))}>‹</button>
        <div className="week-name"><h2 className="panel-title">{name}</h2><span className="now-dim">{short(monday)} – {short(add(monday, 6))}</span></div>
        <button type="button" className="step" aria-label="Next week" disabled={!!race && monday >= race.monday} onClick={() => openWeek(add(monday, 7))}>›</button>
      </div>
      {off !== 0 && <button type="button" className="back" onClick={() => openWeek(here)}>Back to this week</button>}
      {!w && monday < here ? <p className="now-footnote">{failed[weekKey(monday)] ? "This week didn't load." : 'Loading the week…'}</p> : (
        <div className="cols is-week">
          <div>
            {w && <div className="ring-grid">
              <Ring value={w.core_done} total={core} label="Core sessions" family="strength" sub={off === 0 && `${w.core_done} of ${w.core_due} due so far`} />
              <Ring value={ran} total={goal} label="Miles run" family="run" sub={goal && ran > goal ? `${mi(ran - goal)} over the plan` : off === 0 && goal ? `${mi(goal - ran)} left at most` : !goal && ran ? 'no total planned' : null} />
            </div>}
            {w && w.warning && <div className="callout">{w.warning}</div>}
          </div>
          <div>
            <Card label="Planned against done">
              {[0, 1, 2, 3, 4, 5, 6].map(i => {
                const date = add(monday, i), { list, extra, blank } = sessionsOn(date);
                return (
                  <button key={date} type="button" className={'wk-day' + (date === now ? ' is-today' : '')} onClick={() => openDay(date)}>
                    <div className="wk-date"><span>{date === now ? 'Today' : fmt(date, { weekday: 'short' })}</span><small>{short(date)}</small></div>
                    <div className="wk-body">
                      {list.map((s, j) => <Item key={j} name={s.planned} s={s}><Result s={s} /></Item>)}
                      {extra.map((a, j) => <Item key={'x' + j} name={a.name}><div className="now-dim">{facts(a)}</div></Item>)}
                      {!list.length && !extra.length && <div className="now-dim">{blank ? 'Nothing written in the plan' : (date >= now && plannedText(date)) || 'Rest'}</div>}
                    </div>
                  </button>
                );
              })}
            </Card>
            <p className="now-footnote">Tap a day to open it. Past days are judged by the plan as it stood then.</p>
          </div>
        </div>
      )}
    </>
  );
}
