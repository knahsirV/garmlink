<!-- A row of ten dots under a phrase. Drag or tap along it, or use the arrow keys. -->
<script lang="ts">
  import { WORDS } from './checkin.svelte.ts';
  let { level, disabled = false, onSet }: { level: number | null; disabled?: boolean; onSet: (n: number) => void } = $props();
  let track: HTMLDivElement;

  // Each detent gets a tick where the device can give one, on the same frame the thumb moves.
  const choose = (n: number) => { if (n === level) return; try { if (navigator.vibrate) navigator.vibrate(4); } catch (e) { /* no vibration here */ } onSet(n); };
  const at = (e: PointerEvent) => {
    const r = track.getBoundingClientRect(), f = (e.clientX - r.left - 14) / Math.max(1, r.width - 28);
    choose(Math.min(10, Math.max(1, Math.round(f * 9) + 1)));
  };
  const key = (e: KeyboardEvent) => {
    const to = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<string, number>)[e.key];
    if (to) choose(Math.min(10, Math.max(1, (level || (to > 0 ? 0 : 2)) + to)));
    else if (e.key === 'Home') choose(1);
    else if (e.key === 'End') choose(10);
    else return;
    e.preventDefault();
  };
</script>

<div class="slider" role="slider" tabindex={disabled ? -1 : 0} aria-label="How bad" aria-valuemin={1} aria-valuemax={10}
  aria-valuenow={level || undefined} aria-valuetext={level ? WORDS[level] : 'Not set'} aria-disabled={disabled || undefined} onkeydown={disabled ? undefined : key}>
  <span class="now">{level ? WORDS[level] : 'Slide to how it feels'}</span>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="track" bind:this={track} style:touch-action="none" style:cursor={disabled ? 'default' : 'pointer'}
    onpointerdown={disabled ? undefined : e => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }}
    onpointermove={disabled ? undefined : e => { if (e.buttons) at(e); }}>
    {#each { length: 10 }, k (k)}<i class={level && k < level ? 'on' : ''}></i>{/each}
    {#if level}<span class="thumb" style:left={`calc(14px + (100% - 28px) * ${(level - 1) / 9})`}></span>{/if}
  </div>
  <div class="ends"><span>{WORDS[1]}</span><span>{WORDS[10]}</span></div>
</div>
