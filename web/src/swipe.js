// Swiping between the phone's tabs. The page follows the finger 1:1 once a
// horizontal move passes 10px, the next tab slides in beside it, and the tab
// bar's ink pill travels with it. On release the flick is projected, the way
// iOS projects a scroll, to choose the tab it lands on, and the finger's speed
// goes into the spring. Past the first and last tab the page rubber-bands.
// A touch while it settles catches it where it is.
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { project, rubberband, spring } from './spring.js';

const EDGE = 20; // leave the screen edges to the system's own back and sidebar swipes

export function useTabSwipe({ tab, order, go, nav, enabled, onPeek }) {
  const main = useRef(null), peekEl = useRef(null), g = useRef(null);
  const [peek, setPeekState] = useState(null); // the neighbouring tab being drawn, and on which side
  const live = useRef({}); live.current = { tab, order, go, peek, onPeek };
  const W = () => window.innerWidth;

  // Where the ink pill sits, given how far the page has moved.
  const pill = x => {
    const el = nav.current, ind = el && el.querySelector(':scope > .ind'), p = live.current.peek;
    if (!ind) return;
    const btns = [...el.querySelectorAll('[role=tab]')], { order: o, tab: t } = live.current;
    const a = btns[o.indexOf(t)], b = p && btns[o.indexOf(p.tab)];
    if (!a) return;
    const f = b ? Math.min(1, Math.abs(x) / W()) : 0;
    const left = a.offsetLeft + ((b ? b.offsetLeft : a.offsetLeft) - a.offsetLeft) * f;
    const width = a.offsetWidth + ((b ? b.offsetWidth : a.offsetWidth) - a.offsetWidth) * f;
    ind.style.transform = `translate(${left}px, ${a.offsetTop}px)`; ind.style.width = width + 'px';
  };
  const paint = x => {
    if (main.current) main.current.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    const p = live.current.peek;
    if (peekEl.current && p) peekEl.current.style.transform = `translate3d(${x + p.side * W()}px,0,0)`;
    pill(x);
  };
  const sp = useRef(null);
  if (!sp.current) sp.current = spring(x => paint(x));

  const setPeek = p => {
    live.current.peek = p; // painted before React draws it, so the next frame already knows the side
    setPeekState(p);
    if (p && live.current.onPeek) live.current.onPeek(p.tab);
  };
  // The neighbour on the side the page is moving away from: dragging left (x < 0) shows the next tab.
  const neighbour = x => {
    const { order: o, tab: t } = live.current, i = o.indexOf(t) + (x < 0 ? 1 : -1);
    return i >= 0 && i < o.length ? { tab: o[i], side: x < 0 ? 1 : -1 } : null;
  };

  const finish = (target, k) => {
    if (k) {
      // Switch while the new page is already where the preview was, so nothing jumps.
      flushSync(() => { live.current.go(k); setPeek(null); });
    } else setPeek(null);
    if (main.current) main.current.style.transform = '';
    if (nav.current) nav.current.classList.remove('ind-drag');
    sp.current.set(0);
  };
  const settle = v => {
    const x = sp.current.value, w = W(), to = x + project(v), p = live.current.peek;
    const go = p && Math.abs(to) > w / 2 && Math.sign(to) === -p.side;
    const target = go ? -p.side * w : 0;
    sp.current.to(target, { damping: 1, response: 0.32, velocity: v }, () => finish(target, go ? p.tab : null));
  };

  const down = e => {
    if (!enabled || e.pointerType === 'mouse' || !e.isPrimary) return;
    if (e.target.closest('input, textarea, select, .track, [data-noswipe]')) return;
    const caught = sp.current.moving; // a touch while it settles stops it under the finger
    if (!caught && (e.clientX < EDGE || e.clientX > W() - EDGE)) return;
    if (caught) sp.current.stop();
    g.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: sp.current.value, on: false, caught, hist: [[e.clientX, e.timeStamp]] };
    if (nav.current) nav.current.classList.add('ind-drag');
    const move = ev => {
      const d = g.current;
      if (!d || ev.pointerId !== d.id) return;
      if (!d.on) {
        const dx = ev.clientX - d.x0, dy = ev.clientY - d.y0;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
          // Vertical: the page scrolls instead. A caught page settles where it was heading.
          g.current = null; off();
          if (d.caught) settle(0); else if (nav.current) nav.current.classList.remove('ind-drag');
          return;
        }
        d.on = true; d.x0 = ev.clientX;
      }
      let x = d.from + ev.clientX - d.x0;
      const want = x === 0 ? live.current.peek : neighbour(x), p = live.current.peek;
      if (want && (!p || p.tab !== want.tab)) setPeek(want);
      if (!want && x !== 0) x = rubberband(x, W());
      sp.current.set(x);
      d.hist.push([ev.clientX, ev.timeStamp]);
      while (d.hist.length > 2 && ev.timeStamp - d.hist[0][1] > 100) d.hist.shift();
    };
    const up = ev => {
      const d = g.current;
      if (!d || ev.pointerId !== d.id) return;
      g.current = null; off();
      if (!d.on && !d.caught) { if (nav.current) nav.current.classList.remove('ind-drag'); return; }
      if (d.on) {
        // The swipe must not also count as a tap on whatever it started over.
        const eat = c => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener('click', eat, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
      }
      const [x1, t1] = d.hist[0], [x2, t2] = d.hist[d.hist.length - 1];
      // A finger that stopped before lifting has no speed, whatever its last moves had.
      settle(ev.type === 'pointercancel' || t2 === t1 || ev.timeStamp - t2 > 60 ? 0 : ((x2 - x1) / (t2 - t1)) * 1000);
    };
    const off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };

  return { main, peekEl, peek, onPointerDown: down };
}
