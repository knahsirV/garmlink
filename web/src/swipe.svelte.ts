// Swiping between the phone's tabs. The page follows the finger 1:1 once a
// horizontal move passes 10px, the next tab slides in beside it, and the tab
// bar's ink pill travels with it. On release the flick is projected, the way
// iOS projects a scroll, to choose the tab it lands on, and the finger's speed
// goes into the spring. Past the first and last tab the page rubber-bands.
// A touch while it settles catches it where it is: if it was landing on a tab,
// that tab is taken at once, so a second swipe goes on from there. The header
// above the pages stays still; the incoming page slides in under it.
import { flushSync } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { project, rubberband, spring } from './spring.ts';

const EDGE = 20; // leave the screen edges to the system's own back and sidebar swipes

export interface Peek { tab: string; side: 1 | -1 }
export interface SwipeOptions {
  tab: string;
  order: string[];
  go: (tab: string) => void;
  enabled: boolean;
  onPeek?: (tab: string) => void;
}
interface Gesture { id: number; x0: number; y0: number; from: number; on: boolean; caught: boolean; hist: [number, number][] }

export class TabSwipe {
  // The neighbouring tab being drawn, and on which side.
  peek = $state.raw<Peek | null>(null);
  main: HTMLElement | null = null;
  nav: HTMLElement | null = null;
  head: HTMLElement | null = null;
  #peekEl: HTMLElement | null = null;
  #opts: () => SwipeOptions;
  // Read before Svelte draws a change, so the next frame already knows the side.
  #live: Peek | null = null;
  #g: Gesture | null = null;
  #heading: Peek | null = null;
  #top = 0;
  #sp = spring(x => this.#paint(x));

  constructor(opts: () => SwipeOptions) { this.#opts = opts; }

  #W = () => window.innerWidth;

  // Where the ink pill sits, given how far the page has moved.
  #pill(x: number) {
    const el = this.nav, ind = el && el.querySelector<HTMLElement>(':scope > .ind'), p = this.#live;
    if (!el || !ind) return;
    const btns = [...el.querySelectorAll<HTMLElement>('[role=tab]')], { order: o, tab: t } = this.#opts();
    const a = btns[o.indexOf(t)], b = p && btns[o.indexOf(p.tab)];
    if (!a) return;
    const f = b ? Math.min(1, Math.abs(x) / this.#W()) : 0;
    const left = a.offsetLeft + ((b ? b.offsetLeft : a.offsetLeft) - a.offsetLeft) * f;
    const width = a.offsetWidth + ((b ? b.offsetWidth : a.offsetWidth) - a.offsetWidth) * f;
    ind.style.transform = `translate(${left}px, ${a.offsetTop}px)`; ind.style.width = width + 'px';
    // The labels change colour with the pill under them, not when the tab is taken.
    const ink = (k: number) => `color-mix(in srgb, var(--bg) ${Math.round(k * 100)}%, var(--ink2))`;
    btns.forEach(btn => { btn.style.color = btn === a ? ink(1 - f) : btn === b ? ink(f) : ''; });
  }
  #plain() { if (this.nav) this.nav.querySelectorAll<HTMLElement>('[role=tab]').forEach(btn => { btn.style.color = ''; }); }
  #paint(x: number) {
    if (this.main) this.main.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    const p = this.#live, el = this.#peekEl;
    if (el && p) {
      el.style.top = this.#top + 'px'; el.style.height = `calc(100dvh - ${this.#top}px)`;
      el.style.transform = `translate3d(${x + p.side * this.#W()}px,0,0)`;
    }
    this.#pill(x);
  }

  // The page's top edge on screen: under the header while it shows, the screen's top once scrolled past it.
  #headBottom = () => this.head ? this.head.offsetTop + this.head.offsetHeight : 0;
  #setPeek(p: Peek | null) {
    if (p && !this.#live) this.#top = Math.max(0, this.#headBottom() - window.scrollY);
    this.#live = p;
    this.peek = p;
    const { onPeek } = this.#opts();
    if (p && onPeek) onPeek(p.tab);
  }
  // The neighbour on the side the page is moving away from: dragging left (x < 0) shows the next tab.
  #neighbour(x: number): Peek | null {
    const { order: o, tab: t } = this.#opts(), i = o.indexOf(t) + (x < 0 ? 1 : -1);
    return i >= 0 && i < o.length ? { tab: o[i], side: x < 0 ? 1 : -1 } : null;
  }

  #finish(k: string | null) {
    this.#heading = null;
    if (k) {
      // Switch while the new page is already where the preview was, so nothing
      // jumps: same scroll if the header still showed, else just past it.
      const y = Math.min(window.scrollY, this.#headBottom());
      flushSync(() => { this.#opts().go(k); this.#setPeek(null); });
      window.scrollTo(0, y);
    } else this.#setPeek(null);
    if (this.main) this.main.style.transform = '';
    if (this.nav) this.nav.classList.remove('ind-drag');
    this.#plain();
    this.#sp.set(0);
  }
  #settle(v: number) {
    // The tab is chosen by where the flick would come to rest, not where the finger
    // let go: a flick from a page still a little to one side can go the other way.
    const x = this.#sp.value, w = this.#W(), to = x + project(v);
    let p = this.#live;
    const n = Math.abs(to) > w / 2 ? this.#neighbour(to) : null;
    if (n && (!p || p.tab !== n.tab)) { this.#setPeek(n); p = n; }
    const go = !!n && !!p && p.tab === n.tab;
    const target = go ? -p!.side * w : 0;
    this.#heading = go ? { tab: p!.tab, side: p!.side } : null;
    this.#sp.to(target, { damping: 1, response: 0.32, velocity: v }, () => this.#finish(go ? p!.tab : null));
  }

  onpointerdown = (e: PointerEvent) => {
    if (!this.#opts().enabled || e.pointerType === 'mouse' || !e.isPrimary) return;
    if ((e.target as HTMLElement).closest('input, textarea, select, .track, .sheetwrap, [data-noswipe]')) return;
    const caught = this.#sp.moving; // a touch while it settles stops it under the finger
    if (!caught && (e.clientX < EDGE || e.clientX > this.#W() - EDGE)) return;
    if (caught) {
      this.#sp.stop();
      const h = this.#heading;
      if (h) {
        // It was landing on a tab: take that tab now and carry on from where its page is.
        const at = this.#sp.value + h.side * this.#W();
        this.#finish(h.tab);
        this.#sp.set(at);
        if (at) this.#setPeek(this.#neighbour(at));
        this.#sp.set(at);
      }
    }
    this.#g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: this.#sp.value, on: false, caught, hist: [[e.clientX, e.timeStamp]] };
    if (this.nav) this.nav.classList.add('ind-drag');
    const move = (ev: PointerEvent) => {
      const d = this.#g;
      if (!d || ev.pointerId !== d.id) return;
      if (!d.on) {
        const dx = ev.clientX - d.x0, dy = ev.clientY - d.y0;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
          // Vertical: the page scrolls instead. A caught page settles where it was heading.
          this.#g = null; off();
          if (d.caught) this.#settle(0); else if (this.nav) this.nav.classList.remove('ind-drag');
          return;
        }
        d.on = true; d.x0 = ev.clientX;
      }
      let x = d.from + ev.clientX - d.x0;
      const want = x === 0 ? this.#live : this.#neighbour(x), p = this.#live;
      if (want && (!p || p.tab !== want.tab)) this.#setPeek(want);
      if (!want && x !== 0) x = rubberband(x, this.#W());
      this.#sp.set(x);
      d.hist.push([ev.clientX, ev.timeStamp]);
      while (d.hist.length > 2 && ev.timeStamp - d.hist[0][1] > 100) d.hist.shift();
    };
    const up = (ev: PointerEvent) => {
      const d = this.#g;
      if (!d || ev.pointerId !== d.id) return;
      this.#g = null; off();
      if (!d.on && !d.caught) { if (this.nav) this.nav.classList.remove('ind-drag'); return; }
      if (d.on) {
        // The swipe must not also count as a tap on whatever it started over.
        const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener('click', eat, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
      }
      const [x1, t1] = d.hist[0], [x2, t2] = d.hist[d.hist.length - 1];
      // A finger that stopped before lifting has no speed, whatever its last moves had.
      this.#settle(ev.type === 'pointercancel' || t2 === t1 || ev.timeStamp - t2 > 60 ? 0 : ((x2 - x1) / (t2 - t1)) * 1000);
    };
    const off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };

  // The preview is placed the moment it mounts, so it never shows a frame over the page.
  peekAttach: Attachment<HTMLElement> = el => {
    this.#peekEl = el;
    this.#paint(this.#sp.value);
    return () => { if (this.#peekEl === el) this.#peekEl = null; };
  };
}
