<!-- Week: what is still planned, the seven days, and the chosen day. -->
<script lang="ts">
  import AnalyzeLink from './AnalyzeLink.svelte';
  import Dot from './Dot.svelte';
  import DotBar from './DotBar.svelte';
  import Icon from './Icon.svelte';
  import Pill from './Pill.svelte';
  import SavedNote from './SavedNote.svelte';
  import { isDesk } from './desk.svelte.ts';
  import { add, day, failed, fmt, gap, getPlan, mi, mondayOf, openDay, openWeek, plannedMiles, plannedText, primaryFamily, runs, sessionsOn, short, startChange, state, today, week, weekKey } from './store.svelte.ts';
  import { SPORT_ICON } from './ui.ts';
  import type { Activity, Session } from './types.ts';

  const FAMILY_ICON: Record<string, string> = { run: 'run', strength: 'lift', swim: 'swim', bike: 'bike', mobility: 'mobility' };
  const SHORT: Record<string, string> = { run: 'RUN', strength: 'STR', swim: 'SWIM', bike: 'BIKE', mobility: 'MOB' };
  const NOUN: Record<string, [string, string]> = { run: ['run', 'runs'], strength: ['strength session', 'strength sessions'], swim: ['swim', 'swims'], bike: ['ride', 'rides'], mobility: ['mobility session', 'mobility sessions'] };
  // "2 runs and Strength: Posterior Chain"; past one of a kind, a count.
  function said(list: Session[]) {
    const by: Record<string, string[]> = {};
    list.forEach(s => { const f = primaryFamily(s.planned || '') || 'other'; (by[f] = by[f] || []).push(s.planned || ''); });
    const bits = Object.entries(by).map(([f, l]) => f === 'run' || l.length > 1 ? `${l.length} ${(NOUN[f] || ['session', 'sessions'])[l.length > 1 ? 1 : 0]}` : l[0]);
    return bits.join(', ').replace(/, ([^,]*)$/, ' and $1');
  }
  const finished = (s: Session) => s.status === 'done' || s.status === 'moved';

  function tag(list: Session[], date: string, now: string, desk: boolean) {
    if (!list.length) return desk ? (date >= now && plannedText(date)) || 'Rest' : (date >= now && plannedText(date)) ? '' : 'REST';
    const s = list[0], fam = primaryFamily(s.planned || '');
    // The laptop has room to name the session: "Easy 3mi", "Posterior Chain".
    if (desk) return (s.planned || '').replace(/^[^:—–]+[:—–]\s*/, '').replace(/\s*\(optional\)/i, '');
    return fam === 'run' && s.planned_mi ? s.planned_mi + ' MI' : SHORT[fam || ''] || '';
  }

  function status(list: Session[], extra: Activity[], date: string, now: string) {
    if (list.some(s => s.status === 'missed')) return 'miss';
    if ((list.length && list.every(finished)) || (!list.length && extra.length)) return 'done';
    if (date === now) return 'today';
    return list.length ? 'plan' : '';
  }
  const meta = (a: Activity) => [a.distance_mi && a.distance_mi + ' mi', a.avg_pace_per_mile && a.avg_pace_per_mile + '/mi', a.avg_hr && a.avg_hr + ' bpm', a.duration_min && Math.round(a.duration_min) + ' min'].filter(Boolean).join(' · ');

  const desk = $derived(isDesk());
  const monday = $derived(state.week), now = $derived(today()), here = $derived(mondayOf(now));
  const w = $derived(week(monday));
  const off = $derived(gap(here, monday) / 7);
  const race = $derived(getPlan()!.race);
  const name = $derived(off === 0 ? 'This week' : off === -1 ? 'Last week' : off === 1 ? 'Next week' : 'Week of ' + short(monday));
  const days = $derived([0, 1, 2, 3, 4, 5, 6].map(i => add(monday, i)));
  // On the laptop Now already shows today, so the week opens on the next planned day.
  const next = $derived(desk && !state.picked && state.day === now && days.find(d => d > now && sessionsOn(d).list.length));
  const chosen = $derived(next || (days.includes(state.day) ? state.day : days.includes(now) ? now : days[0]));
  const ahead = $derived(days.filter(d => d >= now).flatMap(d => sessionsOn(d).list.filter(s => s.status === 'to do')));
  const leftMi = $derived(mi(ahead.reduce((n, s) => n + (s.planned_mi || 0), 0)));
  const core = $derived(w && w.sessions.filter(s => !/\(optional\)/i.test(s.planned || '')).length);
  const ran = $derived(w ? mi(runs(w).reduce((n, a) => n + a.distance_mi, 0)) : 0), goal = $derived(w ? plannedMiles(monday, w) : 0);
  const loading = $derived(!w && monday < here);
</script>

{#snippet dayView(date: string)}
  {@const { list, extra } = sessionsOn(date)}
  {@const open = list.filter(s => s.status === 'to do' && date >= now)}
  {#snippet cards()}
    {#each list as s, i (i)}
      {@const fam = primaryFamily(s.planned || '')}
      {@const a = s.actual}
      <div class="card">
        <div class="label"><Icon name={FAMILY_ICON[fam || ''] || 'steps'} size={16} />{fmt(date, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')} · {s.status === 'to do' ? 'planned' : s.status}</div>
        <div class="big">{s.planned}</div>
        {#if a}<div class="meta">{meta(a)}</div>{/if}
        {#each s.flags || [] as f (f)}<div class="meta" style="color: var(--ink2); margin-top: 6px">{f.charAt(0).toUpperCase() + f.slice(1)}</div>{/each}
      </div>
      <AnalyzeLink run={a} planned={s.planned} planned_mi={s.planned_mi} {date} />
    {/each}
    {#each extra as a, i ('x' + i)}<div class="card"><div class="label"><Icon name={SPORT_ICON[a.sport || ''] || 'check'} size={16} />Not in the plan</div><div class="big">{a.name}</div></div><AnalyzeLink run={a} {date} />{/each}
    {#if !list.length && !extra.length}<div class="card"><div class="label">{fmt(date, { weekday: 'long' })}</div><div class="big">{(date >= now && plannedText(date)) || 'Rest'}</div></div>{/if}
  {/snippet}
  {#snippet move()}
    {#if open.length > 0}<Pill icon="move" ghost={desk} onclick={() => startChange(open[0].planned || '', date)}>Move or skip {fmt(date, { weekday: 'long' })}</Pill>{/if}
  {/snippet}
  <!-- On the laptop the day's card and its one action sit side by side. -->
  {#if desk}<div class="split"><div class="stack">{@render cards()}</div>{@render move()}</div>{:else}{@render cards()}{@render move()}{/if}
{/snippet}

<div class="scroll">
  {#if !desk}<SavedNote />{/if}
  <div class="weekhdr">
    <button type="button" class="chev" aria-label="Previous week" onclick={() => openWeek(add(monday, -7))}><Icon name="back" size={16} /></button>
    <div style:text-align="center"><div style:font-weight="600">{name}</div><div class="label">{short(monday)} – {fmt(add(monday, 6), { day: 'numeric' })}</div></div>
    <button type="button" class="chev" aria-label="Next week" disabled={!!race && monday >= race.monday} onclick={() => openWeek(add(monday, 7))}><Icon name="next" size={16} /></button>
  </div>
  {#if loading}
    <p class="foot" role="status">{failed[weekKey(monday)] ? "This week didn't load. Tap the date at the top to try again." : 'Loading the week…'}</p>
  {:else}
    {#if add(monday, 6) >= now && ahead.length > 0}
      <div><div class="label">Still planned</div><Dot size={72} text={leftMi ? leftMi + ' mi' : ahead.length + (ahead.length === 1 ? ' session' : ' sessions')} />
        <div style="font-size: 15px; margin-top: 6px">{said(ahead)}</div></div>
    {:else}
      <div><div class="label">{monday < here ? 'Ran' : 'Planned'}</div><Dot size={72} text={(monday < here ? ran : goal) + ' mi'} /></div>
    {/if}
    <div class="cal" role="group" aria-label="Days of the week">
      {#each days as date (date)}
        {@const { list, extra } = sessionsOn(date)}
        {@const st = status(list, extra, date, now)}
        <button type="button" class={'cd' + (date === chosen ? ' sel' : '') + (date === now ? ' today' : '')} aria-pressed={date === chosen} onclick={() => openDay(date)}
          aria-label={fmt(date, { weekday: 'long', month: 'long', day: 'numeric' }) + ': ' + (list.map(s => s.planned + ', ' + s.status).join('; ') || 'rest')}>
          <span class="label">{fmt(date, { weekday: 'narrow' })}</span><span class="n">{day(date).getDate()}</span>
          <span class={'st ' + st}></span><span class="a">{tag(list, date, now, desk)}</span>
        </button>
      {/each}
    </div>
    {@render dayView(chosen)}
    {#if w}
      <div class="bars">
        <div><div class="label" style="display: flex; justify-content: space-between"><span>Miles</span><span>{ran}/{goal || '–'}</span></div><DotBar on={goal ? Math.round(Math.min(1, ran / goal) * 12) : 0} label={`${ran} of ${goal} miles`} /></div>
        <div><div class="label" style="display: flex; justify-content: space-between"><span>Core</span><span>{w.core_done}/{core}</span></div><DotBar on={core ? Math.round(w.core_done / core * 12) : 0} label={`${w.core_done} of ${core} core sessions`} /></div>
      </div>
    {/if}
    {#if w && w.warning}<p class="foot">{w.warning}</p>{/if}
  {/if}
</div>
