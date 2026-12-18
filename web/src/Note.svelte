<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  let { icon, err = false, children }: { icon?: string; err?: boolean; children: Snippet } = $props();
</script>

<div class={'note' + (err ? ' err' : '')}>{#if icon}<Icon name={icon} size={18} />{/if}<span>{@render children()}</span></div>
