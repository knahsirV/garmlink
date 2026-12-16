import { Adjust, Card, Stat } from './parts.jsx';
import { PROGRESS, add, failed, fmt, gap, getPlan, isoMonday, mi, mondayOf, plannedMiles, runs, set, short, state, today, val, week } from './store.js';

function Miles({ v }) {
  const plan = getPlan(), here = mondayOf(today()), rv = v.running_volume, done = {};
  Object.entries(rv.by_week).forEach(([k, n]) => { const m = isoMonday(k); if (m === here || !(rv.partial_weeks_not_in_mean || []).includes(k)) done[m] = n; });
  // The same sum as the Week view, so the two never differ by rounding.
  if (week(here)) done[here] = mi(runs(week(here)).reduce((n, a) => n + a.distance_mi, 0));
  const keys = Object.keys(done).concat(plan.weeks.map(w => w.monday), here).sort(), bars = [];
  for (let m = keys[0]; m <= keys[keys.length - 1]; m = add(m, 7)) bars.push({ m, done: done[m] || 0, plan: m >= here ? plannedMiles(m, week(m)) : 0, race: plan.race && plan.race.monday === m });
  const top = Math.max(...bars.map(b => Math.max(b.done, b.plan)), 1), b = bars.find(x => x.m === state.bar) || bars.find(x => x.m === here);
  const say = b => b.m < here ? 'run' : b.m === here ? 'run so far' + (b.plan ? `, ${b.plan} planned` : '') : b.race ? 'planned, race week' : b.plan ? 'planned' : 'planned, off';
  return (
    <Card label="Miles a week" family="run">
      <div className="volume-head"><span className="volume-value">{b.m > here ? b.plan : mi(b.done)} mi</span><span className="volume-context">{say(b)} · week of {short(b.m)}</span></div>
      <div className="miles">
        {bars.map(x => (
          <button key={x.m} type="button" className={'mile' + (x.m === here ? ' is-now' : '')} aria-pressed={x === b} onClick={() => set({ bar: x.m })} onPointerEnter={e => e.pointerType === 'mouse' && set({ bar: x.m })}
            aria-label={`Week of ${short(x.m)}: ${mi(x.m > here ? x.plan : x.done)} miles ${say(x)}`}>
            {x.plan > 0 && <i className="mile-plan" style={{ height: x.plan / top * 100 + '%' }} />}
            {x.done > 0 && <i className="mile-done" style={{ height: x.done / top * 100 + '%' }} />}
          </button>
        ))}
      </div>
      <div className="miles-ends"><span>{short(bars[0].m)}</span><span>{short(bars[bars.length - 1].m)}</span></div>
      <div className="miles-key"><span><i className="mile-done" />Run</span><span><i className="mile-plan" />Planned</span></div>
      <div className="now-source-line">Average {rv.mean_miles_per_week} mi over the last {rv.weeks_counted} full weeks, weeks off included.</div>
    </Card>
  );
}

function Long({ f }) {
  const plan = getPlan(), next = plan.weeks.find(w => w.date >= today() && w !== plan.race), top = f.next_session_ceiling_mi;
  return (
    <Card label="Long run" family="run">
      <div className="stats live-stats two">
        <Stat label="Longest lately" value={f.longest_mi ? f.longest_mi + ' mi' : '–'} context={`last ${f.days} days`} />
        <Stat label="Next can be up to" value={top ? mi(top) + ' mi' : '–'} context="a safe step from that" />
      </div>
      {next && top && <div className="now-note">The plan's next long run is {next.long} mi on {short(next.date)}{next.long > top ? ', which is more than that.' : ', which is inside that.'}</div>}
    </Card>
  );
}

function Sleep({ s }) {
  const nights = s.sleep.recent || [], days = [6, 5, 4, 3, 2, 1, 0].map(i => { const date = add(today(), -i); return { date, n: nights.find(x => x.date === date) }; });
  const seen = days.filter(d => d.n), under = seen.filter(d => d.n.hours < 7).length;
  return (
    <Card label="Sleep" source="last 7 nights" family="swim">
      <div className="now-line"><span className="now-strong">{!seen.length ? 'No nights recorded' : under ? `${under} of ${seen.length} recorded nights under 7 hours` : 'Every recorded night reached 7 hours'}</span></div>
      <div className="nights-row">
        {days.map(({ date, n }) => (
          <div key={date} className="night" role="img" aria-label={fmt(date, { weekday: 'long' }) + ': ' + (n ? n.hours + ' hours' : 'not recorded')}>
            <span className="night-value">{n ? n.hours.toFixed(1) : '–'}</span>
            <div className="night-box">{n && <i className={n.hours < 7 ? 'is-under' : undefined} style={{ height: Math.min(100, n.hours / 9 * 100) + '%' }} />}<i className="nights-line" style={{ bottom: 7 / 9 * 100 + '%' }} /></div>
            <span className="day-letter">{fmt(date, { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
      {s.progression_gate === 'HOLD' && <Adjust tag="Don't add distance">Repeat last week's long run until sleep recovers.</Adjust>}
      <div className="now-source-line">The line is 7 hours. A dash is a night the watch didn't record.</div>
    </Card>
  );
}

const time = s => s ? s.replace(/^0:/, '') : '–';

function Fitness({ c }) {
  const race = getPlan().race;
  return (
    <Card label="Race times Garmin predicts" family="run">
      <div className="stats live-stats two">
        <Stat label="5K" value={time(c.predicted_5k)} context={race && gap(today(), race.date) >= 0 && 'race on ' + short(race.date)} />
        <Stat label="10K" value={time(c.predicted_10k)} />
        <Stat label="Half" value={time(c.predicted_half_marathon)} />
        <Stat label="VO2max" value={c.vo2max || '–'} context="running" />
      </div>
      <div className="now-source-line">These describe your fitness, not whether your legs are ready for the distance.</div>
    </Card>
  );
}

export default function Progress() {
  const v = val('volume'), f = val('fitness'), s = val('sleep'), missing = PROGRESS.filter(k => !val(k));
  return (
    <>
      <h2 className="panel-title">Progress</h2>
      {v && <Miles v={v} />}
      <div className="cols">
        <div>{f && <Long f={f} />}{s && <Sleep s={s} />}</div>
        <div>{f && f.capability && <Fitness c={f.capability} />}</div>
      </div>
      {missing.length > 0 && <p className="now-footnote">{missing.some(k => failed[k]) ? "Some of this didn't load. Use Refresh to try again." : 'Loading from Garmin…'}</p>}
    </>
  );
}
