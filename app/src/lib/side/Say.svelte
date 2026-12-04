<!-- A sentence of the reading: words, Lean's text in the code face, mathematics typeset. -->
<script lang="ts">
	import Formula from '#lib/ui/Formula.svelte';
	import type { Say } from '#lib/reading/sentences.js';

	let { say }: { say: Say } = $props();
</script>

{#each say as p, i (i)}{#if p.t === 'text'}{p.s}{:else if p.t === 'code'}<code class="code">
			{p.s}
		</code>{:else}<span class="math"><Formula f={p.f} /></span>{/if}{/each}

<style>
	.code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere; /* a code face's space is as wide as a letter: in running text, `n ≠ 1` keeps the gaps of prose */
		word-spacing: -0.3em;
	}
	.math {
		overflow-wrap: anywhere;
	}
</style>
