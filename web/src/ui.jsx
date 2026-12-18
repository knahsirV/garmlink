// The app's shared pieces, in the language of design/visual-training-today.html.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { useDesk } from './desk.js';
import { project, reducedMotion, rubberband, spring } from './spring.js';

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

// Keeps a sheet's last state on screen after the store clears it, so the sheet
// can leave along the path it came in by. Returns [what to draw, open, gone].
export function useLinger(value) {
  const last = useRef(value), [, redraw] = useState(0);
  if (value) last.current = value;
  return [value || last.current, !!value, () => { last.current = null; redraw(n => n + 1); }];
}

// A bottom sheet. It springs up from the bottom edge and leaves the same way;
// on a phone it can be dragged down to dismiss, with the flick's speed carried
// into the spring. Escape and the scrim close it; focus moves in and comes back.
// On a laptop it is a centred dialog that scales in from just under full size.
export function Sheet({ label, onClose, open = true, onGone, children }) {
  const ref = useRef(null), scrim = useRef(null), wrap = useRef(null);
  const desk = useDesk(), slide = !desk && !reducedMotion();
  const live = useRef({}); live.current = { open, onClose, onGone };
  const sp = useRef(null), drag = useRef(null), height = () => (ref.current ? ref.current.offsetHeight : 600) + 24;

  // Slide: the value is the sheet's drop in px. Fade (laptop, reduced motion): 0 hidden to 1 shown.
  const paint = (x, moving) => {
    const el = ref.current, s = scrim.current;
    if (!el || !s) return;
    if (slide) {
      el.style.transform = `translate(-50%, ${x}px)`;
      s.style.opacity = String(Math.min(1, Math.max(0, 1 - x / height())));
    } else {
      el.style.opacity = String(Math.min(1, Math.max(0, x)));
      el.style.transform = desk && !reducedMotion() ? `translate(-50%, -50%) scale(${0.96 + 0.04 * x})` : desk ? 'translate(-50%, -50%)' : 'translateX(-50%)';
      s.style.opacity = String(Math.min(1, Math.max(0, x)));
    }
    if (wrap.current) wrap.current.toggleAttribute('data-moving', moving);
  };
  if (!sp.current) sp.current = spring((x, m) => paint(x, m), { eps: slide ? 0.5 : 0.002 });
  const shown = slide ? 0 : 1, hidden = () => (slide ? height() : 0);

  useLayoutEffect(() => { sp.current.set(hidden()); }, []);
  useLayoutEffect(() => {
    if (wrap.current) wrap.current.style.pointerEvents = open ? '' : 'none';
    if (open) sp.current.to(shown, { damping: 1, response: slide ? 0.38 : 0.28 });
    else sp.current.to(hidden(), { damping: 1, response: slide ? 0.32 : 0.22 }, () => live.current.onGone && live.current.onGone());
  }, [open]);

  useEffect(() => {
    const back = document.activeElement;
    const first = ref.current && ref.current.querySelector('button, input, [tabindex]');
    if (first) first.focus({ preventScroll: true });
    const key = e => { if (e.key === 'Escape' && live.current.open) live.current.onClose(); };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); if (back && back.focus) back.focus({ preventScroll: true }); };
  }, []);

  // A sheet that fits on screen drags from anywhere; one that scrolls drags by its top strip.
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(() => setFits(el.scrollHeight <= el.clientHeight + 1));
    ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  const down = e => {
    if (!slide || !live.current.open || e.button > 0) return;
    if (e.target.closest('.track, input, textarea, select')) return;
    if (!fits && !e.target.closest('.grab')) return;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: 0, on: false, hist: [[e.clientY, e.timeStamp]] };
    // Follow the pointer on the window, so a mouse that leaves the sheet before
    // the threshold still counts; touch is captured by the browser anyway.
    const off = () => ['pointermove', 'pointerup', 'pointercancel'].forEach((t, i) => window.removeEventListener(t, [move, end, end][i]));
    const end = ev => { if (ev.pointerId === e.pointerId) { off(); up(ev); } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  const move = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy)) { drag.current = null; return; }
      // Past the 10px threshold: grab the sheet where it is now, even mid-animation.
      d.on = true; d.y0 = e.clientY; d.from = sp.current.value; sp.current.stop();
      try { ref.current.setPointerCapture(e.pointerId); } catch (err) {}
    }
    const raw = d.from + e.clientY - d.y0;
    sp.current.set(raw < 0 ? rubberband(raw, height()) : raw);
    d.hist.push([e.clientY, e.timeStamp]);
    while (d.hist.length > 2 && e.timeStamp - d.hist[0][1] > 100) d.hist.shift();
  };
  const up = e => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.on || d.id !== e.pointerId) return;
    // The drag must not also count as a tap on whatever it started over.
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
    const [y1, t1] = d.hist[0], [y2, t2] = d.hist[d.hist.length - 1];
    // A finger that stopped before lifting has no speed, whatever its last moves had.
    const v = e.type === 'pointercancel' || t2 === t1 || e.timeStamp - t2 > 60 ? 0 : ((y2 - y1) / (t2 - t1)) * 1000;
    const x = sp.current.value, h = height();
    if (x + project(v) > h * 0.4) {
      sp.current.to(h, { damping: 1, response: 0.3, velocity: v });
      live.current.onClose();
      // A sheet that refuses to close (a write in flight) springs back.
      setTimeout(() => { if (live.current.open) sp.current.to(0, { damping: 0.8, response: 0.3 }); }, 0);
    } else sp.current.to(0, { damping: 0.8, response: 0.3, velocity: v });
  };

  return (
    <div className="sheetwrap" ref={wrap}>
      <div className="scrim" ref={scrim} onClick={() => live.current.open && onClose()} />
      <div className={'sheet' + (slide && fits ? ' fits' : '')} role="dialog" aria-modal="true" aria-label={label} ref={ref}
        onPointerDown={down}>
        <div className="grab" aria-hidden="true"><div className="handle" /></div>
        {children}
      </div>
    </div>
  );
}

// The ink pill under the selected tab or segment. It slides from the last choice
// to the new one rather than blinking between them; a CSS transition retargets
// from where it is, so quick taps never jump. Put <span className="ind" /> first
// in the container and pass the selected key.
export function useIndicator(key) {
  const nav = useRef(null);
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const place = () => {
      const b = el.querySelector('[aria-selected=true],[aria-pressed=true]'), i = el.querySelector(':scope > .ind');
      if (!i) return;
      i.style.opacity = b ? '1' : '0';
      if (!b) return;
      i.style.width = b.offsetWidth + 'px'; i.style.height = b.offsetHeight + 'px';
      i.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`;
    };
    place();
    const f = requestAnimationFrame(() => el.classList.add('ind-ready'));
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
    if (ro) ro.observe(el);
    return () => { cancelAnimationFrame(f); if (ro) ro.disconnect(); };
  }, [key]);
  return nav;
}
