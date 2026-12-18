<script lang="ts">
  import AnalysisSheet from './AnalysisSheet.svelte';
  import ChangeSheet from './ChangeSheet.svelte';
  import CheckinSheet from './CheckinSheet.svelte';
  import EaseSheet from './EaseSheet.svelte';
  import Icon from './Icon.svelte';
  import LevelPill from './LevelPill.svelte';
  import Now from './Now.svelte';
  import Stats from './Stats.svelte';
  import Week from './Week.svelte';
  import When from './When.svelte';
  import { isDesk } from './desk.svelte.ts';
  import { indicator } from './indicator.ts';
  import { getPlan, mondayOf, prefetch, set, show, state, today } from './store.svelte.ts';
  import { TabSwipe } from './swipe.svelte.ts';

  const VIEWS = { Now: [Now, 'now'], Week: [Week, 'week'], Stats: [Stats, 'stats'] } as const;
  type View = keyof typeof VIEWS;
  const ORDER = Object.keys(VIEWS) as View[];
  const DESK_TABS = [['Plan', 'Now & Week', 'now'], ['Stats', 'Stats', 'stats']] as const;

  const tab = $derived<View>(state.tab in VIEWS ? state.tab : 'Now');
  const go = (k: string) => {
    if (k === 'Week') set({ week: mondayOf(today()), day: today() });
    show(k);
  };
  // Until the plan arrives only Now can draw: its loading and failure states.
  const Shown = $derived(getPlan() ? VIEWS[tab][0] : Now);
  const wide = $derived(isDesk());

  // On the phone, swipe sideways between the tabs. The tab being swiped to is
  // drawn beside the page, read the way a tap on it would read it.
  const swipe = new TabSwipe(() => ({ tab, order: ORDER, go, enabled: !wide && !!getPlan(),
    onPeek: k => { if (k === 'Week') set({ week: mondayOf(today()), day: today() }); prefetch(k); } }));
  const Peek = $derived(swipe.peek && VIEWS[swipe.peek.tab as View][0]);
  const plan = $derived(tab === 'Stats' ? 'Stats' : 'Plan');
</script>

{#snippet sheets()}<ChangeSheet /><AnalysisSheet /><EaseSheet /><CheckinSheet />{/snippet}

{#if wide}
  <!-- The laptop: one bar on top, Now and Week side by side, Stats across the width. -->
  <div class="app desk">
    <div class="wrap">
      <header class="bar">
        <span class="brand">Training today</span>
        <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
        <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
    <nav class="tabs" role="tablist" aria-label="Views" {@attach indicator(wide + plan)}>
          <span class="ind" aria-hidden="true"></span>
          {#each DESK_TABS as [k, name, icon] (k)}
            <button type="button" role="tab" aria-selected={k === plan} aria-controls="panel" onclick={() => go(k === 'Plan' ? 'Now' : k)}><Icon name={icon} size={18} />{name}</button>
          {/each}
        </nav>
        <div class="right"><When bare /><LevelPill /></div>
      </header>
      <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
      <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
    <main id="panel" role="tabpanel" aria-label={plan === 'Plan' ? 'Now and Week' : 'Stats'}>
        {#if plan === 'Plan' && getPlan()}
          <div class="cols"><section class="col" aria-label="Now"><Now /></section><section class="col" aria-label="Week"><Week /></section></div>
        {:else}<Shown />{/if}
      </main>
    </div>
    {@render sheets()}
  </div>
{:else}
  <!-- The whole screen listens for a swipe, not just the page: while a page is
       still sliding, a finger can land beside it, and that must catch it too. -->
  <div class="app" onpointerdown={swipe.onpointerdown} role="presentation">
    <header class="shellhdr" bind:this={swipe.head}><When /></header>
    <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
    <main id="panel" role="tabpanel" aria-label={tab} class="pager" bind:this={swipe.main}><Shown /></main>
    {#if Peek}<div class="peek" aria-hidden="true" inert {@attach swipe.peekAttach}><Peek /></div>{/if}
    <!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
    <nav class="tabs" role="tablist" aria-label="Views" bind:this={swipe.nav} {@attach indicator(wide + tab)}>
      <span class="ind" aria-hidden="true"></span>
      {#each ORDER as k (k)}
        <button type="button" role="tab" aria-selected={k === tab} aria-controls="panel" onclick={() => go(k)}><Icon name={VIEWS[k][1]} size={18} />{k}</button>
      {/each}
    </nav>
    {@render sheets()}
  </div>
{/if}
