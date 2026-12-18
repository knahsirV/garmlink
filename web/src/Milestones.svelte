<!-- A phase's milestones, under it on the roadmap. -->
<script lang="ts">
  import { game } from './game.svelte.ts';
  let { phase, now }: { phase: string; now: boolean } = $props();
  const g = $derived(game());
  const list = $derived(g ? g.milestones.filter(m => m.phase === phase && !m.dropped) : []);
</script>

{#if g && list.length && (now || !list.every(m => m.status === 'locked'))}
  {@const run = g.records.run_mi}
  <li class="sub-ms">
    {#each list as m (m.milestone)}
      <span>
        <span class={'st ' + (m.status === 'earned' ? 'done' : 'plan')}></span>
        {m.milestone}
        {m.status === 'next' && /long(est)? run/i.test(m.measure) && run ? ` · ${run.value} now` : ''}
        {#if m.status === 'next'}<span class="xpg">+{g.rules.milestone}</span>{/if}
      </span>
    {/each}
  </li>
{/if}
