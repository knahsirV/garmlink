<!-- The line at the top of every screen: the live dot, the date and when the data
     last arrived. Tapping it reloads. App draws it once, above the tabs' pages, so
     it stays put while they swipe; the laptop puts it in its top bar. -->
<script lang="ts">
  import LevelPill from './LevelPill.svelte';
  import { fmt, load, state, today, updatedAt } from './store.svelte.ts';
  let { bare = false }: { bare?: boolean } = $props();

  // When the shown data last arrived from Garmlink: a time if it was today, the
  // date before that, so an old reading is never mistaken for a fresh one.
  const up = $derived.by(() => {
    const at = updatedAt();
    if (!at) return null;
    const d = new Date(at), local = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return local === today()
      ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '')
      : fmt(local, { month: 'short', day: 'numeric' });
  });
</script>

{#snippet when()}
  <button type="button" class="when" onclick={load} aria-label={state.busy ? 'Updating' : up ? `Updated ${up}. Refresh` : 'Refresh'}>
    <span class="live"></span><span class="label">{fmt(today(), { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')}{state.busy ? ' · updating' : up ? ' · updated ' + up : ''}</span>
  </button>
{/snippet}

{#if bare}{@render when()}{:else}<div class="hdr">{@render when()}<LevelPill /></div>{/if}
