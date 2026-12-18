// The game: the level pill in every header, one update at a time on Now, the
// level ring on Stats, and milestones along the roadmap. Garmlink works it all
// out (get_game); the page only shows it, and remembers which updates were seen.
import { Icon } from './icons.jsx';
import { Bullets } from './ui.jsx';
import { emit, fmt, show, state, today, val } from './store.js';

const KEY = 'training.seen';
const seenIds = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
const id = e => [e.date, e.kind, e.status || '', e.text].join('|');
const weekday = d => fmt(d, { weekday: 'long' });
const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);

export const game = () => { const g = val('game'); return g && g.caught_up ? g : null; };

// Earnings not yet seen, newest first. A foul stands in for the bonus it voided.
export function updates() {
  const g = game();
  if (!g) return [];
  const seen = new Set(seenIds()), fouled = new Set(g.recent.filter(e => e.kind === 'foul').map(e => e.date));
  return g.recent.filter(e => !seen.has(id(e)) && !(e.kind === 'bonus' && fouled.has(e.date)) && !(e.kind === 'record' && e.status === 'foul'));
}

function dismiss(e) {
  try { localStorage.setItem(KEY, JSON.stringify([id(e), ...seenIds()].slice(0, 200))); } catch (x) { /* private mode */ }
  emit();
}

// XP the athlete is shown for an event: what it banked, or what it would.
const shown = e => e.status === 'foul' ? e.voided : e.xp;

export function LevelPill() {
  const g = game(), lit = g ? Math.round(g.into_level / g.level_size * 9) : 0;
  return (
    <button type="button" className="lv" onClick={() => show('Stats')}
      aria-label={g ? `Level ${g.level}, ${g.to_next} XP to ${g.level + 1}. Open Stats` : 'Level updating. Open Stats'}>
      {g ? 'LV ' + g.level : state.counting ? 'LV …' : 'LV –'}
      <span className="mini" aria-hidden="true">{Array.from({ length: 9 }, (_, k) => <i key={k} className={k < lit ? 'on' : ''} />)}</span>
    </button>
  );
}

// One update at the top of Now. Tapping it files it on Stats and shows the next.
export function GameUpdate() {
  const list = updates();
  if (!list.length) return null;
  const e = list[0], more = list.length - 1;
  if (e.kind === 'foul') {
    const bonus = val('game').recent.find(b => b.kind === 'bonus' && b.date === e.date);
    return (
      <div className="foul" role="status">
        <div className="t"><span className="live" /><span>Foul · bonus void, <span className="xpg">{signed(e.xp)} XP</span></span>
          <button type="button" className="close" aria-label="Dismiss" onClick={() => dismiss(e)}><Icon name="x" size={16} /></button></div>
        <Bullets items={[e.text.replace(/^Foul: /, '') + ' on ' + weekday(e.date), ...(e.evidence || []), ...(bonus ? [`The +${bonus.voided} XP bonus is void`] : [])]} />
      </div>
    );
  }
  const sub = e.status === 'pending' ? `pending · clears ${weekday(e.clears)} if recovery holds`
    : e.kind === 'bonus' && e.status === 'cleared' ? 'Bonus cleared: recovery held' : null;
  return (
    <button type="button" className="update" onClick={() => { dismiss(e); show('Stats'); }} style={{ textAlign: 'left', width: '100%' }}>
      <span className="live" />
      <div>
        <div className="t"><span className="xpg">+{shown(e)} XP</span> · {e.kind === 'bonus' ? 'Beyond the call: ' + e.text : e.text.replace(/^Milestone: /, 'Milestone · ')}</div>
        {sub && <div className="s">{sub}</div>}
      </div>
      {more > 0 && <span className="more">{more} MORE</span>}
    </button>
  );
}

const SOURCES = { followed: 'calls followed', checkin: 'check-ins', bonus: 'bonuses', foul: 'fouls', record: 'records', milestone: 'milestones' };

// Stats' header: the level, the XP to the next one, and where this week's came from.
export function LevelRing() {
  const g = game();
  if (!g) {
    const p = val('game');
    return (
      <div className="levelring">
        <div className="ring"><Ring lit={0} /><span className="dot">…</span></div>
        <div><div className="label">Level</div><div className="lvl-to">{state.counting || (p && !p.caught_up) ? 'Updating…' : 'Not available'}</div>
          <div className="lvl-sub" role="status">{p && !p.caught_up ? `Counting your training · ${p.weeks_counted} of ${p.weeks_total} weeks` : state.counting ? 'Counting your training' : state.gameError ? "The level didn't load. " + state.gameError : "The level didn't load. Tap the date at the top to try again."}</div></div>
      </div>
    );
  }
  const w = g.this_week, src = Object.entries(w.by_source).filter(([, n]) => n);
  return (
    <>
      <div className="levelring">
        <div className="ring"><Ring lit={Math.round(g.into_level / g.level_size * 48)} /><span className="dot">{g.level}</span></div>
        <div><div className="label">Level</div><div className="lvl-to">{g.to_next} XP to {g.level + 1}</div>
          <div className="lvl-sub"><span className="xpg">{signed(w.xp)}</span> this week</div></div>
      </div>
      {(src.length > 0 || g.pending.length > 0) && (
        <div className="lvl-from">
          {src.map(([k, n]) => <span key={k}><span className="xpg">{signed(n)}</span> {SOURCES[k] || k}</span>)}
          {g.pending.map(p => <span key={id(p)}><span className="xpg">+{p.xp}</span> pending until {weekday(p.clears)}</span>)}
        </div>
      )}
    </>
  );
}

function Ring({ lit }) {
  return (
    <svg viewBox="0 0 132 132" aria-hidden="true">
      {Array.from({ length: 48 }, (_, k) => {
        const a = k / 48 * 2 * Math.PI;
        return <circle key={k} cx={66 + 58 * Math.sin(a)} cy={66 - 58 * Math.cos(a)} r="3.4" fill={k < lit ? 'var(--teal)' : 'var(--dim)'} />;
      })}
    </svg>
  );
}

// A phase's milestones, under it on the roadmap.
export function Milestones({ phase, now }) {
  const g = game();
  if (!g) return null;
  const list = g.milestones.filter(m => m.phase === phase && !m.dropped);
  if (!list.length || (!now && list.every(m => m.status === 'locked'))) return null;
  const run = g.records.run_mi;
  return (
    <li className="sub-ms">
      {list.map(m => (
        <span key={m.milestone}>
          <span className={'st ' + (m.status === 'earned' ? 'done' : 'plan')} />
          {m.milestone}
          {m.status === 'next' && /long(est)? run/i.test(m.measure) && run ? ` · ${run.value} now` : ''}
          {m.status === 'next' && <span className="xpg">+{g.rules.milestone}</span>}
        </span>
      ))}
    </li>
  );
}

// Milestones the plan no longer has: earned stays earned.
export function Dropped() {
  const g = game(), list = g ? g.milestones.filter(m => m.dropped) : [];
  if (!list.length) return null;
  return <p className="foot">Earned, no longer on the path: {list.map(m => m.milestone).join(', ')}</p>;
}

// The check-in's own XP, and what a bad report does to a pending bonus today.
export const checkinXp = () => game() ? <>&nbsp;·&nbsp;<span className="xpg">+{game().rules.checkin} XP</span></> : null;
export const pendingToday = () => { const g = game(); return g ? g.pending.filter(p => p.date === today() && p.kind === 'bonus') : []; };
