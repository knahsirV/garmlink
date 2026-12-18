<!-- One update at the top of Now. Tapping it files it on Stats and shows the next. -->
<script lang="ts">
  import Bullets from './Bullets.svelte';
  import Icon from './Icon.svelte';
  import { dismiss, shown, signed, updates, weekday } from './game.svelte.ts';
  import { show, val } from './store.svelte.ts';
  const list = $derived(updates());
</script>

{#if list.length}
  {@const e = list[0]}
  {@const more = list.length - 1}
  {#if e.kind === 'foul'}
    {@const bonus = val('game')!.recent.find(b => b.kind === 'bonus' && b.date === e.date)}
    <div class="foul" role="status">
      <div class="t"><span class="live"></span><span>Foul · bonus void, <span class="xpg">{signed(e.xp)} XP</span></span>
        <button type="button" class="close" aria-label="Dismiss" onclick={() => dismiss(e)}><Icon name="x" size={16} /></button></div>
      <Bullets items={[e.text.replace(/^Foul: /, '') + ' on ' + weekday(e.date), ...(e.evidence || []), ...(bonus ? [`The +${bonus.voided} XP bonus is void`] : [])]} />
    </div>
  {:else}
    {@const sub = e.status === 'pending' ? `pending · clears ${weekday(e.clears!)} if recovery holds`
      : e.kind === 'bonus' && e.status === 'cleared' ? 'Bonus cleared: recovery held' : null}
    <button type="button" class="update" onclick={() => { dismiss(e); show('Stats'); }} style="text-align: left; width: 100%">
      <span class="live"></span>
      <div>
        <div class="t"><span class="xpg">+{shown(e)} XP</span> · {e.kind === 'bonus' ? 'Beyond the call: ' + e.text : e.text.replace(/^Milestone: /, 'Milestone · ')}</div>
        {#if sub}<div class="s">{sub}</div>{/if}
      </div>
      {#if more > 0}<span class="more">{more} MORE</span>{/if}
    </button>
  {/if}
{/if}
