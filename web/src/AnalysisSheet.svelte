<!-- The "This run" sheet: Planned, Did and Felt from Garmlink, then Claude's read. -->
<script lang="ts">
  import Bullets from './Bullets.svelte';
  import Icon from './Icon.svelte';
  import Link from './Link.svelte';
  import Note from './Note.svelte';
  import Pill from './Pill.svelte';
  import Sheet from './Sheet.svelte';
  import { ask, closeAnalysis, did, felt, respond, runLabel } from './analysis.svelte.ts';
  import { Linger } from './linger.svelte.ts';
  import { state } from './store.svelte.ts';

  const sheet = new Linger(() => state.analysis);
</script>

{#if sheet.shown}
  {@const a = sheet.shown}
  {@const r = a.result}
  {@const rows = [['Planned', a.planned ? a.planned + (a.planned_mi && !/\dmi|\d mi/.test(a.planned) ? ' · ' + a.planned_mi + ' mi' : '') : 'Not in the plan'], ['Did', did(a.run)], ['Felt', felt(a.run) || (a.step === 'reading' ? '…' : 'No answer on the watch')], ...(r && r.against ? [['Against', r.against]] : [])]}
  <Sheet label="This run" open={sheet.open} onGone={sheet.gone} onClose={closeAnalysis}>
    <div class="topbar">
      <span class="sh-title" style="display: flex; align-items: center; gap: 8px"><Icon name="inspect" size={20} />This run</span>
      <button type="button" class="close" aria-label="Close" onclick={closeAnalysis}><Icon name="x" size={16} /></button>
    </div>
    <span class="ctx"><Icon name="run" size={14} />{runLabel(a.run, a.date)} · from Garmin</span>
    <div class="swap">{#each rows as [k, v] (k)}<div class="r"><span class="k">{k}</span><span class="v">{v}</span></div>{/each}</div>
    {#if a.step === 'reading' || a.step === 'asking'}
      <div role="status">
        <div class="ld" aria-hidden="true" style="margin-top: 0; height: 32px"><i></i><i></i><i></i></div>
        <div class="foot" style:text-align="left">{a.step === 'reading' ? 'Reading the run and the ones before it from Garmin' : 'Claude is looking at this run'}</div>
      </div>
    {/if}
    {#if a.step === 'failed'}
      <Note icon="warn" err>{a.error}</Note>
      {#if state.canAsk && a.data}<Pill ghost icon="retry" onclick={ask}>Try again</Pill>{/if}
      <Link onclick={closeAnalysis}>Close</Link>
    {/if}
    {#if a.step === 'shown' && r}
      <Bullets items={r.findings} />
      <div class="answer" style="font-size: 14px; color: var(--ink2)">{r.interpretation}</div>
      {#if r.suggestion && !a.responded && a.saveError}<div class="heads"><span class="label">Suggestion</span>{r.suggestion}</div>{/if}
      {#if r.suggestion && !a.responded && !a.saveError}
        <Pill disabled={!a.id} onclick={() => respond('accepted')}>{r.suggestion}</Pill>
        <Link disabled={!a.id} onclick={() => respond('dismissed')}>Not this time</Link>
      {/if}
      {#if a.responded === 'accepted'}<Note icon="check">Noted. Make the change with Move or skip, or ask Claude in chat.</Note>{/if}
      {#if a.responded === 'dismissed'}<Note icon="check">Noted. The next analysis will know you passed on this.</Note>{/if}
      {#if a.saveError}<p class="foot" style:text-align="left">{a.saveError}</p>{/if}
      {#if !r.suggestion || a.responded || a.saveError}<Link onclick={closeAnalysis}>Close</Link>{/if}
    {/if}
  </Sheet>
{/if}
