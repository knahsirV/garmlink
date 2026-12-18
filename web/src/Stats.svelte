<!-- Stats: the athlete's numbers as tiles, and the road to the Ironman.
     The level and XP join this screen with the game layer. -->
<script lang="ts">
  import { findTable, tableRows } from '../plan-lib/plan.ts';
  import { tableHeaders } from '../plan-lib/markdown.ts';
  import LevelRing from './LevelRing.svelte';
  import Milestones from './Milestones.svelte';
  import Tile from './Tile.svelte';
  import { game } from './game.svelte.ts';
  import { estimate, nextRace, raceMiles, time } from './race.ts';
  import { PROGRESS, failed, fmt, gap, getPlan, mi, today, val } from './store.svelte.ts';
  import type { Capability, Fitness, Volume } from './types.ts';

  const v = $derived(val('volume')), f = $derived(val('fitness')), c = $derived(f && f.capability);
  const missing = $derived(PROGRESS.filter(k => !val(k)));

  // The Long-Term Roadmap table, bound by its column names like the plan's other tables.
  const road = $derived.by(() => {
    const plan = getPlan(), table = plan && findTable(plan.tokens, ['phase', 'target', 'timing']);
    if (!table) return null;
    const h = tableHeaders(table);
    return tableRows(table).map(r => ({ name: r.cells[h.indexOf('phase')], when: r.cells[h.indexOf('target')] + ' ' + r.cells[h.indexOf('timing')] }));
  });
  // Milestones the plan no longer has: earned stays earned.
  const dropped = $derived.by(() => { const g = game(); return g ? g.milestones.filter(m => m.dropped) : []; });
</script>

{#snippet miles(v: Volume)}
  {@const rv = v.running_volume}
  {@const partial = rv.partial_weeks_not_in_mean || []}
  {@const full = Object.entries(rv.by_week).filter(([k]) => !partial.includes(k)).map(([, n]) => n).slice(-8)}
  {#if !full.length}<Tile label="Miles / wk" value="–" change="no full weeks yet" />
  {:else}
    {@const last = full[full.length - 1]}
    {@const before = full.length > 4 ? full[full.length - 5] : null}
    {@const d = before == null ? null : mi(last - before)}
    <Tile label="Miles / wk" value={mi(last)} change={d == null ? `average ${rv.mean_miles_per_week}` : `${d >= 0 ? '+' : ''}${d} on 4 weeks ago`} history={full} />
  {/if}
{/snippet}

<!-- The longest run of the last 30 days, which sets the next one, and the
     longest since Garmin's data starts, from the game's records. -->
{#snippet longRun(f: Fitness)}
  {@const g = game()}
  {@const best = g && g.records.run_mi}
  <Tile label={`Long run · ${f.days} days`} value={f.longest_mi ? f.longest_mi : '–'}
    change={[best && (best.value > (f.longest_mi || 0) ? `Best ${mi(best.value)} mi · ${fmt(best.date, { month: 'short', day: 'numeric' })}` : 'Your best yet'),
      f.next_session_ceiling_mi ? `next up to ${mi(f.next_session_ceiling_mi)} mi` : null]} />
{/snippet}

<!-- Garmin's race predictions are modelled from VO2max: never a time that was run. -->
{#snippet raceTile(c: Capability)}
  {@const plan = getPlan()}
  {@const now = today()}
  {@const race = plan && nextRace(plan, now)}
  {@const est = race && estimate(c, raceMiles(race.name, race.miles))}
  {#if !race || !est}<Tile label="5K · estimate" value={time(c.predicted_5k)} change={c.predicted_10k ? `10K est. ${time(c.predicted_10k)}` : "Garmin's prediction"} />
  {:else}
    {@const days = gap(now, race.date)}
    <Tile label={race.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()} value={est.time}
      change={[`Estimate · ${fmt(race.date, { month: 'short', day: 'numeric' })}`, days === 0 ? 'Race day' : days === 1 ? 'Tomorrow' : `In ${days} days`, est.from && `Scaled from your ${est.from}`]} />
  {/if}
{/snippet}

<div class="scroll">
  <LevelRing />
  <div class="tiles">
    {#if v}{@render miles(v)}{/if}
    {#if f}{@render longRun(f)}{/if}
    {#if c}<Tile label="VO2max" value={c.vo2max || '–'} change="running" />{/if}
    {#if c}{@render raceTile(c)}{/if}
  </div>
  {#if missing.length > 0}<p class="foot" role="status">{missing.some(k => failed[k]) ? "Some stats didn't load. Tap the date at the top to try again." : 'Loading stats from Garmin…'}</p>{/if}
  {#if road}
    <div class="label">Road to the Ironman</div>
    <ol class="road">
      {#each road as r, i (r.name)}
        {@const year = (r.when.match(/\b20\d\d\b/g) || []).pop()}
        <li class={['leg', i === 0 && 'now first', i === road.length - 1 && 'last'].filter(Boolean).join(' ')}><span class="pt"></span><span class="nm">{r.name}</span><span class="yr">{i === 0 ? 'NOW' : year || ''}</span></li>
        <Milestones phase={r.name} now={i === 0} />
      {/each}
    </ol>
  {/if}
  {#if dropped.length}<p class="foot">Earned, no longer on the path: {dropped.map(m => m.milestone).join(', ')}</p>{/if}
</div>
