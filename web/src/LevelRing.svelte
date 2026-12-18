<!-- Stats' header: the level, the XP to the next one, and where this week's came from. -->
<script lang="ts">
  import Ring from './Ring.svelte';
  import { game, id, signed, weekday } from './game.svelte.ts';
  import { state, val } from './store.svelte.ts';

  const SOURCES: Record<string, string> = { followed: 'calls followed', checkin: 'check-ins', bonus: 'bonuses', foul: 'fouls', record: 'records', milestone: 'milestones' };
  const g = $derived(game());
</script>

{#if !g}
  {@const p = val('game')}
  <div class="levelring">
    <div class="ring"><Ring lit={0} /><span class="dot">…</span></div>
    <div><div class="label">Level</div><div class="lvl-to">{state.counting || (p && !p.caught_up) ? 'Updating…' : 'Not available'}</div>
      <div class="lvl-sub" role="status">{p && !p.caught_up ? `Counting your training · ${p.weeks_counted} of ${p.weeks_total} weeks` : state.counting ? 'Counting your training' : state.gameError ? "The level didn't load. " + state.gameError : "The level didn't load. Tap the date at the top to try again."}</div></div>
  </div>
{:else}
  {@const w = g.this_week}
  {@const src = Object.entries(w.by_source).filter(([, n]) => n)}
  <div class="levelring">
    <div class="ring"><Ring lit={Math.round(g.into_level / g.level_size * 48)} /><span class="dot">{g.level}</span></div>
    <div><div class="label">Level</div><div class="lvl-to">{g.to_next} XP to {g.level + 1}</div>
      <div class="lvl-sub"><span class="xpg">{signed(w.xp)}</span> this week</div></div>
  </div>
  {#if src.length > 0 || g.pending.length > 0}
    <div class="lvl-from">
      {#each src as [k, n] (k)}<span><span class="xpg">{signed(n)}</span> {SOURCES[k] || k}</span>{/each}
      {#each g.pending as p (id(p))}<span><span class="xpg">+{p.xp}</span> pending until {weekday(p.clears!)}</span>{/each}
    </div>
  {/if}
{/if}
