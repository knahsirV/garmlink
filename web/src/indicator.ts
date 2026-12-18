// The ink pill under the selected tab or segment. It slides from the last choice
// to the new one rather than blinking between them; a CSS transition retargets
// from where it is, so quick taps never jump. Put <span class="ind"></span> first
// in the container and attach `indicator(selectedKey)`: a new key places it again.
import type { Attachment } from 'svelte/attachments';

export function indicator(key: unknown): Attachment<HTMLElement> {
  void key;
  return el => {
    const place = () => {
      const b = el.querySelector<HTMLElement>('[aria-selected=true],[aria-pressed=true]'), i = el.querySelector<HTMLElement>(':scope > .ind');
      if (!i) return;
      i.style.opacity = b ? '1' : '0';
      if (!b) return;
      i.style.width = b.offsetWidth + 'px'; i.style.height = b.offsetHeight + 'px';
      i.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`;
    };
    place();
    const f = requestAnimationFrame(() => el.classList.add('ind-ready'));
    // The buttons too: they widen when the fonts arrive, without the bar changing size.
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
    if (ro) { ro.observe(el); el.querySelectorAll('button').forEach(b => ro.observe(b)); }
    return () => { cancelAnimationFrame(f); if (ro) ro.disconnect(); };
  };
}
