<script lang="ts">
  let { lit }: { lit: number } = $props();
</script>

<svg viewBox="0 0 132 132" aria-hidden="true">
  {#each { length: 48 }, k (k)}
    {@const a = k / 48 * 2 * Math.PI}
    <circle cx={66 + 58 * Math.sin(a)} cy={66 - 58 * Math.cos(a)} r="3.4" fill={k < lit ? 'var(--teal)' : 'var(--dim)'} />
  {/each}
</svg>
