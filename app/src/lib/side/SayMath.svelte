<!--
	A formula in a sentence. Typeset, a shape (a sum with its limits under it, a
	power, a fraction) is never broken; when one is wider than the sentence's
	column, the formula is drawn as Lean prints it, which breaks by its term
	tree, and typeset again once the column is wider than it was then.
-->
<script lang="ts">
	import Formula from '#lib/ui/Formula.svelte';
	import { lens } from '#lib/ui/lens.svelte.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';
	import type { Snippet } from 'svelte';

	/** `stop`: the mark right after the formula in its sentence, kept on its last line (as `tail` is). */
	let {
		f,
		short,
		tail,
		stop = ''
	}: { f: FormulaT; short: boolean; tail?: Snippet; stop?: string } = $props();

	/** The column's width when the typeset formula did not fit it (0: it fits). */
	let tooWideAt = $state(0);

	function fit(node: HTMLElement) {
		const column = node.closest('p, li, div') as HTMLElement | null;
		if (!column) return;
		const check = () => {
			const width = column.clientWidth;
			if (tooWideAt) {
				if (width > tooWideAt) tooWideAt = 0;
				return;
			}
			if (!lens.typeset) return;
			const box = column.getBoundingClientRect();
			const style = getComputedStyle(column);
			const right = box.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
			for (const m of node.querySelectorAll('math')) {
				if (m.getBoundingClientRect().right > right + 1) {
					tooWideAt = width;
					return;
				}
			}
		};
		const seen = new ResizeObserver(() => requestAnimationFrame(check));
		seen.observe(column);
		seen.observe(node);
		return () => seen.disconnect();
	}
</script>

{#snippet end()}{stop}{@render tail?.()}{/snippet}

<span class="math" class:short {@attach fit}
	><Formula {f} tail={stop || tail ? end : undefined} typeset={tooWideAt ? false : undefined} /></span
>

<style>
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
