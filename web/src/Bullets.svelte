<script lang="ts">
  let { items, warn = false }: { items?: string[] | null; warn?: boolean } = $props();
</script>

{#if items && items.length}
  <div class={'bul' + (warn ? ' warn' : '')}>{#each items as x (x)}<span><i></i>{x}</span>{/each}</div>
{/if}
