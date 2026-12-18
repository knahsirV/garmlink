<script lang="ts">
  import Dot from './Dot.svelte';
  let { label, value, change, history }: { label: string; value: string | number; change?: string | (string | null | false | undefined)[] | null; history?: number[] } = $props();
  const lines = $derived(([] as (string | null | false | undefined)[]).concat(change || []).filter((c): c is string => !!c));
  // Up to eight columns of dots, scaled so the tallest is five.
  const top = $derived(history ? Math.max(...history, 1) : 1);
</script>

<div class="tile">
  <span class="label">{label}</span>
  <Dot text={value} />
  {#each lines as c (c)}<span class="ch">{c}</span>{/each}
  {#if history && history.length > 1}
    <div class="hist" aria-hidden="true">
      {#each history as v, j (j)}<b class={j === history.length - 1 ? 'last' : ''}>{#each { length: Math.max(v > 0 ? 1 : 0, Math.round(v / top * 5)) }, k (k)}<i></i>{/each}</b>{/each}
    </div>
  {/if}
</div>
