<!--
	The shape of a claim, read off the connectives Lean prints (the extractor's
	`skeleton`): one level per line, the leaves exactly as Lean prints them, and
	only the phrasebook's connective words around them. One switch away from the
	statement as Lean states it.
-->
<script lang="ts">
	import {
		WORDS,
		pieceOf,
		type Formula as FormulaT,
		type Skeleton,
		type SkeletonBinder
	} from '#lib/derive/index.js';
	import Formula from './Formula.svelte';
	import { lens } from './lens.svelte.js';
	import { getPieces } from './context';

	interface Props {
		/** The statement as Lean prints it. */
		statement: string;
		/** Its shape; null when the statement is a single leaf. */
		skeleton: Skeleton | null;
		/** Leave out the switch (the caller shows its own). */
		bare?: boolean;
		/** Smaller type, for cards. */
		small?: boolean;
		/** The statement with its pieces and changed parts, for the Lean view. */
		formula?: FormulaT;
	}

	let { statement, skeleton, bare = false, small = false, formula }: Props = $props();

	/**
	 * The statement with Lean's sub-term ranges: its own, or those of the same
	 * text printed elsewhere in the file. Each leaf takes its slice of them, so
	 * that it breaks by the term tree (breaks.ts).
	 */
	const pieces = getPieces();
	const whole = $derived.by((): FormulaT | undefined => {
		const f = formula ?? { text: statement };
		const terms = f.terms?.length ? f.terms : pieces?.terms(f.text);
		return terms?.length ? { ...f, terms } : f;
	});

	interface Group {
		names: string;
		type: string;
		bound?: string;
		/** Implicit (`{α : Type}`): drawn paler, in its place. */
		implicit?: boolean;
	}

	const isImplicit = (b: SkeletonBinder) =>
		b.binder === 'implicit' || b.binder === 'strictImplicit';

	/** Consecutive binders of the same type and kind, written `x y : α` as in Lean. */
	function groups(bs: SkeletonBinder[]): Group[] {
		const out: Group[] = [];
		for (const b of bs) {
			const last = out[out.length - 1];
			const implicit = isImplicit(b);
			if (last && !last.bound && !b.bound && last.type === b.type && !!last.implicit === implicit)
				last.names += ` ${b.name}`;
			else out.push({ names: b.name, type: b.type, bound: b.bound, implicit });
		}
		return out;
	}

	/** The objects in Lean's order (an implicit one keeps its place: `α` comes before `f : α → …`). */
	function sorted(bs: SkeletonBinder[]) {
		const objects = bs.filter((b) => !b.prop && b.binder !== 'instImplicit');
		return {
			objects: groups(objects),
			instances: bs.filter((b) => b.binder === 'instImplicit').length,
			facts: bs.filter((b) => b.prop && b.binder !== 'instImplicit')
		};
	}

	const showShape = $derived(!!skeleton && !lens.asLean);
	/** A shape that is one leaf draws the statement as Lean states it: no switch (a control that changes nothing is not shown). */
	const changes = $derived(!!skeleton && skeleton.k !== 'leaf');
</script>

<!-- a bound's word stands apart from the formulas by the line's own gap, as "such that" does (defect 75);
	the spaces are written as expressions: as plain text at the start of the `if` block they were dropped -->
<!-- eslint-disable svelte/no-useless-mustaches -->
{#snippet binders(gs: Group[])}{#each gs as g, i (i)}{#if i}<span class="sep">,</span>{/if}<span
			class={['group', g.implicit && 'pale']}
		>
			<!-- the spaces are the text's (copied, read aloud); the gap is the group's -->
			<Formula f={{ text: `${g.names} : ${g.type}` }} />{#if g.bound}{' '}<span class="w">
					{WORDS.bound}
				</span>{' '}<Formula f={{ text: g.bound }} />{/if}
		</span>{/each}{/snippet}
<!-- eslint-enable svelte/no-useless-mustaches -->

{#snippet fact(b: SkeletonBinder)}<Formula
		f={b.name && !b.name.includes('✝')
			? pieceOf(whole, `${b.name} : ${b.type}`)
			: pieceOf(whole, b.type)}
	/>{/snippet}

{#snippet item(word: string, s: Skeleton)}
	<div class="item">
		<span class="w lead">{word}</span>
		<div class="c">{@render node(s)}</div>
	</div>
{/snippet}

{#snippet node(s: Skeleton)}
	{#if s.k === 'leaf'}
		<div class="leaf"><Formula f={pieceOf(whole, s.text)} /></div>
	{:else if s.k === 'forall'}
		{@const b = sorted(s.binders)}
		{#if b.objects.length || b.instances}
			<div class="line">
				{#if b.objects.length}<span class="w">{WORDS.forEvery}</span>
				{/if}{@render binders(b.objects)}{#if b.instances}<span class="count">
						{WORDS.instances(b.instances)}
					</span>{/if}
			</div>
		{/if}
		<div class={b.objects.length ? 'nest' : ''}>
			{#each b.facts as f, i (i)}
				<div class="item">
					<span class="w lead">{i ? WORDS.and : WORDS.if}</span>
					<div class="c leaf">{@render fact(f)}</div>
				</div>
			{/each}
			{#if b.facts.length}
				{@render item(WORDS.then, s.body)}
			{:else}
				{@render node(s.body)}
			{/if}
		</div>
	{:else if s.k === 'implies'}
		{#each s.premises as p, i (i)}
			{@render item(i ? WORDS.and : WORDS.if, p)}
		{/each}
		{@render item(WORDS.then, s.body)}
	{:else if s.k === 'exists'}
		{@const b = sorted(s.binders)}
		<div class="line">
			<span class="w">{WORDS.thereIs}</span>
			{@render binders(b.objects)}{#each b.facts as f, i (i)}<span class="sep">
					,
				</span>{@render fact(f)}{/each}
			<span class="w">{WORDS.suchThat}</span>
		</div>
		<div class="nest">{@render node(s.body)}</div>
	{:else if s.k === 'and' || s.k === 'or'}
		{#each s.args as a, i (i)}
			{@render item(i ? WORDS[s.k] : '', a)}
		{/each}
	{:else if s.k === 'iff'}
		{#each s.args as a, i (i)}
			{@render item(i ? WORDS.iff : '', a)}
		{/each}
	{:else if s.k === 'not'}
		{@render item(WORDS.not, s.arg)}
	{/if}
{/snippet}

<div class={['shape', small && 'small']}>
	{#if showShape && skeleton}
		<div class="tree">{@render node(skeleton)}</div>
	{:else}
		<div class="lean"><Formula f={formula ?? { text: statement }} /></div>
	{/if}
	{#if changes && !bare}
		<!-- one of two: a joined control (app.css, data-joined), as the board's and the file page's -->
		<div class="switch">
			<span
				role="group"
				aria-label="How the statement is shown"
				data-box="control"
				data-size="small"
				data-joined
			>
				<button
					type="button"
					data-segment
					aria-pressed={!lens.asLean}
					onclick={() => lens.asLean && lens.toggle('asLean')}
				>
					{WORDS.shape}
				</button><button
					type="button"
					data-segment
					aria-pressed={lens.asLean}
					onclick={() => !lens.asLean && lens.toggle('asLean')}
				>
					{WORDS.asLeanStates}
				</button>
			</span>
		</div>
	{/if}
</div>

<style>
	.shape {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
		font-size: 1.1rem;
		line-height: 1.55;
	}
	.small {
		font-size: 0.98rem;
		line-height: 1.45;
	}
	.tree,
	.lean {
		min-width: 0;
	}
	.lean :global(.formula) {
		white-space: pre-wrap;
	}
	.line,
	.item {
		display: flex;
		align-items: baseline;
		gap: 0 0.45em;
		min-width: 0;
		flex-wrap: wrap;
	}
	.item {
		flex-wrap: nowrap;
	}
	.c {
		flex: 1;
		min-width: 0;
	}
	.nest {
		padding-left: 1.4em;
	}
	.w {
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
	}
	.lead {
		flex: none;
		min-width: 2em;
	}
	.sep {
		margin-right: 0.3em;
		color: var(--ink-3);
	}
	/* a comma sits against what it follows, not a line's gap away */
	.group {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.45em;
		min-width: 0;
	}
	.line > .sep {
		margin-left: -0.45em;
	}
	.pale {
		color: var(--ink-3);
	}
	.count {
		margin-left: 0.5em;
		font-family: var(--sans);
		font-size: 0.78em;
		color: var(--ink-3);
	}
	.leaf :global(.formula) {
		white-space: pre-wrap;
	}
	.switch {
		display: flex;
	}
	.switch button:focus-visible {
		outline: 2px solid var(--teal);
		outline-offset: -2px;
	}
	/* narrow screens: shallower steps, so deep shapes keep room for their leaves */
	@media (max-width: 600px) {
		.nest {
			padding-left: 0.6em;
		}
		.item {
			gap: 0 0.3em;
		}
		.lead {
			min-width: 0;
		}
	}
</style>
