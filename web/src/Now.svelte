<!-- Now: today's call, the session with its steps, and what to do next. -->
<script lang="ts">
  import AnalyzeLink from './AnalyzeLink.svelte';
  import Bullets from './Bullets.svelte';
  import CheckinXp from './CheckinXp.svelte';
  import Dot from './Dot.svelte';
  import EaseButton from './EaseButton.svelte';
  import GameUpdate from './GameUpdate.svelte';
  import Icon from './Icon.svelte';
  import Link from './Link.svelte';
  import Note from './Note.svelte';
  import Pill from './Pill.svelte';
  import SavedNote from './SavedNote.svelte';
  import Steps from './Steps.svelte';
  import { logged, openCheckin } from './checkin.svelte.ts';
  import { add, fmt, load, startChange, state, today, val } from './store.svelte.ts';
  import { SPORT_ICON, cap } from './ui.ts';
  import type { Activity, Part, Recovery, Today } from './types.ts';

  const CALL: Record<string, string> = { normal: 'As planned', easy: 'Keep it easy', rest: 'Rest', unknown: 'As planned' };
  const strip = (s: string) => String(s).replace(/^(strength|run|swim|bike|ride|mobility)\s*[:—-]\s*/i, '');
  const facts = (a: Activity) => [a.distance_mi && a.distance_mi + ' mi', a.avg_pace_per_mile && a.avg_pace_per_mile + '/mi', a.avg_hr && Math.round(a.avg_hr) + ' bpm', a.duration_min && Math.round(a.duration_min) + ' min'].filter(Boolean).join(' · ');
  const dayLabel = (d: string) => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');
  const watchSaid = (a: Activity) => a.feel ? cap(a.feel) + ' feel' + (a.effort_label ? ' · ' + cap(a.effort_label) + ' effort' : '') : null;

  const t = $derived(val('today'));
  const live = $derived(!!t && t.date === today());

  // The last thing finished today, for "Log how it felt".
  const lastDone = (t: Today): Activity | null => { const last = t.done_today[t.done_today.length - 1]; return last ? (last.actual || last) : null; };
  const openAfter = (a: Activity) => openCheckin({ moment: 'after', about: [dayLabel(today()), facts(a) || a.name].filter(Boolean).join(' · '), activity_id: a.activity_id || a.id, watch: watchSaid(a) });
  // What was done yesterday, for the morning check-in.
  const yesterday = (t: Today): string[] => {
    const y = add(today(), -1), d = t.last_3_days!;
    return [...d.sessions.filter(s => s.date === y && s.status === 'done').map(s => s.planned || ''), ...d.unplanned.filter(u => u.date === y).map(u => u.name || '')];
  };
</script>

<!-- After today's session: log how it felt, or say it is logged. `primary` on Done. -->
{#snippet afterCheckin(t: Today, primary: boolean)}
  {@const a = t.checkins ? lastDone(t) : null}
  {#if a}
    {#if logged(t, today(), 'after').length}<Note icon="check">Pain check-in logged</Note>
    {:else if primary}<Pill icon="check" onclick={() => openAfter(a)}>Log how it felt<CheckinXp /></Pill>
    {:else}<Link icon="check" onclick={() => openAfter(a)}>Log how it felt</Link>{/if}
  {/if}
{/snippet}

<!-- The morning after a session: ask again, once. -->
{#snippet morningCheckin(t: Today)}
  {#if t.checkins && t.last_3_days && !t.done_today.length}
    {@const did = yesterday(t)}
    {@const y = add(today(), -1)}
    {#if did.length}
      {#if logged(t, today(), 'morning').length}<Note icon="check">Morning check-in logged</Note>
      {:else}<Link icon="check" onclick={() => openCheckin({ moment: 'morning', about: `This morning · after ${fmt(y, { weekday: 'long' })}'s ${strip(did[0])}` })}>Any pain from {fmt(y, { weekday: 'long' })}?</Link>{/if}
    {/if}
  {/if}
{/snippet}

<!-- Why the call is what it is: last night's sleep and HRV against the usual. -->
{#snippet why(r: Recovery)}
  {@const n = r.sleep && r.sleep.last_night}
  {@const h = r.hrv}
  {#if !n}
    <div class="why"><span><Icon name="moon" size={16} />No sleep recorded last night</span>
      <span class="u">{h && h.last_night_avg != null ? 'going on HRV and the last few nights' : 'so this is the plan alone'}</span></div>
  {:else}
    {@const range = h && h.balanced_range}
    {@const sleepLow = n.hours < 7}
    {@const hrvOff = !!h && h.last_night_avg != null && !!range && (h.last_night_avg < range[0] || h.last_night_avg > range[1])}
    <div class="why">
      <span><Icon name="moon" size={16} />Sleep {n.hours} h</span>
      {#if h && h.last_night_avg != null}<span><Icon name="heart" size={16} />HRV {h.last_night_avg}</span>{/if}
      <span class="u">{sleepLow && hrvOff ? 'both under your usual' : sleepLow ? 'sleep under 7 h' : hrvOff ? 'HRV outside your usual' : 'both in your usual'}</span>
    </div>
  {/if}
{/snippet}

{#snippet session(part: Part)}
  {@const time = (part.summary || '').match(/^\s*([\d–-]+\s*min)/i)}
  <div class="card">
    <div class="label"><Icon name={SPORT_ICON[part.sport || ''] || 'steps'} size={16} />{[cap(part.sport || 'session'), time && time[1].replace(/(\d)min/, '$1 min')].filter(Boolean).join(' · ')}</div>
    <div class="big">{strip(part.session)}</div>
    <Steps steps={part.steps} />
  </div>
{/snippet}

{#snippet done(t: Today)}
  <div class="callwrap"><div class="label">Today</div><Dot class="call" size={56} text="Done" /></div>
  {#each t.done_today as s, i (i)}
    {@const a = s.actual || s}
    <div class="card">
      <div class="label"><Icon name={SPORT_ICON[a.sport || ''] || 'check'} size={16} />{s.planned ? strip(s.planned) : a.name}</div>
      <div class="big">{facts(a) || a.name}</div>
      {#if a.feel}<div class="note" style:margin-top="10px"><Icon name="watch" size={18} /><span>On your watch: {watchSaid(a)}</span></div>{/if}
      <Bullets items={(s.flags || []).map(cap)} warn />
    </div>
    <AnalyzeLink run={s.actual || s} planned={s.planned} planned_mi={s.planned_mi} date={today()} />
  {/each}
  {@render afterCheckin(t, true)}
{/snippet}

{#snippet loading()}
  <div class="callwrap"><div class="label">Today's call</div>
    <div class="ld" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="why"><span class="u" role="status"><Icon name="wait" size={16} />Reading last night's sleep and HRV</span></div>
  </div>
  <div class="card skel" aria-hidden="true">
    <span class="sk" style="width: 96px; height: 12px"></span><span class="sk" style="width: 150px; height: 22px"></span>
    <span class="sk" style="width: 100%; height: 12px"></span><span class="sk" style="width: 85%; height: 12px"></span><span class="sk" style="width: 70%; height: 12px"></span>
  </div>
  <p class="foot">The first load can take up to a minute while Garmlink starts.</p>
{/snippet}

{#snippet noData()}
  <div class="callwrap"><div class="label">Today's call</div><Dot class="call" text="No data" />
    <div class="why"><span class="u"><Icon name="unlinked" size={16} />{state.msg}</span></div></div>
  <Bullets items={["Your watch still has today's planned workout: start it there as usual", 'Nothing was changed or sent']} />
  <Pill icon="retry" onclick={load}>Try again</Pill>
{/snippet}

{#if !t || !live}
  <div class="scroll">{#if state.msg && !state.busy}{@render noData()}{:else}{@render loading()}{/if}</div>
{:else}
  {@const parts = (t.planned && t.planned.parts) || []}
  {@const r = t.recovery || {}}
  {@const isDone = t.done_today && t.done_today.length > 0 && parts.every(p => t.done_today.some(d => d.planned === p.session))}
  {@const resting = !parts.length || parts.every(p => !p.sport || /^rest\b/i.test(p.session))}
  {@const heading = resting ? 'Rest' : CALL[r.recommendation || ''] || 'As planned'}
  {@const open = parts.filter(p => !t.done_today.some(d => d.planned === p.session))}
  {@const easing = r.recommendation === 'easy' || r.recommendation === 'rest'}
  <div class="scroll">
    <SavedNote />
    <GameUpdate />
    {#if state.msg}<Note icon="warn" err>{state.msg}</Note>{/if}
    {#if isDone}{@render done(t)}{:else}
      <div class="callwrap">
        <div class="label">Today's call</div>
        <Dot class="call" size={`min(62px, calc((100vw - 40px) / ${(heading.length * 0.64).toFixed(2)}))`} text={heading} />
        {@render why(r)}
      </div>
      {#if easing && !resting}<Bullets items={r.reasons} />{/if}
      {#each open as p (p.session)}{@render session(p)}{/each}
      {#each t.done_today.filter(d => (d.actual || d).sport === 'running') as d, i ('a' + i)}<AnalyzeLink run={d.actual || d} planned={d.planned} planned_mi={d.planned_mi} date={today()} />{/each}
      {#if t.done_today.length > 0}{@render afterCheckin(t, false)}{/if}
      {@render morningCheckin(t)}
      {#each t.conflicts as c (c)}<Note icon="warn" err>{c}</Note>{/each}
      <EaseButton {t} {open} />
      {#if !resting && !t.conflicts.length && t.garmin_calendar && t.garmin_calendar.length > 0 && !(r.recommendation === 'easy' && open.some(p => p.sport === 'running'))}<Note icon="watch">On your watch · sync, then start it there</Note>{/if}
      {#if !resting && open.length > 0}<Link icon="move" onclick={() => startChange(open[0].session, today())}>Move or skip</Link>{/if}
    {/if}
    {#if t.tomorrow}<p class="foot">Tomorrow: {t.tomorrow}</p>{/if}
  </div>
{/if}
