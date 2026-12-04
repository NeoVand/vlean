<!--
	The chain: a rewrite opened into a derivation, in place under its row. One
	line per expression, the reason between two lines (design/chain.md).

	Lines whose root is a relation align on its sign, the left side set right
	against it, the right side from it; if one line does not fit, the whole
	chain is stacked instead, each line wrapping by the formula's own rule.
	Never a mix. At rest each line marks what the rule above it produced (the
	first line, what the first rule replaces); pointing at a reason marks what
	that rule replaced in the line above and produced in the line below. The
	side a rule did not touch is paler on the line below. Every mark is one of
	Lean's recorded diff spans.
-->
<script lang="ts">
	import { unrootName } from './rootname';
	import RuleText from './RuleText.svelte';
	import { tick, untrack } from 'svelte';
	import { WORDS, type Chain, type ChainLine } from '#lib/derive/index.js';
	import { sliceFormula, shownLines } from '#lib/derive/chain.js';
	import FactHandle from './FactHandle.svelte';
	import Formula from './Formula.svelte';
	import NameCard from './NameCard.svelte';
	import { getNames, getReader } from './context';
	import { lens } from './lens.svelte.js';

	interface Props {
		chain: Chain;
		/** Several chains under one row: each is headed by what it is. */
		headed?: boolean;
		/** One rule: no chain, only the line it made, with its marks. */
		last?: boolean;
		/** The row the chain belongs to, and which of its chains it is: its lines are then selectable. */
		row?: string;
		index?: number;
	}

	let { chain, headed = false, last = false, row, index = 0 }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const names = getNames();
	const known = (n: string) => !!names?.current[n];

	/** The reason pointed at: its rule's marks light the lines above and below. */
	let hot = $state<number | null>(null);
	let all = $state(false);
	let stacked = $state(false);

	const aligns = $derived(chain.lines.every((l) => l.rel));
	/** The selected line of this chain: the board, the stage and "still to show" are at its state. */
	const selLine = $derived(
		row !== undefined && !last && reader.selected === row && reader.line?.chain === index
			? reader.line.line
			: null
	);
	const shown = $derived.by(() => {
		if (last) return { at: [chain.lines.length - 1], hidden: 0 };
		const s = shownLines(chain.lines.length, all);
		// a line selected by the keys is never folded away
		return selLine !== null && !s.at.includes(selLine) ? shownLines(chain.lines.length, true) : s;
	});
	const selectable = (l: ChainLine) => row !== undefined && !last && !!l.state;
	function pick(i: number, l: ChainLine) {
		if (!selectable(l) || row === undefined) return;
		const sel = window.getSelection();
		if (sel && !sel.isCollapsed) return;
		reader.selectLine(row, selLine === i ? null : { chain: index, line: i });
	}

	/** The spans one line shows: at rest what made it; around a pointed reason, that rule's. */
	function spansOf(i: number, l: ChainLine) {
		if (hot !== null) {
			if (i === hot) return l.replaced;
			if (i === hot + 1) return l.produced;
			return [];
		}
		return i === 0 ? l.replaced : l.produced;
	}
	const lit = (i: number) => hot !== null && (i === hot || i === hot + 1);

	/**
	 * Aligned while every line fits on one line; otherwise stacked, all of it.
	 * Measured on the lines themselves: again when the width, the lens or the
	 * lines shown change.
	 */
	function fit(node: HTMLElement) {
		void lens.typeset;
		void shown;
		if (!aligns || last) return;
		const box = node.parentElement ?? node;
		let width = -1;
		const measure = async () => {
			stacked = false;
			await tick();
			stacked = node.scrollWidth > node.clientWidth + 1;
		};
		// at once, while the lines are still aligned: so that the chain opens at its real
		// height (the opening slide measures it), and nothing moves after the first frame
		if (untrack(() => !stacked && node.scrollWidth > node.clientWidth + 1)) {
			stacked = true;
			width = box.clientWidth;
		}
		const ro = new ResizeObserver(() => {
			if (box.clientWidth === width) return;
			width = box.clientWidth;
			void measure();
		});
		ro.observe(box);
		return () => ro.disconnect();
	}
	const aligned = $derived(aligns && !stacked && !last);
</script>

{#snippet reason(k: number)}
	{@const r = chain.reasons[k]}
	<!-- a click on the reason (not on its name) selects the state after its rule; the keys reach it as a line -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<div
		class={['reason', hot === k && 'hot', selectable(chain.lines[k + 1]) && 'pickable']}
		role="group"
		onclick={(e) => {
			if ((e.target as Element).closest('button, a, [data-fact], .name-card')) return;
			pick(k + 1, chain.lines[k + 1]);
		}}
		onpointerenter={() => (hot = k)}
		onpointerleave={() => (hot = null)}
		onfocusin={() => (hot = k)}
		onfocusout={() => (hot = null)}
	>
		<span class="arrow" aria-hidden="true">↓</span>
		<span class="why">
			{#if r.rtl}<span class="word">{WORDS.rightToLeft}</span>{/if}
			{#if r.lemma}
				<NameCard full={r.lemma.full} equations={r.lemma.equations}>
					<code class="rule" data-box="chip"><RuleText text={unrootName(r.text, known)} /></code>
				</NameCard>
			{:else if r.fact}
				{@const fact = r.fact}
				<FactHandle thread={reader.threads.byFVar.get(fact.fvarId) ?? null}>
					<code class="rule fact" data-box="chip"><RuleText text={r.text} /></code>
				</FactHandle>
			{:else}
				<code class="rule" data-box="chip"><RuleText text={unrootName(r.text, known)} /></code>
			{/if}
		</span>
	</div>
{/snippet}

{#snippet lineOf(i: number)}
	{@const l = chain.lines[i]}
	{@const sp = spansOf(i, l)}
	{@const on = selLine === i}
	{#if aligned && l.rel}
		<span
			class={[
				'cell',
				'lhs',
				i > 0 && l.pale === 'lhs' && hot === null && 'pale',
				lit(i) && 'lit',
				on && 'sel'
			]}
		>
			<Formula f={sliceFormula(l.f, l.rel.lhs, sp)} />
		</span>
		<span class={['cell', 'sign', on && 'sel']}><Formula f={sliceFormula(l.f, l.rel.sign)} /></span>
		<span
			class={[
				'cell',
				'rhs',
				i > 0 && l.pale === 'rhs' && hot === null && 'pale',
				lit(i) && 'lit',
				on && 'sel'
			]}
		>
			<Formula f={sliceFormula(l.f, l.rel.rhs, sp)} />
		</span>
	{:else}
		<span class={['cell', 'whole', lit(i) && 'lit', on && 'sel']}>
			<Formula f={{ ...l.f, spans: sp }} />
		</span>
	{/if}
{/snippet}

<div class={['chain', last && 'last']} data-chain>
	{#if headed || chain.what.k === 'hyp'}
		<div class="head">
			{#if chain.what.k === 'hyp'}
				{@const what = chain.what}
				<span class="word">{WORDS.inHyp}</span>
				<FactHandle thread={reader.threads.byFVar.get(what.fvarId) ?? null}>
					<code class="hname">{what.name}</code>
				</FactHandle>
			{:else}
				<span class="word">{WORDS.theGoal}</span>
			{/if}
		</div>
	{/if}
	<div class={['lines', aligned ? 'aligned' : 'stacked']} {@attach fit}>
		{#each shown.at as i, j (i)}
			{#if j > 0 && shown.at[j - 1] !== i - 1}
				<div class="gap">
					<button class="more" onclick={() => (all = true)}>{WORDS.moreLines(shown.hidden)}</button>
				</div>
			{:else if j > 0}
				{@render reason(i - 1)}
			{/if}
			{@const l = chain.lines[i]}
			<!-- the keys move among the lines from the page (↑ ↓ with the row selected); a click selects one -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div
				class={['line', selectable(l) && 'pickable']}
				data-chain-line={i}
				aria-current={selLine === i ? 'step' : undefined}
				onclick={() => pick(i, l)}
			>
				{@render lineOf(i)}
			</div>
		{/each}
		{#if chain.end}
			<div class="end">
				<span class="check" aria-hidden="true">
					<svg width="13" height="13" viewBox="0 0 13 13">
						<path
							d="M2.5 7 5.3 9.6 10.6 3.6"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
				</span>
				{#if chain.end.k === 'same'}
					<span class="word">{WORDS.bothSame}</span>
				{:else if chain.end.k === 'rfl'}
					<span class="word">{WORDS.closedBy}</span><code class="rule plain" data-box="chip">
						rfl
					</code>
				{:else if chain.end.k === 'which'}
					{@const end = chain.end}
					<span class="word">{WORDS.whichIs}</span>
					<FactHandle thread={reader.threads.byFVar.get(end.fvarId) ?? null}>
						<code class="hname">{end.name}</code>
					</FactHandle>
				{:else}
					<span class="sr">{WORDS.closed}</span>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.chain {
		margin: 0.35rem 0 0.2rem;
		padding: 0.35rem 0 0.4rem 0.75rem;
		border-left: 2px solid var(--violet-bg);
		min-width: 0;
	}
	.chain.last {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		column-gap: 0.5rem;
		margin-top: 0.15rem;
		padding-top: 0;
		padding-bottom: 0;
	}
	.chain.last .head {
		margin: 0;
	}
	.chain.last .lines {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.5rem;
	}
	.chain.last .end {
		padding: 0;
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
		margin-bottom: 0.2rem;
	}
	.word {
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
		font-size: 0.9rem;
	}
	.hname {
		font-family: var(--mono);
		font-size: 0.8rem;
	}
	.lines {
		min-width: 0;
		overflow: hidden;
	}
	.aligned {
		display: grid;
		grid-template-columns: max-content max-content max-content;
		column-gap: 0.35rem;
		row-gap: 0.1rem;
		align-items: baseline;
	}
	.aligned .line {
		display: contents;
	}
	.aligned .lhs {
		justify-self: end;
	}
	.aligned .cell,
	.aligned .cell :global(.formula) {
		white-space: nowrap;
	}
	.aligned .cell :global(.wrap) {
		flex-wrap: nowrap;
	}
	/* the reason sits under the sign: the arrow in its column, the rule to its right */
	.aligned .reason {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: subgrid;
	}
	.aligned .reason .arrow {
		grid-column: 2;
		justify-self: center;
	}
	.aligned .reason .why {
		grid-column: 3;
	}
	.aligned .gap,
	.aligned .end {
		grid-column: 2 / 4;
	}
	.why {
		display: inline-flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.35rem;
		min-width: 0;
	}
	.stacked {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}
	.cell {
		font-size: 0.95rem;
		line-height: 1.5rem;
		transition: opacity 160ms ease;
	}
	/* the side the rule above did not touch */
	.pickable {
		cursor: pointer;
	}
	.cell.sel {
		background: var(--select-bg);
		box-shadow: 0 2px 0 var(--ink);
	}
	.cell.pale {
		opacity: 0.5;
	}
	.cell.lit :global(mark),
	.cell.lit :global(.tint) {
		background: color-mix(in srgb, var(--violet) 28%, var(--violet-bg));
	}
	.reason {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.35rem;
		padding: 0.05rem 0 0.1rem;
		min-width: 0;
		border-radius: 4px;
	}
	.arrow {
		color: var(--violet);
		font-size: 0.8rem;
	}
	/* geometry: a chip (app.css, data-box) */
	.rule {
		background: var(--violet-bg);
		color: var(--violet-ink);
	}
	.rule.fact {
		background: var(--teal-bg);
		color: var(--teal);
	}
	.rule.plain {
		background: var(--surface);
		color: var(--ink);
	}
	.reason.hot .rule {
		border-color: currentColor;
	}
	.gap {
		padding: 0.1rem 0;
	}
	.more {
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.9rem;
		color: var(--ink-2);
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.end {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		padding-top: 0.15rem;
	}
	.check {
		display: inline-flex;
		color: var(--teal);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (prefers-reduced-motion: reduce) {
		.cell {
			transition: none;
		}
	}
</style>
