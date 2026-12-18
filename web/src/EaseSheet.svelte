<!-- The watch half of "Keep it easy": checks what changes before the easier run goes on the watch. -->
<script lang="ts">
  import Bullets from './Bullets.svelte';
  import Icon from './Icon.svelte';
  import Link from './Link.svelte';
  import Note from './Note.svelte';
  import Pill from './Pill.svelte';
  import Sheet from './Sheet.svelte';
  import { closeEase, look, put } from './ease.svelte.ts';
  import { Linger } from './linger.svelte.ts';
  import { state } from './store.svelte.ts';

  const sheet = new Linger(() => state.ease);
</script>

{#if sheet.shown}
  {@const e = sheet.shown}
  {@const v = e.view}
  {@const working = e.step === 'writing'}
  <Sheet label="Ease today's run" open={sheet.open} onGone={sheet.gone} onClose={closeEase}>
    <div class="label"><Icon name="watch" size={16} />Garmin calendar · today</div>
    {#if e.step === 'reading'}
      <div role="status">
        <div class="sh-title">Checking what changes</div>
        <div class="ld" aria-hidden="true" style:height="32px"><i></i><i></i><i></i></div>
      </div>
    {/if}
    {#if (e.step === 'review' || e.step === 'writing') && v}
      <div class="sh-title">Ease today's run</div>
      <div class="swap">
        <div class="r"><span class="k">On watch</span><span class="v">{v.had_on_watch || 'Nothing yet'}</span></div>
        <div class="r"><span class="k">Instead</span><span class="v">{v.watch}</span></div>
        {#each v.plan as d (d.date)}<div class="r"><span class="k">Plan</span><span class="v">{d.was}<span class="to">→</span>{d.now}</span></div>{/each}
        {#if v.log}<div class="r"><span class="k">Log</span><span class="v">{v.log.change}</span></div>{/if}
      </div>
      {#if v.warnings.length > 0}<div class="heads"><span class="label">Heads up</span>{v.warnings.join(' ')}</div>{/if}
      <Pill icon="watch" disabled={working} onclick={put}>{working ? 'Sending…' : 'Put it on my watch'}</Pill>
      <Link disabled={working} onclick={closeEase}>Not now</Link>
    {/if}
    {#if e.step === 'failed'}
      <div class="sh-title">Didn't reach your watch</div>
      <Note icon="warn" err>{e.error}</Note>
      <Bullets items={['You can still run it easy from the steps on Now']} />
      <Pill ghost icon="retry" onclick={look}>Try once more</Pill>
      <Link onclick={closeEase}>Close</Link>
    {/if}
  </Sheet>
{/if}
