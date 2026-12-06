<!--
	One row of the picture beside the Lean (the view "Lean and picture", a trial): what
	the proof comes to know at this step (left), the step in its icon and word (middle),
	what is left to prove when the step changes it (right). The lines between rows (a
	fact to the step that uses it, a thread of what is left to prove) are drawn over the
	whole page by the page (PicLines.svelte), from the `data-pid` and `data-pstep` here.
-->
<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Flag from '@lucide/svelte/icons/flag';
	import { KIND_WORDS, SHAPE, type ReadKind, type Say as SayT } from '#lib/reading/sentences.js';
	import Say from '#lib/side/Say.svelte';
	import StepName from './StepName.svelte';
	import { KIND_ICONS } from '#lib/side/kinds.js';
	import type { KnownBox, LeftBox, MoveRow } from './moves';
	import { withMarks } from './marks';
	import type { Span } from '#lib/derive/index.js';

	let {
		decl,
		row,
		left,
		waiting = 0,
		sentence: given = null,
		kind = null,
		marks
	}: {
		/** The proof's name: the boxes' ids are unique within it only. */
		decl: string;
		/** The picture's row; null for a step the picture has no row for (its word alone). */
		row: MoveRow | null;
		/** The right lane's boxes drawn here (a waiting part takes its place where its first row comes). */
		left: LeftBox[];
		/** Parts of a split made here that wait: a rail with its count. */
		waiting?: number;
		/**
		 * Under the step's word: its reason ("Steps and reasons"), or its whole sentence
		 * ("Everything"). One longer than two lines of the lane runs under the right lane too.
		 */
		sentence?: SayT | null;
		/** For a step with no row of the picture: its kind, for its icon and word. */
		kind?: ReadKind | null;
		/** The proof's change marks, box by box (marks.ts). */
		marks?: Map<string, Span[]>;
	} = $props();

	const k = $derived(row?.kind ?? kind);
	const at = $derived(row ? row.at : null);

	/** A sentence as its letters alone: what a reader would say aloud of it. */
	const letters = (say: SayT) =>
		say
			.map((p) => (p.t === 'math' ? p.f.text : p.s))
			.join('')
			.replace(/[\s.]+/gu, '');
	/**
	 * What stands under the word. Not a reason that only says the step's word again: under
	 * "By `ConcaveOn.sub`" the reason "By `ConcaveOn.sub`." told the reader nothing twice.
	 */
	const sentence = $derived(given && row && letters(given) === letters(row.step) ? null : given);

	/**
	 * A box this row draws and closes too (a claim proved on its own Lean line): its id to the
	 * "Nothing left" that closes it. The tick goes into that box, and no second mark is drawn.
	 */
	const closes = $derived(
		new Map(
			left
				.filter((b) => b.kind === 'done' && b.from && left.some((x) => x.id === b.from))
				.map((b) => [b.from!, b.id] as const)
		)
	);
	const closed = $derived(new Set(closes.values()));
	/**
	 * The known lane in runs: a run of boxes no line touches stands together, side by side
	 * and wrapping, and objects of one type in it share a chip (`x1 x2 : ℝ`, as Lean writes
	 * binders); a box with a line has a line of the lane to itself.
	 */
	const runs = $derived.by(() => {
		const out: { quiet: boolean; chips: { b: KnownBox; names: string[] }[] }[] = [];
		const key = (b: KnownBox) => JSON.stringify(b.say);
		for (const b of row?.known ?? []) {
			const quiet = !!b.quiet;
			const last = out.at(-1);
			if (quiet && last?.quiet) {
				const same =
					b.kind === 'object' && b.name
						? last.chips.find((c) => c.b.kind === 'object' && c.b.name && key(c.b) === key(b))
						: undefined;
				if (same) same.names.push(b.name);
				else last.chips.push({ b, names: [b.name] });
			} else out.push({ quiet, chips: [{ b, names: [b.name] }] });
		}
		return out;
	});
	/**
	 * The facts one step makes known, in one card, a line each, objects first and those of one
	 * type together; each line carries its fact's id, so that its track leaves from that
	 * line's right end. A fact with a line on its left or a note of its own (proved here,
	 * supposed, an induction hypothesis, rewritten in place) keeps its own box.
	 */
	const card = $derived.by(() => {
		const plain = (row?.known ?? []).filter(
			(b) => !b.proved && !b.supposed && !b.hypothesis && !b.from && !b.replaced
		);
		if (plain.length < 2) return null;
		const lines: { b: KnownBox; names: string[] }[] = [];
		const key = (b: KnownBox) => JSON.stringify(b.say);
		for (const b of [...plain].sort((x, y) => +(x.kind !== 'object') - +(y.kind !== 'object'))) {
			const same =
				b.kind === 'object' && b.quiet && b.name
					? lines.find((c) => c.b.kind === 'object' && c.b.quiet && c.b.name && key(c.b) === key(b))
					: undefined;
			if (same) same.names.push(b.name);
			else lines.push({ b, names: [b.name] });
		}
		const ids = new Set(plain.map((b) => b.id));
		return { lines, rest: (row?.known ?? []).filter((b) => !ids.has(b.id)) };
	});
	/** A row with no box at all (its words, and "Nothing left" at most): as tall as its Lean line. */
	const slim = $derived(
		!(row?.known.length ?? 0) &&
			left.every((b) => b.kind === 'done' && !closed.has(b.id)) &&
			!waiting
	);

	/**
	 * Whether the sentence would take more than two lines of the step's lane: its characters
	 * against what two lines of the lane hold at its depth (a serif letter at 0.85rem is about
	 * 0.4rem wide, a letter of code or a formula's sign about 0.5rem).
	 */
	const wide = $derived.by(() => {
		if (!sentence) return false;
		const lane = 10.5 - 1.25 - Math.min(row?.depth ?? 0, 4) * 0.6 - 1.4;
		let rem = 0;
		for (const p of sentence)
			rem += p.t === 'text' ? p.s.length * 0.4 : (p.t === 'code' ? p.s : p.f.text).length * 0.5;
		return rem > 2 * lane;
	});
</script>

<!-- a Lean name in the step's word: whole where it fits the lane -->
{#snippet stepName(s: string)}<StepName {s} />{/snippet}

<div
	class={['prow', !row && 'bare', at === -1 && 'start', slim && 'slim']}
	style:--depth={row?.depth ?? 0}
>
	<div class="pk">
		{#if card}
			<div class="pbox card">
				{#each card.lines as { b, names } (b.id)}
					<div class={['fline', b.kind]} data-pid="{decl}|{b.id}">
						{#if b.name}<code class="name">{names.join(' ')}</code>{/if}<Say
							say={withMarks(b.say, marks?.get(b.id))}
						/>
					</div>
				{/each}
			</div>
			{#each card.rest as b (b.id)}
				<div class={['pbox', b.kind]} data-pid="{decl}|{b.id}">
					{#if b.proved}<span class="note">{SHAPE.provedHere}</span>{/if}
					{#if b.supposed}<span class="note">{SHAPE.supposedHere}</span>{/if}
					{#if b.hypothesis}<span class="note">{SHAPE.hypothesis}</span>{/if}
					<span class="text">
						{#if b.name}<code class="name">{b.name}</code>{/if}<Say
							say={withMarks(b.say, marks?.get(b.id))}
						/>
					</span>
				</div>
			{/each}
		{:else}
			{#each runs as run, i (i)}
				<div class={['run', run.quiet && 'together']}>
					{#each run.chips as { b, names } (b.id)}
						<div class={['pbox', b.kind]} data-pid="{decl}|{b.id}">
							{#if b.proved}<span class="note">{SHAPE.provedHere}</span>{/if}
							{#if b.supposed}<span class="note">{SHAPE.supposedHere}</span>{/if}
							{#if b.hypothesis}<span class="note">{SHAPE.hypothesis}</span>{/if}
							<span class="text">
								{#if b.name}<code class="name">{names.join(' ')}</code>{/if}<Say
									say={withMarks(b.say, marks?.get(b.id))}
								/>
							</span>
						</div>
					{/each}
				</div>
			{/each}
		{/if}
	</div>
	<div class="ps">
		{#if at === -1}
			<span class="start-word">{SHAPE.start}</span>
		{:else if k}
			{@const Icon = KIND_ICONS[k]}
			<span class="head">
				<span class="icon" data-pstep="{decl}|{at ?? ''}">
					<Icon size={15} aria-hidden="true" />
				</span>
				<span class="words" data-pwords="{decl}|{at ?? ''}">
					{#if row}<Say say={row.step} code={stepName} />{:else}{KIND_WORDS[k]}{/if}
					{#if row?.checks}<span class="checks">{SHAPE.checks(row.checks)}</span>{/if}
				</span>
			</span>
			{#if sentence && !wide}<span class="sentence"><Say say={sentence} /></span>{/if}
		{/if}
	</div>
	<div class="pl">
		{#each left as b (b.id)}
			{#if b.kind === 'done'}
				{#if !closed.has(b.id)}
					<!-- no box: a mark on the step word's own line, as tall as it -->
					<span class="done" data-pid="{decl}|{b.id}">
						<CircleCheck size={14} aria-hidden="true" />
						<span>{SHAPE.nothingLeft}</span>
					</span>
				{/if}
			{:else}
				{@const shut = closes.get(b.id)}
				<div class={['pbox', b.kind]} data-pid="{decl}|{b.id}">
					{#if b.label || b.title.length || shut}
						<span class="note">
							{#if b.kind === 'claim'}<Flag size={12} aria-hidden="true" />{/if}
							{#if b.label}<span>{b.label}</span>{/if}
							{#if b.code}<code class="name">{b.code}</code>{/if}
							{#if b.title.length}<span><Say say={b.title} /></span>{/if}
							{#if shut}
								<span class="tick" data-pid="{decl}|{shut}" title={SHAPE.closedHere}>
									<CircleCheck size={13} aria-hidden="true" />
									<span class="sr">{SHAPE.closedHere}</span>
								</span>
							{/if}
						</span>
					{/if}
					<span class="text"><Say say={withMarks(b.say, marks?.get(b.id))} /></span>
				</div>
			{/if}
		{/each}
		{#if waiting}
			<span class="wait" data-pwait="{decl}|{at}">{SHAPE.waiting(waiting)}</span>
		{/if}
	</div>
	{#if sentence && wide}
		<span class="sentence wide"><Say say={sentence} /></span>
	{/if}
</div>

<style>
	.prow {
		display: grid;
		grid-template-columns: var(--pic-cols);
		column-gap: 2rem;
		align-items: start;
		/* the step's words on their Lean line (LeanCode: 0.86rem at 1.55): half of what that line is taller than theirs */
		--on-line: calc((0.86rem * 1.55 - 0.85rem * 1.35) / 2);
		/* a row begins at its Lean line's top; under its boxes, room before the next row's */
		padding: 0 0 0.35rem;
	}
	.prow.slim {
		padding: 0;
	}
	.pk {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.35rem;
		min-width: 0;
	}
	/* boxes no line touches, side by side and wrapping, toward the step */
	.run {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.35rem;
		max-width: 100%;
	}
	.run.together {
		flex-flow: row wrap;
		justify-content: flex-end;
	}
	.pl {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.35rem;
		min-width: 0;
		/* room on the right for the rail of the parts that wait */
		padding-right: 1.25rem;
	}
	.ps {
		min-width: 0;
		padding-left: calc(1.25rem + min(var(--depth), 4) * 0.6rem);
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.35;
		color: var(--ink-2);
	}
	.ps .head {
		display: flex;
		align-items: flex-start;
		gap: 0.4rem;
		padding-top: var(--on-line);
	}
	.ps .icon {
		display: inline-flex;
		flex: none;
		margin-top: 0.05rem;
	}
	.ps .words {
		min-width: 0;
		overflow-wrap: break-word;
	}
	.checks {
		display: block;
		color: var(--ink-3);
	}
	.sentence {
		display: block;
		margin: 0.2rem 0 0 1.4rem;
		font-family: var(--serif);
		font-size: 0.85rem;
		line-height: 1.4;
		color: var(--ink-2);
	}
	/* a long one: under the step's word and on under the right lane, in a row of its own */
	.sentence.wide {
		grid-column: 2 / 4;
		margin: 0.2rem 0 0 calc(1.25rem + min(var(--depth), 4) * 0.6rem + 1.4rem);
		width: fit-content;
	}
	/* where it runs under the right lane, the thread of what is left passes behind its words, as behind a box */
	.sentence.wide {
		position: relative;
		z-index: 1;
		padding: 0 0.25rem 0 0;
		background: var(--paper);
	}
	.start-word {
		display: block;
		padding-top: var(--on-line);
		font-style: italic;
	}
	.pbox {
		position: relative;
		z-index: 1;
		max-width: 100%;
		padding: 0.3rem 0.6rem;
		border: 1px solid var(--hairline-strong);
		border-radius: 6px;
		background: var(--surface);
		color: var(--ink);
		font-family: var(--serif);
		font-size: 0.92rem;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}
	/* one card, a line each; a line reaches the card's right edge, where its track leaves */
	.card {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}
	.fline {
		margin-right: -0.6rem;
		padding-right: 0.6rem;
	}
	.fline.object {
		color: var(--ink-2);
	}
	.pbox .text {
		display: block;
	}
	.pbox.object {
		border-style: dashed;
		background: var(--paper);
		color: var(--ink-2);
	}
	.pbox.claim {
		border-color: var(--gold-line);
	}
	/* "Nothing left": the tick and two words on the step word's line, no box */
	.done {
		position: relative;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: var(--on-line) 0.3rem 0 0;
		background: var(--paper);
		color: var(--green-ink);
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.35;
	}
	.done :global(svg),
	.tick :global(svg) {
		flex: none;
		color: var(--green);
	}
	/* a box closed on the line that drew it: the tick in its corner */
	.tick {
		display: inline-flex;
		margin-left: auto;
		padding-left: 0.4rem;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3rem;
		margin-bottom: 0.15rem;
		font-family: var(--sans);
		font-size: 0.74rem;
		line-height: 1.3;
		color: var(--ink-2);
	}
	.name {
		margin-right: 0.05em;
		font-family: var(--mono);
		font-size: 0.85em;
	}
	.wait {
		align-self: flex-end;
		margin-right: -1.25rem;
		font-family: var(--sans);
		font-size: 0.72rem;
		color: var(--ink-3);
	}
	/* a phone: the three lanes one under the other, the step first */
	@media (max-width: 899px) {
		.prow {
			grid-template-columns: minmax(0, 1fr);
			row-gap: 0.3rem;
			padding: 0.3rem 0;
		}
		.ps {
			order: -1;
			padding-left: calc(min(var(--depth), 4) * 0.6rem);
		}
		.pk,
		.run {
			align-items: flex-start;
		}
		.run.together {
			justify-content: flex-start;
		}
		.pk:empty,
		.pl:empty {
			display: none;
		}
	}
</style>
