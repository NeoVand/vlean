<!-- A sentence of the reading: words, Lean's text in the code face, mathematics typeset. -->
<script lang="ts">
	import SayMath from './SayMath.svelte';
	import { S, type Say } from '#lib/reading/sentences.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';

	import type { Snippet } from 'svelte';
	import { lens } from '#lib/ui/lens.svelte.js';
	import { codeBreaks } from './wrap';

	/**
	 * `tail`: a control at the sentence's end ("Explain", "Known here"), which never
	 * begins a line. It stands in one box that does not wrap with the sentence's last
	 * stretch that may not be broken, and its stop: when the sentence ends in a formula
	 * and words without a space (its full stop), inside the formula's last stretch
	 * (Formula's tail); otherwise with the last word, or a name's last part after its
	 * last place to break. Where the box does not fit, that stretch goes down with it.
	 * (Only a box holds: Firefox and WebKit end a line before an inline box whatever
	 * character stands before it, a no-break space too.)
	 *
	 * `code`: how Lean's text in the sentence is drawn, where a place has its own way (the
	 * picture's step lane keeps a name whole: shape/StepName.svelte).
	 */
	let { say: given, tail, code }: { say: Say; tail?: Snippet; code?: Snippet<[string]> } = $props();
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
			if (p.t !== 'text' || /\s/u.test(i === say.length - 1 ? p.s.trimEnd() : p.s)) return -1;
		}
		return -1;
	});
	/**
	 * With a control and no formula to hold it: the sentence cut before its last stretch
	 * that may not be broken (`head`), and that stretch (`end`), set with the control.
	 * A text is cut at its last space; a name in Lean's text before its last part.
	 */
	const cut = $derived.by((): { head: Say; end: Say } | null => {
		if (!tail || holder >= 0) return null;
		for (let i = say.length - 1; i >= 0; i--) {
			const p = say[i];
			if (p.t === 'math') return { head: say.slice(0, i + 1), end: say.slice(i + 1) };
			const s = i === say.length - 1 ? p.s.trimEnd() : p.s;
			const last = p.t === 'code' ? (codeBreaks(s).at(-1) ?? s) : s;
			const at = s.length - last.length + last.search(/\s\S*$/u) + 1;
			if (at > 0 || p.t === 'code')
				return {
					head: [...say.slice(0, i), ...(at > 0 ? [{ ...p, s: s.slice(0, at) }] : [])],
					end: [{ ...p, s: s.slice(at) }, ...say.slice(i + 1)]
				};
		}
		return { head: [], end: say };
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
	const plain = (f: FormulaT): FormulaT => {
		if (!f.spans && !f.was) return f;
		// (the marks the picture of how a proof moves draws on a formula stay: shape/marks.ts)
		const marks = f.spans?.filter((s) => s.tag === 'went' || s.tag === 'came');
		return { text: f.text, terms: f.terms, ...(marks?.length ? { spans: marks } : {}) };
	};
</script>

{#snippet part(p: Say[number], i: number, rest = false)}{#if p.t === 'text'}{rest
			? p.s
			: p.s.slice(stops[i - 1]?.length ?? 0)}{:else if p.t === 'code'}{#if code}{@render code(
				p.s
			)}{:else}<code class="code">
				{#each codeBreaks(p.s) as c, k (k)}{#if k}<wbr />{/if}{c}{/each}
			</code>{/if}{:else}<SayMath
			f={plain(p.f)}
			short={p.f.text.length <= SHORT}
			tail={i === holder ? tail : undefined}
			stop={i === holder ? after : stops[i]}
		/>{/if}{/snippet}

{#if cut}{#each cut.head as p, i (i)}{@render part(
			p,
			i
		)}{/each}{#if cut.head.at(-1)?.t === 'code'}<wbr />{/if}<span class="end">
		{#each cut.end as p, i (i)}{@render part(
				p,
				say.length - cut.end.length + i,
				i === 0 && cut.head.length > say.length - cut.end.length
			)}{/each}{@render tail?.()}
	</span>{:else}{#each holder >= 0 ? say.slice(0, holder + 1) : say as p, i (i)}{@render part(
			p,
			i
		)}{/each}{/if}

<style>
	/* the sentence's last stretch and its control: one box, never broken */
	.end {
		white-space: nowrap;
	}
	.code {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere; /* a code face's space is as wide as a letter: in running text, `n ≠ 1` keeps the gaps of prose */
		word-spacing: -0.3em;
	}
</style>
