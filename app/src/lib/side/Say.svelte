<!-- A sentence of the reading: words, Lean's text in the code face, mathematics typeset. -->
<script lang="ts">
	import Formula from '#lib/ui/Formula.svelte';
	import { S, type Say } from '#lib/reading/sentences.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';

	import type { Snippet } from 'svelte';
	import { lens } from '#lib/ui/lens.svelte.js';

	/**
	 * `tail`: what must not part from the sentence's end (a control). When the
	 * sentence ends in a formula and words without a space (its full stop), those
	 * words and the tail are set inside the formula's last piece: no line ends between.
	 */
	let { say: given, tail }: { say: Say; tail?: Snippet } = $props();
	/** A "not" typeset is said in words: "x < y does not hold"; as typed, Lean's `¬`. */
	const say = $derived(
		lens.typeset
			? given.flatMap((p): Say =>
					p.t === 'math' && p.not
						? [
								{ t: 'math', f: p.not },
								{ t: 'text', s: ` ${S.doesNotHold}` }
							]
						: [p]
				)
			: given
	);
	/** Where the formula that takes the tail stands: the last formula, followed only by unspaced words. */
	const holder = $derived.by(() => {
		if (!tail) return -1;
		for (let i = say.length - 1; i >= 0; i--) {
			const p = say[i];
			if (p.t === 'math') return i;
			if (p.t !== 'text' || /\s/u.test(p.s)) return -1;
		}
		return -1;
	});
	/**
	 * A formula this short is not broken inside: the line ends before it, after the
	 * word that leads to it ("then"), rather than before one of its operators.
	 */
	const SHORT = 24;
	/** Lean's marks for a changed part mean nothing in a reading: the formula is drawn without them. */
	const plain = (f: FormulaT): FormulaT =>
		f.spans || f.was ? { text: f.text, terms: f.terms } : f;
</script>

{#snippet after()}{#each say.slice(holder + 1) as p, i (i)}{p.t === 'text'
			? p.s
			: ''}{/each}{@render tail?.()}{/snippet}

{#each holder >= 0 ? say.slice(0, holder + 1) : say as p, i (i)}{#if p.t === 'text'}{p.s}{:else if p.t === 'code'}<code
			class="code"
		>
			{p.s}
		</code>{:else if i === holder}<span class="math" class:short={p.f.text.length <= SHORT}>
			<Formula f={plain(p.f)} tail={after} />
		</span>{:else}<span class="math" class:short={p.f.text.length <= SHORT}>
			<Formula f={plain(p.f)} />
		</span>{/if}{/each}{#if holder < 0}{@render tail?.()}{/if}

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
	/* one box, so no line ends inside it (a line may still end at a <wbr> under nowrap) */
	.math.short :global(.formula) {
		display: inline-block;
		white-space: nowrap;
	}
	/* the browser draws a root a little wider than its bar: in running text that reads as a doubled space */
	.math :global(msqrt) {
		margin-inline-end: -0.2em;
	}
	/* a subtraction of natural numbers: the reading says once, in words, that it stops at 0 */
	.math :global(.mk[data-mark='natSub']) {
		text-decoration: none;
	}
</style>
