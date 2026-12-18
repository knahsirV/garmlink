<!-- The check-in's own XP, beside its button. -->
<script lang="ts">
  import { game } from './game.svelte.ts';
</script>

{#if game()}&nbsp;·&nbsp;<span class="xpg">+{game()!.rules.checkin} XP</span>{/if}
