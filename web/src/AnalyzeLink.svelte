<!-- The link on a finished run. Shown only when the page can reach Claude. -->
<script lang="ts">
  import Link from './Link.svelte';
  import { openAnalysis } from './analysis.svelte.ts';
  import { state } from './store.svelte.ts';
  import type { Activity } from './types.ts';
  let { run, planned, planned_mi, date }: { run?: Activity | null; planned?: string; planned_mi?: number; date: string } = $props();
</script>

{#if state.canAsk && run && run.sport === 'running' && run.activity_id}
  <Link icon="inspect" onclick={() => openAnalysis({ run, planned, planned_mi, date })}>Analyze this run</Link>
{/if}
