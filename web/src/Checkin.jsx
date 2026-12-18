// The pain check-in sheet: any pain, where, which side, and how bad in words.
import { useRef } from 'react';
import { Icon } from './icons.jsx';
import { Bullets, Link, Note, Pill, Sheet, useLinger } from './ui.jsx';
import { PAIN_EASY, PAIN_REST, PLACES, SIDES, WORDS, change, closeCheckin, logIt, ready, sameSpot } from './checkin.js';
import { state, val } from './store.js';
import { checkinXp, pendingToday } from './Game.jsx';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// A row of ten dots under a phrase. Drag or tap along it, or use the arrow keys.
function HowBad({ level, disabled, onSet: set }) {
  const track = useRef(null);
  // Each detent gets a tick where the device can give one, on the same frame the thumb moves.
  const onSet = n => { if (n === level) return; try { navigator.vibrate && navigator.vibrate(4); } catch (e) {} set(n); };
  const at = e => {
    const r = track.current.getBoundingClientRect(), f = (e.clientX - r.left - 14) / Math.max(1, r.width - 28);
    onSet(Math.min(10, Math.max(1, Math.round(f * 9) + 1)));
  };
  const key = e => {
    const to = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (to) onSet(Math.min(10, Math.max(1, (level || (to > 0 ? 0 : 2)) + to)));
    else if (e.key === 'Home') onSet(1);
    else if (e.key === 'End') onSet(10);
    else return;
    e.preventDefault();
  };
  return (
    <div className="slider" role="slider" tabIndex={disabled ? -1 : 0} aria-label="How bad" aria-valuemin={1} aria-valuemax={10}
      aria-valuenow={level || undefined} aria-valuetext={level ? WORDS[level] : 'Not set'} aria-disabled={disabled || undefined} onKeyDown={disabled ? undefined : key}>
      <span className="now">{level ? WORDS[level] : 'Slide to how it feels'}</span>
      <div className="track" ref={track} style={{ touchAction: 'none', cursor: disabled ? 'default' : 'pointer' }}
        onPointerDown={disabled ? undefined : e => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }}
        onPointerMove={disabled ? undefined : e => { if (e.buttons) at(e); }}>
        {Array.from({ length: 10 }, (_, k) => <i key={k} className={level && k < level ? 'on' : ''} />)}
        {level && <span className="thumb" style={{ left: `calc(14px + (100% - 28px) * ${(level - 1) / 9})` }} />}
      </div>
      <div className="ends"><span>{WORDS[1]}</span><span>{WORDS[10]}</span></div>
    </div>
  );
}

// What a report this bad will do, said before it is sent.
function HeadsUp({ c }) {
  const t = val('today'), when = c.moment === 'morning' ? "Today's call" : "Tomorrow's call";
  const rest = c.level >= PAIN_REST, bad = c.level >= PAIN_EASY, twice = t && sameSpot(t, c);
  if (!bad && !twice) return null;
  return (
    <div className="heads"><span className="label">{bad ? 'At this level or worse' : 'Same spot as yesterday'}</span>
      <Bullets items={[`${when} turns ${rest ? 'rest' : 'easy'}`, ...(bad && c.moment === 'after' ? pendingToday().flatMap(p => [`Today's +${p.xp} XP bonus becomes a foul`, 'Same cost as if the data caught it']) : [])]} />
    </div>
  );
}

export function CheckinSheet() {
  const [c, open, gone] = useLinger(state.checkin);
  if (!c) return null;
  const working = c.step === 'writing';
  return (
    <Sheet label="Pain check-in" open={open} onGone={gone} onClose={closeCheckin}>
      <div><div className="label">{c.about}</div><div className="sh-title" style={{ marginTop: 4 }}>{c.moment === 'morning' ? 'How it feels this morning' : 'How it felt'}</div></div>
      {c.watch && <Note icon="watch">On your watch: {c.watch}</Note>}
      <div className="field"><span className="label">Any pain?</span>
        <div className="chips" role="group" aria-label="Any pain?">
          {[[false, 'None'], [true, 'Yes']].map(([v, l]) => <button key={l} type="button" className="chip" aria-pressed={c.pain === v} disabled={working} onClick={() => change({ pain: v })}>{l}</button>)}
        </div>
      </div>
      {c.pain && (
        <>
          <div className="field"><span className="label">Where</span>
            <div className="chips" role="group" aria-label="Where">
              {PLACES.map(p => <button key={p} type="button" className="chip" aria-pressed={c.where === p} disabled={working} onClick={() => change({ where: p })}>{cap(p)}</button>)}
            </div>
            <div className="chips" role="group" aria-label="Which side">
              {SIDES.map(s => <button key={s} type="button" className="chip" aria-pressed={c.side === s} disabled={working} onClick={() => change({ side: c.side === s ? null : s })}>{cap(s)}</button>)}
            </div>
          </div>
          <div className="field"><span className="label">How bad</span><HowBad level={c.level} disabled={working} onSet={level => change({ level })} /></div>
          <HeadsUp c={c} />
        </>
      )}
      {c.noting
        ? <div className="field"><label className="label" htmlFor="checkin-note">Note</label>
            <textarea id="checkin-note" className="notefield" rows={3} maxLength={300} disabled={working} value={c.note} onChange={e => change({ note: e.target.value })} /></div>
        : <Link disabled={working} onClick={() => change({ noting: true })}>Add a note</Link>}
      {c.error && <Note icon="warn" err>{c.error}</Note>}
      <Pill icon="check" disabled={working || !ready(c)} onClick={logIt}>{working ? 'Saving…' : <>Log it{checkinXp()}</>}</Pill>
    </Sheet>
  );
}
