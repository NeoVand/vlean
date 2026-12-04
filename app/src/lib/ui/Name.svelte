<!--
	A Lean name, upright, breaking only after `.` and `_`, and only when the name
	alone is wider than its line: a name is one word, and a short one moves to the
	next line whole (defect 111). Lean's mark on a
	name the proof cannot use (`✝`) is drawn as its own small raised mark.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { breakable, inaccParts } from './format';
	import Inacc from './Inacc.svelte';

	interface Props {
		name: string;
		/** What follows the name with no break, inside its block (a list's comma). */
		trail?: Snippet;
	}

	let { name, trail }: Props = $props();

	const pieces = $derived(breakable(name));
</script>

<span class="name">
	{#each pieces as p, i (i)}{#if i}<wbr />{/if}{#each inaccParts(p) as q, j (j)}{#if q.inacc}<Inacc
					mark={q.s}
				/>{:else}{q.s}{/if}{/each}{/each}{@render trail?.()}
</span>

<style>
	.name {
		display: inline-block;
		max-width: 100%;
		baseline-source: first;
	}
</style>
