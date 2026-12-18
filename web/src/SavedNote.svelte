<!-- After a save: what happened, and anything left to do by hand. -->
<script lang="ts">
  import Bullets from './Bullets.svelte';
  import Icon from './Icon.svelte';
  import { set, state } from './store.svelte.ts';
</script>

{#if state.note}
  {@const n = state.note}
  <div class="foul" role="status">
    <div class="t"><span class={n.lines.length ? 'live' : 'done-dot'}></span>{n.title}
      <button type="button" class="close" aria-label="Dismiss" onclick={() => set({ note: null })}><Icon name="x" size={16} /></button></div>
    {#if n.lines.length}<Bullets items={n.lines} />{:else if !n.plain}<Bullets items={['The plan and its log are updated, and Garmin with them if the workout was there']} />{/if}
  </div>
{/if}
