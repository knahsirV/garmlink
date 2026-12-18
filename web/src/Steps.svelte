<script lang="ts">
  import { parseStep } from './ui.ts';
  import type { Step } from './types.ts';
  let { steps, tight = false }: { steps?: (string | Step)[] | null; tight?: boolean } = $props();
</script>

{#if steps && steps.length}
  <ol class={'steps' + (tight || steps.length > 4 ? ' tight' : '')}>
    {#each steps as s, i (i)}
      {@const st = typeof s === 'string' ? parseStep(s) : s}
      <li class="s">
        <span class="n">{i + 1}</span><span class="x">{st.name}</span><span class="r">{st.amount || ''}</span>
        {#if st.note}<span class="d">{st.note}</span>{/if}
      </li>
    {/each}
  </ol>
{/if}
