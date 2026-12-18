<!-- The pain check-in sheet: any pain, where, which side, and how bad in words. -->
<script lang="ts">
  import Bullets from './Bullets.svelte';
  import CheckinXp from './CheckinXp.svelte';
  import HowBad from './HowBad.svelte';
  import Link from './Link.svelte';
  import Note from './Note.svelte';
  import Pill from './Pill.svelte';
  import Sheet from './Sheet.svelte';
  import { PAIN_EASY, PAIN_REST, PLACES, SIDES, change, closeCheckin, logIt, ready, sameSpot } from './checkin.svelte.ts';
  import { pendingToday } from './game.svelte.ts';
  import { Linger } from './linger.svelte.ts';
  import { state, val } from './store.svelte.ts';
  import { cap } from './ui.ts';

  const sheet = new Linger(() => state.checkin);
</script>

{#if sheet.shown}
  {@const c = sheet.shown}
  {@const working = c.step === 'writing'}
  <Sheet label="Pain check-in" open={sheet.open} onGone={sheet.gone} onClose={closeCheckin}>
    <div><div class="label">{c.about}</div><div class="sh-title" style:margin-top="4px">{c.moment === 'morning' ? 'How it feels this morning' : 'How it felt'}</div></div>
    {#if c.watch}<Note icon="watch">On your watch: {c.watch}</Note>{/if}
    <div class="field"><span class="label">Any pain?</span>
      <div class="chips" role="group" aria-label="Any pain?">
        {#each [[false, 'None'], [true, 'Yes']] as const as [v, l] (l)}<button type="button" class="chip" aria-pressed={c.pain === v} disabled={working} onclick={() => change({ pain: v })}>{l}</button>{/each}
      </div>
    </div>
    {#if c.pain}
      <div class="field"><span class="label">Where</span>
        <div class="chips" role="group" aria-label="Where">
          {#each PLACES as p (p)}<button type="button" class="chip" aria-pressed={c.where === p} disabled={working} onclick={() => change({ where: p })}>{cap(p)}</button>{/each}
        </div>
        <div class="chips" role="group" aria-label="Which side">
          {#each SIDES as s (s)}<button type="button" class="chip" aria-pressed={c.side === s} disabled={working} onclick={() => change({ side: c.side === s ? null : s })}>{cap(s)}</button>{/each}
        </div>
      </div>
      <div class="field"><span class="label">How bad</span><HowBad level={c.level} disabled={working} onSet={level => change({ level })} /></div>
      <!-- What a report this bad will do, said before it is sent. -->
      {@const t = val('today')}
      {@const bad = (c.level || 0) >= PAIN_EASY}
      {@const twice = !!t && sameSpot(t, c)}
      {#if bad || twice}
        <div class="heads"><span class="label">{bad ? 'At this level or worse' : 'Same spot as yesterday'}</span>
          <Bullets items={[`${c.moment === 'morning' ? "Today's call" : "Tomorrow's call"} turns ${(c.level || 0) >= PAIN_REST ? 'rest' : 'easy'}`, ...(bad && c.moment === 'after' ? pendingToday().flatMap(p => [`Today's +${p.xp} XP bonus becomes a foul`, 'Same cost as if the data caught it']) : [])]} />
        </div>
      {/if}
    {/if}
    {#if c.noting}
      <div class="field"><label class="label" for="checkin-note">Note</label>
        <textarea id="checkin-note" class="notefield" rows={3} maxlength={300} disabled={working} value={c.note} oninput={e => change({ note: e.currentTarget.value })}></textarea></div>
    {:else}
      <Link disabled={working} onclick={() => change({ noting: true })}>Add a note</Link>
    {/if}
    {#if c.error}<Note icon="warn" err>{c.error}</Note>{/if}
    <Pill icon="check" disabled={working || !ready(c)} onclick={logIt}>{#if working}Saving…{:else}Log it<CheckinXp />{/if}</Pill>
  </Sheet>
{/if}
