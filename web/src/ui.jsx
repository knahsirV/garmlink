// The app's shared pieces, in the language of design/visual-training-today.html.
import { useEffect, useRef } from 'react';
import { Icon } from './icons.jsx';

// Doto sets "." and ":" between digits as plus-like marks, so they are drawn:
// a decimal is one round dot, a colon two stacked dots.
export function Dot({ children, size, className = '', as: Tag = 'div' }) {
  const parts = String(children).split(/(?<=\d)([.:])(?=\d)/);
  return (
    <Tag className={'dot ' + className} style={size ? { fontSize: size } : undefined} aria-label={String(children)}>
      <span aria-hidden="true">{parts.map((p, i) => p === '.' ? <span key={i} className="dp" /> : p === ':' ? <span key={i} className="dc"><i /><i /></span> : p)}</span>
    </Tag>
  );
}

export const SPORT_ICON = { running: 'run', strength: 'lift', swimming: 'swim', cycling: 'bike', mobility: 'mobility' };

// "Romanian deadlift — 4 x 3–5, heavy" to name, amount and note.
export function parseStep(text) {
  const m = String(text).match(/^(.+?)\s+—\s+(.+)$/);
  if (!m) return { name: text };
  const [amount, ...note] = m[2].split(/,\s*/);
  return { name: m[1], amount: amount.replace(/(\d) x (\d)/g, '$1 × $2'), note: note.join(', ') };
}

export function Steps({ steps, tight }) {
  if (!steps || !steps.length) return null;
  return (
    <ol className={'steps' + (tight || steps.length > 4 ? ' tight' : '')}>
      {steps.map((s, i) => {
        const { name, amount, note } = typeof s === 'string' ? parseStep(s) : s;
        return (
          <li key={i} className="s">
            <span className="n">{i + 1}</span><span className="x">{name}</span><span className="r">{amount || ''}</span>
            {note && <span className="d">{note}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export const Note = ({ icon, err, children }) => (
  <div className={'note' + (err ? ' err' : '')}>{icon && <Icon name={icon} size={18} />}<span>{children}</span></div>
);

export const Bullets = ({ items, warn }) => items && items.length ? (
  <div className={'bul' + (warn ? ' warn' : '')}>{items.map(x => <span key={x}><i />{x}</span>)}</div>
) : null;

export const Pill = ({ icon, ghost, children, ...rest }) => (
  <button type="button" className={'pill' + (ghost ? ' ghost' : '')} {...rest}>{icon && <Icon name={icon} size={20} />}{children}</button>
);

export const Link = ({ icon, children, ...rest }) => (
  <button type="button" className="link" {...rest}>{icon && <Icon name={icon} size={18} />}{children}</button>
);

// A row of dots, `on` of them filled: weekly progress and the like.
export const DotBar = ({ on, total = 12, label }) => (
  <div className="meter" role="img" aria-label={label}>{Array.from({ length: total }, (_, k) => <i key={k} style={k < on ? { background: 'var(--teal)' } : undefined} />)}</div>
);

// A bottom sheet. Escape and the scrim close it; focus moves in and comes back.
export function Sheet({ label, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const back = document.activeElement;
    const first = ref.current && ref.current.querySelector('button, input, [tabindex]');
    if (first) first.focus();
    const key = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); if (back && back.focus) back.focus(); };
  }, []);
  return (
    <div className="sheetwrap">
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref}>
        <div className="handle" />
        {children}
      </div>
    </div>
  );
}
