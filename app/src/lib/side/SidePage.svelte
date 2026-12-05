<!--
	A file on one page: the Lean on the left, its reading on the right, block
	beside block, one grid row each so the two stay level. A module doc is
	prose across both columns. Below 900 px: one column, each block's Lean and
	then its reading.
-->
<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import type { LeanFile } from '#lib/derive/index.js';
	import { Painter } from '#lib/reading/colours.js';
	import {
		commentWords,
		type GuideNote as Note,
		type Item,
		type ReadBlock
	} from '#lib/reading/read.js';
	import { S } from '#lib/reading/sentences.js';
	import { lens } from '#lib/ui/lens.svelte.js';
	import { setPieces } from '#lib/ui/context.js';
	import { subtermIndex } from './pieces.js';
	import { SvelteSet } from 'svelte/reactivity';
	import Bar from './Bar.svelte';
	import LeanCode from './LeanCode.svelte';
	import Reading from './Reading.svelte';
	import Prose from './Prose.svelte';
	import { prefs, SHELF_LEVEL } from './prefs.svelte.js';
	import Moves from '#lib/shape/Moves.svelte';
	import { movesOf, movesWorth, type Moves as MovesT } from '#lib/shape/moves.js';
	import { columnOf, type Column } from '#lib/shape/column.js';
	import { marksOf, thinned } from '#lib/shape/marks.js';
	import PicRow from '#lib/shape/PicRow.svelte';
	import PicLines from '#lib/shape/PicLines.svelte';
	import PicKey from '#lib/shape/PicKey.svelte';
	import { SHAPE, type Say } from '#lib/reading/sentences.js';
	import type { StepReading } from '#lib/reading/read.js';
	import type { Row } from '#lib/derive/index.js';
	import type { ProofModel, Span } from '#lib/derive/index.js';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import GuideNote from './GuideNote.svelte';

	interface Props {
		data: LeanFile;
		items: Item[];
		/** Above the blocks: the title, notices, contents. */
		head?: Snippet;
		/** Below the blocks. */
		foot?: Snippet;
		/** The module docs are the authors' (a shelf file) rather than the page's own text (a chapter). */
		authors?: boolean;
		/** The reading of a block, when the page draws it its own way (a chapter's "to read alone"). */
		reading?: Snippet<[ReadBlock]>;
		/** A chapter of the tutorial: a measure for reading. */
		learn?: boolean;
		/** Drawn inside another page (the welcome page's example): no bar, always side by side. */
		embedded?: boolean;
		/** Whether a proof's picture is shown with its reading (a chapter folds it with a reading "to read alone"). */
		movesShown?: (decl: string) => boolean;
	}
	let {
		data,
		items,
		head,
		foot,
		authors = true,
		reading,
		learn = false,
		embedded = false,
		movesShown = () => true
	}: Props = $props();

	// set before the first drawing, so that a chapter is drawn at the tutorial's level from the start
	// svelte-ignore state_referenced_locally
	prefs.learn = learn;

	/**
	 * The guide's notes about a whole theorem (those at its statement), by the item
	 * they stand above: the theorem's doc comment when it has one, else its statement.
	 */
	const intros = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Map<number, Note[]>();
		items.forEach((it, i) => {
			if ('fold' in it || it.block.kind !== 'statement' || !it.guide.length) return;
			const before = items[i - 1];
			const doc = before && !('fold' in before) && before.block.kind === 'doc';
			out.set(doc ? i - 1 : i, it.guide);
		});
		return out;
	});

	/**
	 * "Lean and picture" (a trial): each proof's picture, as the column beside its Lean.
	 * A proof the picture cannot be drawn for keeps its reading.
	 */
	const picturing = $derived(prefs.view === 'picture' && !embedded);
	const pictures = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Map<
			string,
			{ decl: string; moves: MovesT; column: Column; marks: Map<string, Span[]> }
		>();
		if (!picturing) return out;
		for (const it of items) {
			if ('fold' in it || !it.model || !it.block.decl || out.has(it.block.decl)) continue;
			// a definition or an instance is not a proof: nothing is "left to prove" in it
			if (it.model.decl.isProof !== true) continue;
			try {
				const all = movesOf(it.model, { checks: prefs.level !== 'steps' });
				const moves = prefs.level === 'steps' ? thinned(all, (t) => pieceIndex.get(t)) : all;
				// a declaration with no step (an `alias`): a start and nothing under it shows nothing
				if (!moves.rows.some((r) => r.at >= 0)) continue;
				out.set(it.block.decl, {
					decl: it.block.decl,
					moves,
					column: columnOf(moves),
					marks: marksOf(moves, (t) => pieceIndex.get(t))
				});
			} catch {
				// no picture: the reading stands
			}
		}
		return out;
	});
	let sheet: HTMLElement | undefined = $state();
	/** The first proof drawn on the page: there the picture says what it shows. */
	const firstPictured = $derived(pictures.keys().next().value);
	/** A step drawn on the formula (shape/marks.ts): some box of the page has a mark of this kind. */
	const markedAs = (tag: 'went' | 'came') =>
		[...pictures.values()].some((p) =>
			[...p.marks.values()].some((spans) => spans.some((sp) => sp.tag === tag))
		);
	/**
	 * What stands under a step's word in the picture: nothing at "Steps"; its reason at
	 * "Steps and reasons" (none where the boxes say all of it); its whole sentence at
	 * "Everything".
	 */
	const sentenceAt = (s: StepReading): Say | null =>
		prefs.level === 'steps'
			? null
			: prefs.level === 'reasons'
				? (s.reason ?? null)
				: [...s.lead, ...s.say];
	/**
	 * Under the word of a proof written as one term: at "Steps and reasons" its sentence
	 * without its word ("This is …, used for …"), at "Everything" the whole of it.
	 */
	const termAt = (p: NonNullable<NonNullable<ReadBlock['statement']>['proof']>): Say | null =>
		prefs.level === 'steps' ? null : prefs.level === 'reasons' ? p.say : [...p.lead, ...p.say];
	/**
	 * The rows of a proof's picture that no block of the page reads: a proof written as one term
	 * on the statement's lines (`:= irrational_sqrt_natCast_iff.mpr hp.not_isSquare`), whose
	 * block is the statement's. They are drawn under the statement's start.
	 */
	const looseRows = (it: ReadBlock): Row[] => {
		const pic = it.block.decl ? pictures.get(it.block.decl) : undefined;
		if (!pic || it.block.kind !== 'statement') return [];
		return pic.moves.rows
			.filter((m) => m.at >= 0 && m.row && !blockOfRow.has(m.row.id))
			.map((m) => m.row!);
	};
	/** A statement whose one-term proof the picture draws: the reading says the statement alone. */
	const unproved = (it: ReadBlock): ReadBlock =>
		it.statement?.proof &&
		[...it.block.rows, ...looseRows(it)].some((r) =>
			pictures.get(it.block.decl!)?.column.byRow.has(r.id)
		)
			? { ...it, statement: { ...it.statement, proof: undefined } }
			: it;
	/** Some proof on the page has a part that waits: the caption says what the dotted line is. */
	const someWait = $derived([...pictures.values()].some((p) => p.column.rails.length > 0));

	/** The width of the sheet the picture stands in: the picture's rule depends on it. */
	let sheetWidth = $state(0);
	/** After which item a proof ends: there its picture stands, when the proof is worth one. */
	const ends = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Map<number, ProofModel>();
		// the last block of each proof: comments between its steps belong to no declaration
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const last = new Map<string, number>();
		items.forEach((it, i) => {
			if (!('fold' in it) && it.block.decl && it.model) last.set(it.block.decl, i);
		});
		for (const i of last.values()) {
			const it = items[i] as ReadBlock;
			if (movesWorth(it.model!, sheetWidth ? { width: sheetWidth } : {})) out.set(i, it.model!);
		}
		return out;
	});
	/** Only a file's first module doc is its introduction; a later one is the author's words. */
	const firstModuleDoc = $derived(
		items
			.flatMap((it) => ('fold' in it ? it.inner : [it]))
			.find((it) => it.block.kind === 'moduleDoc')?.block.from
	);
	/** The first picture the page shows; each one after it says only that it is the same kind of picture. */
	const firstPicture = $derived(
		Math.min(
			...[...ends.keys()].filter((i) => {
				const d = (items[i] as ReadBlock).block.decl;
				return d ? movesShown(d) : false;
			})
		)
	);
	/** Each step's row id to the first line of the block that reads it. */
	const blockOfRow = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on every change, never mutated after
		const out = new Map<string, number>();
		for (const it of items) {
			if ('fold' in it) continue;
			for (const s of it.steps) out.set(s.row.id, it.block.from);
			for (const r of it.block.rows) if (!out.has(r.id)) out.set(r.id, it.block.from);
		}
		return out;
	});
	/** The block a press in the picture points to: tinted for a moment. */
	let picked = $state<number | null>(null);
	let pickTimer: ReturnType<typeof setTimeout> | undefined;
	function pick(rowId: string) {
		const from = blockOfRow.get(rowId);
		if (from === undefined) return;
		document.querySelector(`[data-from="${from}"]`)?.scrollIntoView({ block: 'start' });
		picked = from;
		clearTimeout(pickTimer);
		pickTimer = setTimeout(() => (picked = null), 1100);
	}

	const painter = $derived(new Painter(data));
	const declOf = $derived(new Map(data.declarations.map((d) => [d.name, d])));
	const opened = new SvelteSet<number>();

	// every formula of the reading finds its pieces, so one typesetter sets them all
	const pieceIndex = $derived(subtermIndex(data));
	setPieces({
		terms: (text) => pieceIndex.get(text),
		hyp: (id) => data.hyps[id],
		pointVar: () => {},
		get pointed() {
			return null;
		}
	});

	/**
	 * A link to a line (`#L12`, a guide's note) whose line is inside a folded part:
	 * the part unfolds first, then the page goes to the line.
	 */
	async function toLine(e: MouseEvent) {
		const a = (e.target as Element | null)?.closest?.('a[href^="#L"]');
		if (!a) return;
		const n = Number(/^#L(\d+)$/u.exec(a.getAttribute('href') ?? '')?.[1]);
		if (!n) return;
		const i = items.findIndex((it) => 'fold' in it && it.from <= n && n <= it.to);
		if (i < 0 || opened.has(i)) return;
		e.preventDefault();
		opened.add(i);
		await tick();
		const line = document.getElementById(`L${n}`);
		if (!line) return;
		history.pushState(null, '', `#L${n}`);
		line.scrollIntoView({ block: 'start' });
	}

	onMount(() => {
		lens.load();
		prefs.learn = learn;
		prefs.load();
	});
</script>

{#if !embedded}<Bar />{/if}
<svelte:element
	this={embedded ? 'div' : 'main'}
	class={['page', learn && 'learn', embedded && 'embedded']}
	data-view={embedded ? 'side' : prefs.view}
	data-level={embedded ? SHELF_LEVEL : prefs.level}
>
	{#if head}<div class="edge">{@render head()}</div>{/if}
	<!-- a press on a line's link is handled here, for the links of every note below -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="sheet" onclick={toLine} bind:this={sheet}>
		{#if picturing && sheet}<PicLines {sheet} pictures={[...pictures.values()]} />{/if}
		<!-- the sheet's width, read from a box of no height: a change of the page's height
		     (a formula set in the form that fits, at once, before it is drawn) is no change
		     of this box, so the observer behind the binding has nothing it cannot report -->
		<div class="width" bind:clientWidth={sheetWidth}></div>
		{#each items as it, i (i)}
			{#if 'fold' in it}
				<section class="pair fold" data-fold={it.kind}>
					<div class="lean-cell">
						<button
							type="button"
							class="press"
							aria-expanded={opened.has(i)}
							onclick={() => (opened.has(i) ? opened.delete(i) : opened.add(i))}
						>
							{opened.has(i) ? S.foldClose : S.foldOpen(it.to - it.from + 1)}
						</button>
					</div>
					<div class="read-cell">
						<p class="foldsay">
							{it.say}
							{#if it.names.length && it.kind === 'unread'}
								{S.foldNames}
								{#each it.names.slice(0, 3) as n, k (k)}<code>{n}</code>{k <
									Math.min(3, it.names.length) - 1
										? ', '
										: it.names.length > 3
											? ' '
											: '.'}{/each}
								{#if it.names.length > 3}{S.foldMoreNames(it.names.length - 3)}{/if}
							{/if}
						</p>
					</div>
				</section>
				{#if opened.has(i)}
					{#if it.kind === 'header'}
						{#each it.inner as r (r.block.from)}{@render one(r)}{/each}
					{:else}
						<section class="pair">
							<div class="lean-cell">
								{#each it.blocks as b (b.from)}
									<LeanCode text={b.text} from={b.from} {painter} {data} numbers={!embedded} />
								{/each}
							</div>
						</section>
					{/if}
				{/if}
			{:else}
				{@const intro = intros.get(i)}
				{#if intro && prefs.view !== 'lean' && !embedded}
					<section class={['intro-row', intro.length === 1 && 'one']} data-intro>
						{#each intro as g, k (k)}<GuideNote {g} />{/each}
					</section>
				{/if}
				{@render one(it)}
				{@const m = ends.get(i)}
				{#if m && it.block.decl && movesShown(it.block.decl) && (embedded || (prefs.view !== 'lean' && !picturing))}
					<section class="moves-row" data-moves={it.block.decl}>
						<Moves model={m} onpick={pick} again={i > firstPicture} />
					</section>
				{/if}
			{/if}
		{/each}
	</div>
	{#if foot}<div class="edge">{@render foot()}</div>{/if}
</svelte:element>

{#snippet picRows(
	it: ReadBlock,
	pic: {
		decl: string;
		moves: MovesT;
		column: Column;
		marks: Map<string, Span[]>;
	},
	rows: Row[] = it.block.rows
)}
	{@const said = new Map(it.steps.map((s) => [s.row.id, s]))}
	{@const term = it.statement?.proof}
	{#each rows as r (r.id)}
		{@const mr = pic.column.byRow.get(r.id)}
		{@const s = said.get(r.id)}
		{#if mr}
			<PicRow
				decl={pic.decl}
				row={mr}
				left={pic.column.place.get(mr.at) ?? []}
				waiting={pic.column.waiting.get(mr.at) ?? 0}
				marks={pic.marks}
				sentence={s ? sentenceAt(s) : term ? termAt(term) : null}
			/>
		{:else if s && !s.part && s.kind !== 'part' && !pic.moves.folded.has(r.id)}
			<!-- a step the picture has no row for: its word alone -->
			<PicRow decl={pic.decl} row={null} left={[]} kind={s.kind} sentence={sentenceAt(s)} />
		{/if}
	{/each}
{/snippet}

{#snippet one(it: ReadBlock)}
	{#if it.block.kind === 'moduleDoc' && prefs.view !== 'lean'}
		<section class="prose-row" class:authors>
			{#if authors}
				<p class="who">
					<MessageSquareText size={14} strokeWidth={1.75} aria-hidden="true" />
					{it.block.from === firstModuleDoc ? S.authorsIntro : S.authorsWords}
				</p>
			{/if}
			<Prose text={commentWords(it.block.comment?.text ?? it.block.text)} />
		</section>
	{:else}
		{@const b = it.block}
		{@const pic = picturing && b.decl ? pictures.get(b.decl) : undefined}
		<section
			class={['pair', picked === b.from && 'picked']}
			id={b.kind === 'statement' && b.decl ? `decl-${b.decl}` : undefined}
			data-from={b.from}
			data-kind={b.kind}
			style:--depth={b.depth}
		>
			<div class="lean-cell">
				<LeanCode
					text={b.text}
					from={b.from}
					{painter}
					{data}
					decl={b.decl ? declOf.get(b.decl) : undefined}
					numbers={!embedded}
				/>
			</div>
			<div class={['read-cell', pic && 'pic-cell']}>
				{#if pic && b.kind !== 'statement'}
					{@render picRows(it, pic)}
				{:else if reading}{@render reading(it)}{:else}<Reading
						r={pic ? unproved(it) : it}
						docs={!learn}
						words={!embedded}
						level={embedded ? SHELF_LEVEL : undefined}
					/>{/if}
				{#if pic && b.kind === 'statement'}
					{#if pic.decl === firstPictured}
						<PicKey
							uses={[...pictures.values()].some((p) => p.moves.rows.some((r) => r.uses.length))}
							crossing={[...pictures.values()].some((p) =>
								p.moves.rows.some((r) => r.known.some((k) => k.proved))
							)}
							waits={someWait}
							went={markedAs('went')}
							came={markedAs('came')}
						/>
					{/if}
					<div class="pic-head" data-pic-head>
						<span class="known-head">{SHAPE.known}</span>
						<span>{SHAPE.step}</span>
						<span>{SHAPE.left}</span>
					</div>
					<PicRow
						decl={pic.decl}
						row={pic.moves.rows[0]}
						left={pic.column.place.get(-1) ?? []}
						marks={pic.marks}
					/>
					<!-- a proof written as one term on the statement's lines: its step in the picture -->
					{@render picRows(it, pic, [...it.block.rows, ...looseRows(it)])}
				{/if}
			</div>
		</section>
	{/if}
{/snippet}

<style>
	.page {
		max-width: 1500px;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 4rem;
	}
	.learn {
		max-width: 1240px;
	}
	.embedded {
		max-width: none;
		margin: 0;
		padding: 0;
	}
	/* a proof's picture: its own measure, the space of a declaration above and below */
	.moves-row {
		max-width: 76rem;
		padding: 1.25rem 0.5rem;
	}
	/*
	 * the guide's notes about a whole theorem: an introduction above it, across the page,
	 * on the page's two columns (the first on the Lean's, the second on the reading's, row
	 * by row); one note alone stands on the reading's column: it is reading
	 */
	.intro-row {
		display: grid;
		grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
		gap: 0.75rem 2rem;
		padding: 1rem 0.5rem 0.75rem;
	}
	.intro-row > :global(.guide) {
		max-width: 34rem;
	}
	.intro-row.one > :global(.guide) {
		grid-column: 2;
	}
	[data-view='reading'] .intro-row {
		grid-template-columns: minmax(0, 1fr);
		max-width: 34rem;
	}
	[data-view='reading'] .intro-row.one > :global(.guide) {
		grid-column: auto;
	}
	/* the title, notices and foot keep the left edge of the code and the prose */
	.edge {
		padding: 0 0.5rem;
	}
	.learn .prose-row {
		max-width: 68ch;
		font-size: 1.04rem;
	}
	.sheet {
		position: relative;
		display: flex;
		flex-direction: column;
	}
	.width {
		height: 0;
	}
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
		column-gap: 2rem;
		padding: 6px 0.5rem;
		border-radius: var(--r-small, 4px);
	}
	.pair {
		scroll-margin-top: calc(var(--bar-h, 3rem) + 0.5rem);
	}
	.pair:hover,
	.pair.picked {
		background: var(--paper-2);
	}
	/* a nested step steps in, but never by more than a quarter of the column */
	.read-cell {
		padding-left: min(calc(var(--depth, 0) * 1.25rem), 25%);
		min-width: 0;
	}
	.lean-cell {
		min-width: 0;
	}
	.pair[data-kind='statement'] {
		margin-top: 0.6rem;
	}
	/* at "Steps" the rows close up, so that the Lean reads nearly as the file does */
	[data-level='steps'] .pair {
		padding-top: 1px;
		padding-bottom: 1px;
	}
	[data-view='reading'] .pair {
		grid-template-columns: minmax(0, 1fr);
		max-width: 46rem;
	}
	[data-view='reading'] .lean-cell {
		display: none;
	}
	[data-view='lean'] .pair {
		grid-template-columns: minmax(0, 1fr);
		padding-top: 0;
		padding-bottom: 0;
	}
	[data-view='lean'] .read-cell {
		display: none;
	}
	[data-view='lean'] .pair[data-kind='statement'] {
		margin-top: 0;
	}
	/* "Lean and picture": the picture's lanes line up from row to row, at no depth */
	.read-cell.pic-cell {
		padding-left: 0;
	}
	/* the picture's lines pass behind what is not the picture (an author's comment, a note):
	   its text stands on the page's ground; and no row is tinted on pointing, so the ground
	   is one */
	[data-view='picture'] .read-cell:not(.pic-cell) > :global(*),
	[data-view='picture'] .prose-row > :global(*),
	[data-view='picture'] .intro-row > :global(*) {
		position: relative;
		z-index: 1;
		background: var(--paper);
	}
	[data-view='picture'] .pair:hover {
		background: none;
	}
	[data-view='picture'] .pair {
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.2fr);
	}
	.pic-head {
		display: grid;
		grid-template-columns: var(--pic-cols);
		column-gap: 2rem;
		margin-top: 0.75rem;
		padding-bottom: 0.3rem;
		border-bottom: 1px solid var(--hairline);
		font-family: var(--sans);
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--ink-2);
	}
	/* (the step lane's words stand in from the tracks of the lines) */
	.pic-head > span:nth-child(2) {
		padding-left: 1.25rem;
	}
	.pic-head .known-head {
		text-align: right;
	}
	.prose-row {
		max-width: 46rem;
		padding: 1rem 0.5rem 0.75rem;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.35em;
		font-size: 0.82em;
		font-weight: 600;
		color: var(--ink-3);
		margin: 0 0 0.3rem;
	}
	.foldsay {
		margin: 0;
		color: var(--ink-2);
		font-size: 0.93em;
	}
	.foldsay code {
		font-family: var(--mono);
		font-size: 0.88em;
	}
	.press {
		font: inherit;
		font-size: 0.86rem;
		color: var(--ink-2);
		background: none;
		border: var(--line, 1px) solid var(--hairline);
		border-radius: var(--r-small, 4px);
		padding: 0.15rem 0.55rem;
		cursor: pointer;
		margin-bottom: 0.4rem;
	}
	.press:hover {
		color: var(--ink);
		border-color: var(--hairline-strong);
	}
	@media (max-width: 899px) {
		.pair {
			grid-template-columns: minmax(0, 1fr);
			row-gap: 0.5rem;
			padding: 0.6rem 0.25rem;
		}
		/* one column: a little more room, so that each reading stays with the Lean above it */
		[data-level='steps'] .pair {
			padding-top: 0.3rem;
			padding-bottom: 0.3rem;
		}
		.page {
			padding: 1rem 0.75rem 3rem;
		}
		.embedded {
			padding: 0;
		}
		.edge {
			padding: 0 0.25rem;
		}
		.intro-row {
			grid-template-columns: minmax(0, 1fr);
			padding-left: 0.25rem;
			padding-right: 0.25rem;
		}
		.intro-row.one > :global(.guide) {
			grid-column: auto;
		}
		[data-view='picture'] .pair {
			grid-template-columns: minmax(0, 1fr);
		}
		.pic-head {
			display: none;
		}
		/* on a phone, half a step per level, six levels at most: the reading keeps its width */
		.read-cell {
			padding-left: calc(min(var(--depth, 0), 6) * 0.5rem);
		}
	}
</style>
