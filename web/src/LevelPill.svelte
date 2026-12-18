<!-- The level in every header. It opens Stats. -->
<script lang="ts">
  import { game } from './game.svelte.ts';
  import { show, state } from './store.svelte.ts';
  const g = $derived(game());
  const lit = $derived(g ? Math.round(g.into_level / g.level_size * 9) : 0);
</script>

<button type="button" class="lv" onclick={() => show('Stats')}
  aria-label={g ? `Level ${g.level}, ${g.to_next} XP to ${g.level + 1}. Open Stats` : 'Level updating. Open Stats'}>
  {g ? 'LV ' + g.level : state.counting ? 'LV …' : 'LV –'}
  <span class="mini" aria-hidden="true">{#each { length: 9 }, k (k)}<i class={k < lit ? 'on' : ''}></i>{/each}</span>
</button>
