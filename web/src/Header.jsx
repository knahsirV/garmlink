// The line at the top of every screen: the live dot, the date and when the data
// last arrived. Tapping it reloads.
import { load, state, today, updatedAt, fmt } from './store.js';
import { LevelPill } from './Game.jsx';
import { useDesk } from './desk.js';

export function Header() {
  // On the laptop the top bar carries the date and level once for both columns.
  if (useDesk()) return null;
  return <When />;
}

// When the shown data last arrived from Garmlink: a time if it was today, the
// date before that, so an old reading is never mistaken for a fresh one.
function updated() {
  const at = updatedAt();
  if (!at) return null;
  const d = new Date(at), local = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return local === today()
    ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '')
    : fmt(local, { month: 'short', day: 'numeric' });
}

export function When({ bare }) {
  const up = updated();
  const when = (
      <button type="button" className="when" onClick={load} aria-label={state.busy ? 'Updating' : up ? `Updated ${up}. Refresh` : 'Refresh'}>
        <span className="live" /><span className="label">{fmt(today(), { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')}{state.busy ? ' · updating' : up ? ' · updated ' + up : ''}</span>
      </button>
  );
  return bare ? when : <div className="hdr">{when}<LevelPill /></div>;
}
