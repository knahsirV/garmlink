<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';
  let { icon, children, ...rest }: { icon?: string; children: Snippet } & HTMLButtonAttributes = $props();
</script>

<button type="button" class="link" {...rest}>{#if icon}<Icon name={icon} size={18} />{/if}{@render children()}</button>
