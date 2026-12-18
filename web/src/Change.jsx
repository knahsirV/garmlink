// Move or skip one session: choose, check what changes, then save once.
import { Icon } from './icons.jsx';
import { Bullets, Link, Note, Pill, Sheet, useIndicator, useLinger } from './ui.jsx';
import { add, apply, canMove, day, fmt, mondayOf, preview, set, setChange, short, state, today } from './store.js';

const REASONS = ['Travel', 'Tired', 'Sore', 'Busy', 'Weather', 'Other'];
const dayLabel = d => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');

function Choose({ c }) {
  const working = c.step === 'reading', moving = c.action === 'move', monday = mondayOf(c.date);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => add(monday, i)).filter(d => d >= today() && d !== c.date);
  const other = c.to && !days.includes(c.to);
  const seg = useIndicator(c.action);
  return (
    <>
      <div><div className="label">{dayLabel(c.date)}</div><div className="sh-title" style={{ marginTop: 4 }}>{c.session}</div></div>
      {canMove(c.date) && (
        <div className="seg" role="group" aria-label="Move or skip" ref={seg}>
          <span className="ind" aria-hidden="true" />
          {['move', 'skip'].map(a => <button key={a} type="button" aria-pressed={c.action === a} disabled={working} onClick={() => setChange({ action: a, to: null, error: null })}>{a === 'move' ? 'Move' : 'Skip'}</button>)}
        </div>
      )}
      {moving && (
        <div className="field"><span className="label">To</span>
          <div className="chips">
            {days.map(d => <button key={d} type="button" className="chip" aria-pressed={c.to === d} disabled={working} onClick={() => setChange({ to: d, error: null })}>{fmt(d, { weekday: 'short' })} {day(d).getDate()}</button>)}
            <label className="chip" aria-pressed={other ? 'true' : 'false'} style={other ? { background: 'var(--ink)', color: 'var(--surface)', borderColor: 'var(--ink)' } : undefined}>
              {other ? short(c.to) : 'Another date'}
              <input type="date" className="sr" min={today()} value={c.to || ''} disabled={working} onChange={e => setChange({ to: e.target.value, error: null })} aria-label="Another date" />
            </label>
          </div>
        </div>
      )}
      <div className="field"><span className="label">Why · optional</span>
        <div className="chips">{REASONS.map(r => <button key={r} type="button" className="chip" aria-pressed={c.reason === r} disabled={working} onClick={() => setChange({ reason: c.reason === r ? '' : r })}>{r}</button>)}</div>
      </div>
      {c.error && <Note icon="warn" err>{c.error}</Note>}
      <Pill disabled={working || (moving && !c.to)} onClick={preview}>{working ? 'Checking…' : 'Show me the changes'}</Pill>
    </>
  );
}

function Check({ c }) {
  const v = c.view, working = c.step === 'writing', moving = c.action === 'move';
  const rows = [...v.plan.map(d => [dayLabel(d.date), d.was, d.now]), ['Garmin', null, v.garmin], v.log && ['Log', null, v.log.change + (v.log.reason ? ' · ' + v.log.reason : '')]].filter(Boolean);
  return (
    <>
      <div><div className="label">Check before saving</div><div className="sh-title" style={{ marginTop: 4 }}>{moving ? `${c.session} to ${fmt(c.to, { weekday: 'long' })}` : `Skip ${c.session}`}</div></div>
      <div className="swap">{rows.map(([k, was, now]) => <div key={k} className="r"><span className="k">{k}</span><span className="v">{was != null && <>{was}<span className="to">→</span></>}{now}</span></div>)}</div>
      {v.warnings.length > 0 && <div className="heads"><span className="label">Heads up</span>{v.warnings.join(' ')}</div>}
      {c.error && <Note icon="warn" err>{c.error}</Note>}
      <Pill disabled={working} onClick={apply}>{working ? 'Saving…' : moving ? 'Move it' : 'Skip it'}</Pill>
      <Link disabled={working} onClick={() => setChange({ step: 'ask', error: null })}>Back</Link>
    </>
  );
}

export function ChangeSheet() {
  const [c, open, gone] = useLinger(state.change);
  if (!c) return null;
  const close = () => { if (c.step !== 'writing') setChange(null); };
  return <Sheet label="Move or skip" open={open} onGone={gone} onClose={close}>{c.step === 'review' || c.step === 'writing' ? <Check c={c} /> : <Choose c={c} />}</Sheet>;
}

// After a save: what happened, and anything left to do by hand.
export function SavedNote() {
  const n = state.note;
  if (!n) return null;
  return (
    <div className="foul" role="status">
      <div className="t"><span className={n.lines.length ? 'live' : 'done-dot'} />{n.title}
        <button type="button" className="close" aria-label="Dismiss" onClick={() => set({ note: null })}><Icon name="x" size={16} /></button></div>
      {n.lines.length ? <Bullets items={n.lines} /> : n.plain ? null : <Bullets items={['The plan and its log are updated, and Garmin with them if the workout was there']} />}
    </div>
  );
}
