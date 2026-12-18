<!-- Shown when recovery says easy and a run is still to do and not yet eased. -->
<script lang="ts">
  import Note from './Note.svelte';
  import Pill from './Pill.svelte';
  import { easedMiles, openEase } from './ease.svelte.ts';
  import type { Part, Today } from './types.ts';
  let { t, open }: { t: Today; open: Part[] } = $props();
  const run = $derived((t.recovery || {}).recommendation === 'easy'
    ? open.find(p => p.sport === 'running' && p.distance_mi && p.kind !== 'race' && !/\(eased\)/i.test(p.session)) : undefined);
</script>

{#if run && run.distance_mi && easedMiles(run.distance_mi) < run.distance_mi}
  {@const has = (t.garmin_calendar || [])[0]}
  {#if has}<Note icon="watch">Your watch still has {has}</Note>{/if}
  <Pill icon="watch" onclick={() => openEase({ session: run.session, date: t.date, reason: 'Recovery said easy' })}>
    Put {easedMiles(run.distance_mi)} mi easy on my watch
  </Pill>
{/if}
