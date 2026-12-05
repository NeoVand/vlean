<!--
	A formula in a sentence. Typeset, a shape (a sum with its limits under it, a
	power, a fraction) is never broken; when one is wider than the sentence's
	column, the formula is drawn as Lean prints it, which breaks by its term
	tree, and typeset again once the column is wider than it was then.
-->
<script lang="ts">
	import Formula from '#lib/ui/Formula.svelte';
	import { lens } from '#lib/ui/lens.svelte.js';
	import { lookLater, RANK, together, touched, watch } from '#lib/ui/settle.js';
	import type { Formula as FormulaT } from '#lib/derive/index.js';
	import type { Snippet } from 'svelte';

	/**
	 * `stop`: the text right after the formula in its sentence (its full stop), kept
	 * on its last line; `tail`: a control after it ("Explain", "Known here"), set
	 * beside the stop: with it, the formula's tail, which never begins a line.
	 */
	let {
		f,
		short,
		tail,
		stop = ''
	}: { f: FormulaT; short: boolean; tail?: Snippet; stop?: string } = $props();

	/**
	 * The column's width the typeset formula needs, once it was found too wide (0: it
	 * fits): the column's width then, and as much again as the formula passed it. It
	 * is typeset again only in a column that wide, so a column that changes by a
	 * little (a scroll bar coming and going) does not swap it back and forth.
	 */
	let tooWideAt = $state(0);

	function fit(node: HTMLElement) {
		const column = node.closest<HTMLElement>('p, li, div');
		if (!column) return;
		// (read, then written: settle.ts runs the looks of a pass together, turn by turn)
		const check = function* () {
			const width = column.clientWidth;
			if (tooWideAt) {
				const was = tooWideAt;
				yield;
				if (width >= tooWideAt) {
					tooWideAt = 0;
					touched(
						`"${f.text.slice(0, 60)}" typeset again at ${width} px (it was too wide below ${was})`
					);
					// typeset again: measured again once it is drawn, as nothing else may say so
					// (the column has its new width already, and an inline box is never observed)
					again();
				}
				return;
			}
			if (!lens.typeset) return;
			const box = column.getBoundingClientRect();
			const style = getComputedStyle(column);
			// the column's right edge, and never past the window's: a column that grows to
			// hold a formula it cannot break still leaves it past the page
			const right = Math.min(
				box.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth),
				document.documentElement.clientWidth
			);
			// (with the sentence's stop, set in the formula's last stretch: it goes with the formula)
			let past = 0;
			for (const m of node.querySelectorAll('math, .stop'))
				past = Math.max(past, m.getBoundingClientRect().right - right);
			yield;
			if (past > 1) {
				tooWideAt = width + Math.ceil(past);
				touched(
					`"${f.text.slice(0, 60)}" as Lean prints it: ${past.toFixed(1)} px past a ${width} px column`
				);
			}
		};
		// (each look waited for: the page says when its formulas have settled, settle.ts)
		const look = lookLater(check, RANK.fit);
		const again = look.ask;
		// a column that changed width is looked at before it is drawn: the reader never sees
		// the formula past it for a frame
		const unwatch = watch(column, look.now, RANK.fit);
		// and whenever the formula is drawn anew (typeset again, a range set beside its sign):
		// its markup may come after the first look, and nothing else would say so. Looked at
		// at once, before the page is drawn: a formula too wide is never shown past its column
		const redrawn = new MutationObserver(() => together([check()]));
		redrawn.observe(node, { childList: true, subtree: true });
		// the formula widens when its faces come in, the column staying as it was; and an
		// inline box is never reported by the observer (it has no size of its own to watch)
		document.fonts.addEventListener('loadingdone', again);
		void document.fonts.ready.then(again);
		return () => {
			unwatch();
			redrawn.disconnect();
			look.stop();
			document.fonts.removeEventListener('loadingdone', again);
		};
	}
</script>

<span class="math" class:short {@attach fit}>
	<Formula {f} {stop} {tail} typeset={tooWideAt ? false : undefined} />
</span>

<style>
	.math {
		overflow-wrap: anywhere;
	}
	/* one box, so no line ends inside it */
	.math.short :global(.formula) {
		display: inline-block;
		white-space: nowrap;
	}
	/*
	 * and no unit inside it wraps either. Nor does any hang its further lines, as
	 * there are none: a unit's hang is a padding taken back by a negative indent,
	 * and an engine that sizes the box to its contents may round that indent away
	 * and find the unit a fraction of a pixel too narrow for its one line
	 * ("a² = a" above "· a.", in a line 548 px wide)
	 */
	.math.short :global(.formula.typeset .blk) {
		white-space: nowrap;
	}
	.math.short :global(:is(.formula, .formula .u)) {
		padding-left: 0;
		text-indent: 0;
		margin-left: 0;
	}
	/* a subtraction of natural numbers: the reading says once, in words, that it stops at 0 */
	.math :global(.mk[data-mark='natSub']) {
		text-decoration: none;
	}
</style>
