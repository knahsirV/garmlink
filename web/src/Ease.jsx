// The watch half of "Keep it easy": a button on Now, and the sheet that checks
// what changes before the easier run goes on the watch.
import { Icon } from './icons.jsx';
import { Bullets, Link, Note, Pill, Sheet, useLinger } from './ui.jsx';
import { closeEase, easedMiles, look, openEase, put } from './ease.js';
import { state } from './store.js';

// Shown when recovery says easy and a run is still to do and not yet eased.
export function EaseButton({ t, open }) {
  const r = t.recovery || {};
  if (r.recommendation !== 'easy') return null;
  const run = open.find(p => p.sport === 'running' && p.distance_mi && p.kind !== 'race' && !/\(eased\)/i.test(p.session));
  if (!run || easedMiles(run.distance_mi) >= run.distance_mi) return null;
  const has = (t.garmin_calendar || [])[0];
  return (
    <>
      {has && <Note icon="watch">Your watch still has {has}</Note>}
      <Pill icon="watch" onClick={() => openEase({ session: run.session, date: t.date, reason: 'Recovery said easy' })}>
        Put {easedMiles(run.distance_mi)} mi easy on my watch
      </Pill>
    </>
  );
}

export function EaseSheet() {
  const [e, open, gone] = useLinger(state.ease);
  if (!e) return null;
  const v = e.view, working = e.step === 'writing';
  return (
    <Sheet label="Ease today's run" open={open} onGone={gone} onClose={closeEase}>
      <div className="label"><Icon name="watch" size={16} />Garmin calendar · today</div>
      {e.step === 'reading' && (
        <div role="status">
          <div className="sh-title">Checking what changes</div>
          <div className="ld" aria-hidden="true" style={{ height: 32 }}><i /><i /><i /></div>
        </div>
      )}
      {(e.step === 'review' || e.step === 'writing') && v && (
        <>
          <div className="sh-title">Ease today's run</div>
          <div className="swap">
            <div className="r"><span className="k">On watch</span><span className="v">{v.had_on_watch || 'Nothing yet'}</span></div>
            <div className="r"><span className="k">Instead</span><span className="v">{v.watch}</span></div>
            {v.plan.map(d => <div key={d.date} className="r"><span className="k">Plan</span><span className="v">{d.was}<span className="to">→</span>{d.now}</span></div>)}
            {v.log && <div className="r"><span className="k">Log</span><span className="v">{v.log.change}</span></div>}
          </div>
          {v.warnings.length > 0 && <div className="heads"><span className="label">Heads up</span>{v.warnings.join(' ')}</div>}
          <Pill icon="watch" disabled={working} onClick={put}>{working ? 'Sending…' : 'Put it on my watch'}</Pill>
          <Link disabled={working} onClick={closeEase}>Not now</Link>
        </>
      )}
      {e.step === 'failed' && (
        <>
          <div className="sh-title">Didn't reach your watch</div>
          <Note icon="warn" err>{e.error}</Note>
          <Bullets items={[`You can still run it easy from the steps on Now`]} />
          <Pill ghost icon="retry" onClick={look}>Try once more</Pill>
          <Link onClick={closeEase}>Close</Link>
        </>
      )}
    </Sheet>
  );
}
