<!-- A sentence of the reading: words, Lean's text in the code face, mathematics typeset. -->
<script lang="ts">
	import SayMath from './SayMath.svelte';
	import { S, type Say } from '#lib/reading/sentences.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';

	import type { Snippet } from 'svelte';
	import { lens } from '#lib/ui/lens.svelte.js';
	import { codeBreaks } from './wrap';

	/**
	 * `tail`: a control at the sentence's end (Known here). When the sentence ends
	 * in a formula and words without a space (its full stop), those words are set
	 * inside the formula's last stretch, so that no line begins with them; the
	 * control follows, and a line may end before it, which then moves on whole.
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
	/** Where the formula that takes the sentence's end stands: the last formula, followed only by unspaced words. */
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
	 * The stop right after a formula (`.`, `,`, `:`, a closing bracket): set inside the
	 * formula's last piece, so that no line begins with it. (The holder's is in its tail.)
	 */
	const stops = $derived(
		say.map((p, i) => {
			const next = say[i + 1];
			if (p.t !== 'math' || i === holder || next?.t !== 'text') return '';
			return /^[.,;:!?)\]]+/u.exec(next.s)?.[0] ?? '';
		})
	);
	/** The unspaced words after the holder (its full stop), set in its last stretch. */
	const after = $derived(
		say
			.slice(holder + 1)
			.map((p) => (p.t === 'text' ? p.s : ''))
			.join('')
	);
	/**
	 * A formula this short is not broken inside: the line ends before it, after the
	 * word that leads to it ("then"), rather than before one of its operators.
	 */
	const SHORT = 24;
	/** Lean's marks for a changed part mean nothing in a reading: the formula is drawn without them. */
	const plain = (f: FormulaT): FormulaT =>
		f.spans || f.was ? { text: f.text, terms: f.terms } : f;
</script>

{#each holder >= 0 ? say.slice(0, holder + 1) : say as p, i (i)}{#if p.t === 'text'}{p.s.slice(
			stops[i - 1]?.length ?? 0
		)}{:else if p.t === 'code'}<code class="code">
			{#each codeBreaks(p.s) as c, k (k)}{#if k}<wbr />{/if}{c}{/each}
		</code>{:else}<SayMath
			f={plain(p.f)}
			short={p.f.text.length <= SHORT}
			tail={i === holder ? tail : undefined}
			stop={i === holder ? after : stops[i]}
		/>{/if}{/each}{#if holder < 0}{@render tail?.()}{/if}

<style>
	.code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere; /* a code face's space is as wide as a letter: in running text, `n ≠ 1` keeps the gaps of prose */
		word-spacing: -0.3em;
	}
</style>
