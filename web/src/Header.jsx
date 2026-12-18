// The line at the top of every screen: the live dot, the date and when the data
// last arrived. Tapping it reloads.
import { load, state, today, updatedAt, fmt } from './store.js';
import { LevelPill } from './Game.jsx';

export function Header() {
  const at = updatedAt(), time = at ? new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '') : null;
  return (
    <div className="hdr">
      <button type="button" className="when" onClick={load} aria-label={state.busy ? 'Updating' : 'Refresh'}>
        <span className="live" /><span className="label">{fmt(today(), { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')}{state.busy ? ' · updating' : time ? ' · ' + time : ''}</span>
      </button>
      <LevelPill />
    </div>
  );
}
