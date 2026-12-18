<!-- Move or skip one session: choose, check what changes, then save once. -->
<script lang="ts">
  import Link from './Link.svelte';
  import Note from './Note.svelte';
  import Pill from './Pill.svelte';
  import Sheet from './Sheet.svelte';
  import { indicator } from './indicator.ts';
  import { Linger } from './linger.svelte.ts';
  import { add, apply, canMove, day, fmt, mondayOf, preview, setChange, short, state, today } from './store.svelte.ts';

  const REASONS = ['Travel', 'Tired', 'Sore', 'Busy', 'Weather', 'Other'];
  const dayLabel = (d: string) => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');

  const sheet = new Linger(() => state.change);
  const close = () => { if (sheet.shown && sheet.shown.step !== 'writing') setChange(null); };
</script>

{#if sheet.shown}
  {@const c = sheet.shown}
  <Sheet label="Move or skip" open={sheet.open} onGone={sheet.gone} onClose={close}>
    {#if c.step === 'review' || c.step === 'writing'}
      {@const v = c.view!}
      {@const working = c.step === 'writing'}
      {@const moving = c.action === 'move'}
      {@const rows = [...v.plan.map(d => [dayLabel(d.date), d.was, d.now] as const), ['Garmin', null, v.garmin] as const, ...(v.log ? [['Log', null, v.log.change + (v.log.reason ? ' · ' + v.log.reason : '')] as const] : [])]}
      <div><div class="label">Check before saving</div><div class="sh-title" style:margin-top="4px">{moving ? `${c.session} to ${fmt(c.to!, { weekday: 'long' })}` : `Skip ${c.session}`}</div></div>
      <div class="swap">{#each rows as [k, was, now] (k)}<div class="r"><span class="k">{k}</span><span class="v">{#if was != null}{was}<span class="to">→</span>{/if}{now}</span></div>{/each}</div>
      {#if v.warnings.length > 0}<div class="heads"><span class="label">Heads up</span>{v.warnings.join(' ')}</div>{/if}
      {#if c.error}<Note icon="warn" err>{c.error}</Note>{/if}
      <Pill disabled={working} onclick={apply}>{working ? 'Saving…' : moving ? 'Move it' : 'Skip it'}</Pill>
      <Link disabled={working} onclick={() => setChange({ step: 'ask', error: null })}>Back</Link>
    {:else}
      {@const working = c.step === 'reading'}
      {@const moving = c.action === 'move'}
      {@const days = [0, 1, 2, 3, 4, 5, 6].map(i => add(mondayOf(c.date), i)).filter(d => d >= today() && d !== c.date)}
      {@const other = !!c.to && !days.includes(c.to)}
      <div><div class="label">{dayLabel(c.date)}</div><div class="sh-title" style:margin-top="4px">{c.session}</div></div>
      {#if canMove(c.date)}
        <div class="seg" role="group" aria-label="Move or skip" {@attach indicator(c.action)}>
          <span class="ind" aria-hidden="true"></span>
          {#each ['move', 'skip'] as const as a (a)}<button type="button" aria-pressed={c.action === a} disabled={working} onclick={() => setChange({ action: a, to: null, error: null })}>{a === 'move' ? 'Move' : 'Skip'}</button>{/each}
        </div>
      {/if}
      {#if moving}
        <div class="field"><span class="label">To</span>
          <div class="chips">
            {#each days as d (d)}<button type="button" class="chip" aria-pressed={c.to === d} disabled={working} onclick={() => setChange({ to: d, error: null })}>{fmt(d, { weekday: 'short' })} {day(d).getDate()}</button>{/each}
            <label class="chip" aria-pressed={other ? 'true' : 'false'} style={other ? 'background: var(--ink); color: var(--surface); border-color: var(--ink)' : undefined}>
              {other ? short(c.to!) : 'Another date'}
              <input type="date" class="sr" min={today()} value={c.to || ''} disabled={working} oninput={e => setChange({ to: e.currentTarget.value, error: null })} aria-label="Another date" />
            </label>
          </div>
        </div>
      {/if}
      <div class="field"><span class="label">Why · optional</span>
        <div class="chips">{#each REASONS as r (r)}<button type="button" class="chip" aria-pressed={c.reason === r} disabled={working} onclick={() => setChange({ reason: c.reason === r ? '' : r })}>{r}</button>{/each}</div>
      </div>
      {#if c.error}<Note icon="warn" err>{c.error}</Note>{/if}
      <Pill disabled={working || (moving && !c.to)} onclick={preview}>{working ? 'Checking…' : 'Show me the changes'}</Pill>
    {/if}
  </Sheet>
{/if}
