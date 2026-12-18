<!-- Always beside a text label; alone only with an accessible name on the control. -->
<script lang="ts">
  import { PATHS } from './icons.ts';
  let { name, size = 18, class: className = '' }: { name: string; size?: number; class?: string } = $props();
</script>

<svg class={'ic ' + className} width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">{@html PATHS[name]}</svg>
