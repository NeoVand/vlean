<!-- A sentence of the reading: words, Lean's text in the code face, mathematics typeset. -->
<script lang="ts">
	import Formula from '#lib/ui/Formula.svelte';
	import type { Say } from '#lib/reading/sentences.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';

	let { say }: { say: Say } = $props();
	/** Lean's marks for a changed part mean nothing in a reading: the formula is drawn without them. */
	const plain = (f: FormulaT): FormulaT =>
		f.spans || f.was ? { text: f.text, terms: f.terms } : f;
</script>

{#each say as p, i (i)}{#if p.t === 'text'}{p.s}{:else if p.t === 'code'}<code class="code">
			{p.s}
		</code>{:else}<span class="math"><Formula f={plain(p.f)} /></span>{/if}{/each}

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
	/* the browser draws a root a little wider than its bar: in running text that reads as a doubled space */
	.math :global(msqrt) {
		margin-inline-end: -0.2em;
	}
</style>
