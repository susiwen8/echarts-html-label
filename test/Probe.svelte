<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  let { start, stop }: { start:()=>void; stop:()=>void } = $props();
  onMount(start);
  onDestroy(stop);
</script>
<span>probe</span>
