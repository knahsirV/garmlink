<!-- A row of dots, `on` of them filled: weekly progress and the like. -->
<script lang="ts">
  let { on, total = 12, label }: { on: number; total?: number; label: string } = $props();
</script>

<div class="meter" role="img" aria-label={label}>{#each { length: total }, k (k)}<i style:background={k < on ? 'var(--teal)' : undefined}></i>{/each}</div>
