<!--
	A Lean name, upright, breaking only after `.` and `_`. Lean's mark on a
	name the proof cannot use (`✝`) is drawn as its own small raised mark.
-->
<script lang="ts">
	import { breakable, inaccParts } from './format';
	import Inacc from './Inacc.svelte';

	interface Props {
		name: string;
	}

	let { name }: Props = $props();

	const pieces = $derived(breakable(name));
</script>

{#each pieces as p, i (i)}{#if i}<wbr />{/if}{#each inaccParts(p) as q, j (j)}{#if q.inacc}<Inacc
				mark={q.s}
			/>{:else}{q.s}{/if}{/each}{/each}
