<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';
  let { icon, ghost = false, children, ...rest }: { icon?: string; ghost?: boolean; children: Snippet } & HTMLButtonAttributes = $props();
</script>

<button type="button" class={'pill' + (ghost ? ' ghost' : '')} {...rest}>{#if icon}<Icon name={icon} size={20} />{/if}{@render children()}</button>
