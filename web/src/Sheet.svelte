<!-- A bottom sheet. It springs up from the bottom edge and leaves the same way;
     on a phone it can be dragged down to dismiss, with the flick's speed carried
     into the spring. Escape and the scrim close it; focus moves in and comes back.
     On a laptop it is a centred dialog that scales in from just under full size.
     `open` false sends it away; `onGone` runs once it has left. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount, untrack } from 'svelte';
  import { isDesk } from './desk.svelte.ts';
  import { project, reducedMotion, rubberband, spring } from './spring.ts';

  let { label, onClose, open = true, onGone, children }: { label: string; onClose: () => void; open?: boolean; onGone?: () => void; children: Snippet } = $props();

  let el: HTMLDivElement, scrim: HTMLDivElement, wrap: HTMLDivElement;
  const desk = isDesk(), slide = !desk && !reducedMotion();
  const height = () => (el ? el.offsetHeight : 600) + 24;

  // Slide: the value is the sheet's drop in px. Fade (laptop, reduced motion): 0 hidden to 1 shown.
  const paint = (x: number, moving: boolean) => {
    if (!el || !scrim) return;
    if (slide) {
      el.style.transform = `translate(-50%, ${x}px)`;
      scrim.style.opacity = String(Math.min(1, Math.max(0, 1 - x / height())));
    } else {
      el.style.opacity = String(Math.min(1, Math.max(0, x)));
      el.style.transform = desk && !reducedMotion() ? `translate(-50%, -50%) scale(${0.96 + 0.04 * x})` : desk ? 'translate(-50%, -50%)' : 'translateX(-50%)';
      scrim.style.opacity = String(Math.min(1, Math.max(0, x)));
    }
    if (wrap) wrap.toggleAttribute('data-moving', moving);
  };
  const sp = spring((x, m) => paint(x, m), { eps: slide ? 0.5 : 0.002 });
  const shown = slide ? 0 : 1, hidden = () => (slide ? height() : 0);

  // Placed hidden before the first frame, then sent in or away whenever `open` changes.
  let placed = false;
  $effect.pre(() => {
    const o = open;
    untrack(() => {
      if (!el) return;
      if (!placed) { sp.set(hidden()); placed = true; }
      wrap.style.pointerEvents = o ? '' : 'none';
      if (o) sp.to(shown, { damping: 1, response: slide ? 0.38 : 0.28 });
      else sp.to(hidden(), { damping: 1, response: slide ? 0.32 : 0.22 }, () => onGone && onGone());
    });
  });

  // A sheet that fits on screen drags from anywhere; one that scrolls drags by its top strip.
  let fits = $state(true);

  onMount(() => {
    if (!placed) { sp.set(hidden()); placed = true; wrap.style.pointerEvents = open ? '' : 'none'; if (open) sp.to(shown, { damping: 1, response: slide ? 0.38 : 0.28 }); }
    const back = document.activeElement as HTMLElement | null;
    const first = el.querySelector<HTMLElement>('button, input, [tabindex]');
    if (first) first.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) onClose(); };
    document.addEventListener('keydown', key);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { fits = el.scrollHeight <= el.clientHeight + 1; }) : null;
    if (ro) { ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); }
    return () => {
      document.removeEventListener('keydown', key);
      if (ro) ro.disconnect();
      sp.stop();
      if (back && back.focus) back.focus({ preventScroll: true });
    };
  });

  interface Drag { id: number; x0: number; y0: number; from: number; on: boolean; hist: [number, number][] }
  let drag: Drag | null = null;

  const down = (e: PointerEvent) => {
    if (!slide || !open || e.button > 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('.track, input, textarea, select')) return;
    if (!fits && !target.closest('.grab')) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: 0, on: false, hist: [[e.clientY, e.timeStamp]] };
    // Follow the pointer on the window, so a mouse that leaves the sheet before
    // the threshold still counts; touch is captured by the browser anyway.
    const off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    const end = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) { off(); up(ev); } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  const move = (e: PointerEvent) => {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy)) { drag = null; return; }
      // Past the 10px threshold: grab the sheet where it is now, even mid-animation.
      d.on = true; d.y0 = e.clientY; d.from = sp.value; sp.stop();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
    }
    const raw = d.from + e.clientY - d.y0;
    sp.set(raw < 0 ? rubberband(raw, height()) : raw);
    d.hist.push([e.clientY, e.timeStamp]);
    while (d.hist.length > 2 && e.timeStamp - d.hist[0][1] > 100) d.hist.shift();
  };
  const up = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (!d || !d.on || d.id !== e.pointerId) return;
    // The drag must not also count as a tap on whatever it started over.
    const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
    const [y1, t1] = d.hist[0], [y2, t2] = d.hist[d.hist.length - 1];
    // A finger that stopped before lifting has no speed, whatever its last moves had.
    const v = e.type === 'pointercancel' || t2 === t1 || e.timeStamp - t2 > 60 ? 0 : ((y2 - y1) / (t2 - t1)) * 1000;
    const x = sp.value, h = height();
    if (x + project(v) > h * 0.4) {
      sp.to(h, { damping: 1, response: 0.3, velocity: v });
      onClose();
      // A sheet that refuses to close (a write in flight) springs back.
      setTimeout(() => { if (open) sp.to(0, { damping: 0.8, response: 0.3 }); }, 0);
    } else sp.to(0, { damping: 0.8, response: 0.3, velocity: v });
  };
</script>

<div class="sheetwrap" bind:this={wrap}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="scrim" bind:this={scrim} onclick={() => open && onClose()}></div>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class={'sheet' + (slide && fits ? ' fits' : '')} role="dialog" aria-modal="true" aria-label={label} tabindex="-1" bind:this={el} onpointerdown={down}>
    <div class="grab" aria-hidden="true"><div class="handle"></div></div>
    {@render children()}
  </div>
</div>
