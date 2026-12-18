// Swiping between the phone's tabs. The page follows the finger 1:1 once a
// horizontal move passes 10px, the next tab slides in beside it, and the tab
// bar's ink pill travels with it. On release the flick is projected, the way
// iOS projects a scroll, to choose the tab it lands on, and the finger's speed
// goes into the spring. Past the first and last tab the page rubber-bands.
// A touch while it settles catches it where it is: if it was landing on a tab,
// that tab is taken at once, so a second swipe goes on from there. The header
// above the pages stays still; the incoming page slides in under it.
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { project, rubberband, spring } from './spring.js';

const EDGE = 20; // leave the screen edges to the system's own back and sidebar swipes

export function useTabSwipe({ tab, order, go, nav, head, enabled, onPeek }) {
  const main = useRef(null), peekEl = useRef(null), g = useRef(null), heading = useRef(null), top = useRef(0);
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
    // The labels change colour with the pill under them, not when the tab is taken.
    const ink = k => `color-mix(in srgb, var(--bg) ${Math.round(k * 100)}%, var(--ink2))`;
    btns.forEach(btn => { btn.style.color = btn === a ? ink(1 - f) : btn === b ? ink(f) : ''; });
  };
  const plain = () => { if (nav.current) nav.current.querySelectorAll('[role=tab]').forEach(btn => { btn.style.color = ''; }); };
  const paint = x => {
    if (main.current) main.current.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    const p = live.current.peek;
    const el = peekEl.current;
    if (el && p) {
      el.style.top = top.current + 'px'; el.style.height = `calc(100dvh - ${top.current}px)`;
      el.style.transform = `translate3d(${x + p.side * W()}px,0,0)`;
    }
    pill(x);
  };
  const sp = useRef(null);
  if (!sp.current) sp.current = spring(x => paint(x));

  // The page's top edge on screen: under the header while it shows, the screen's top once scrolled past it.
  const headBottom = () => head && head.current ? head.current.offsetTop + head.current.offsetHeight : 0;
  const setPeek = p => {
    if (p && !live.current.peek) top.current = Math.max(0, headBottom() - window.scrollY);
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
    heading.current = null;
    if (k) {
      // Switch while the new page is already where the preview was, so nothing
      // jumps: same scroll if the header still showed, else just past it.
      const y = Math.min(window.scrollY, headBottom());
      flushSync(() => { live.current.go(k); setPeek(null); });
      window.scrollTo(0, y);
    } else setPeek(null);
    if (main.current) main.current.style.transform = '';
    if (nav.current) nav.current.classList.remove('ind-drag');
    plain();
    sp.current.set(0);
  };
  const settle = v => {
    // The tab is chosen by where the flick would come to rest, not where the finger
    // let go: a flick from a page still a little to one side can go the other way.
    const x = sp.current.value, w = W(), to = x + project(v);
    let p = live.current.peek;
    const n = Math.abs(to) > w / 2 ? neighbour(to) : null;
    if (n && (!p || p.tab !== n.tab)) { setPeek(n); p = n; }
    const go = n && p && p.tab === n.tab;
    const target = go ? -p.side * w : 0;
    heading.current = go ? { tab: p.tab, side: p.side } : null;
    sp.current.to(target, { damping: 1, response: 0.32, velocity: v }, () => finish(target, go ? p.tab : null));
  };

  const down = e => {
    if (!enabled || e.pointerType === 'mouse' || !e.isPrimary) return;
    if (e.target.closest('input, textarea, select, .track, .sheetwrap, [data-noswipe]')) return;
    const caught = sp.current.moving; // a touch while it settles stops it under the finger
    if (!caught && (e.clientX < EDGE || e.clientX > W() - EDGE)) return;
    if (caught) {
      sp.current.stop();
      const h = heading.current;
      if (h) {
        // It was landing on a tab: take that tab now and carry on from where its page is.
        const at = sp.current.value + h.side * W();
        finish(0, h.tab);
        sp.current.set(at);
        if (at) setPeek(neighbour(at));
        sp.current.set(at);
      }
    }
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

  // The preview is placed the moment it mounts, so it never shows a frame over the page.
  const peekRef = el => { peekEl.current = el; if (el) paint(sp.current.value); };
  return { main, peekRef, peek, onPointerDown: down };
}
