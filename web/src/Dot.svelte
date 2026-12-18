<!-- Doto sets "." and ":" between digits as plus-like marks, so they are drawn:
     a decimal is one round dot, a colon two stacked dots. -->
<script lang="ts">
  let { text, size, class: className = '', as = 'div' }: { text: string | number; size?: number | string; class?: string; as?: string } = $props();
  const parts = $derived(String(text).split(/(?<=\d)([.:])(?=\d)/));
</script>

<svelte:element this={as} class={'dot ' + className} style:font-size={size == null ? undefined : typeof size === 'number' ? size + 'px' : size} aria-label={String(text)}>
  <span aria-hidden="true">{#each parts as p, i (i)}{#if p === '.'}<span class="dp"></span>{:else if p === ':'}<span class="dc"><i></i><i></i></span>{:else}{p}{/if}{/each}</span>
</svelte:element>
