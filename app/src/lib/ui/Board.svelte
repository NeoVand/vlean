<!--
	The board: where things stand after the selected row. Granted (the context
	as Lean displays it in that goal), the move in the same words as its row,
	and To show (the target). What the step used is at full contrast, what it
	added is outlined, the rest is pale. Read from the goals the extractor saved.
-->
<script lang="ts">
	import { fade } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Board, BoardFact, BoardGoal } from '#lib/derive/index.js';
	import { WORDS, addressOf, joinAdded, sourceText, stateAddress } from '#lib/derive/index.js';
	import { castOf } from '#lib/derive/stage/index.js';
	import { stagesAfter } from '#lib/derive/stage/replay.js';
	import Cast from './Cast.svelte';
	import Formula from './Formula.svelte';
	import GrantedLine from './GrantedLine.svelte';
	import Stage from './Stage.svelte';
	import { lens } from './lens.svelte.js';
	import Mark from './Mark.svelte';
	import Name from './Name.svelte';
	import NameCard from './NameCard.svelte';
	import Shape from './Shape.svelte';
	import { getReader } from './context';
	import { runsBy } from './outline';

	interface Props {
		board: Board;
		/** Draw the stage at the top of the board (narrow screens; wide ones give it a band over the rows). */
		withStage?: boolean;
	}

	let { board, withStage = false }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);

	/** Up to this many granted lines are shown whole; past it, the used and added ones and the latest. */
	const CAP = 12;
	const OPEN_CAP = 4;

	/** The goal tab lives on the reader: the stage's band follows it. */
	const tab = $derived(reader.goalTab);
	let all = $derived.by(() => {
		void board;
		return false;
	});
	let openAll = $derived.by(() => {
		void board;
		return false;
	});
	/** What the chosen step took away: this many names, then a count that opens the rest. */
	const GONE_CAP = 8;
	let goneAll = $derived.by(() => {
		void board;
		return false;
	});

	const goal = $derived<BoardGoal | undefined>(board.goals[tab] ?? board.goals[0]);
	const lit = $derived(board.row !== null);

	/** Facts and objects lit from the stage, a count or a fact between objects (fvar ids). */
	const glow = $derived(reader.glow);
	function onglow(ids: string[] | null) {
		reader.glow = ids ? new Set(ids) : null;
	}
	/** Granted by object (the cast) when the data has typed pieces, unless switched to Lean's order. */
	const typed = $derived(
		!!goal && [...goal.objects, ...goal.facts].some((l) => (l.type.terms?.length ?? 0) > 0)
	);
	const byObject = $derived(typed && !lens.inOrder);
	const cast = $derived(goal && byObject ? castOf(goal) : null);
	const stage = $derived(
		withStage && goal && lens.stage && typed
			? (stagesAfter(reader.model, board.row, board.at?.state).get(goal.key) ?? null)
			: null
	);
	/** A long target with a logical shape is shown as its shape (one switch away from Lean's text). */
	const targetShape = $derived.by(() => {
		if (!goal || board.closed) return null;
		const g = reader.model.data.goals[goal.key];
		if (!g?.targetSkeleton || g.type !== goal.target.text) return null;
		return goal.target.text.includes('\n') || goal.target.text.length > 60
			? g.targetSkeleton
			: null;
	});
	const key = $derived(
		`${board.row?.id ?? 'start'}${board.at ? `@${board.at.state.step}:${board.at.state.side}` : ''}`
	);

	const granted = $derived.by(() => {
		if (!goal) return { shown: [] as BoardFact[], hidden: 0 };
		const list = [...goal.objects, ...goal.facts];
		if (all || list.length <= CAP) return { shown: list, hidden: 0 };
		// a plain Set: built and read inside this derivation only
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const keep = new Set(list.filter((l) => l.used || l.added).map((l) => l.fvarId));
		for (let i = list.length - 1; i >= 0 && keep.size < CAP; i--) keep.add(list[i].fvarId);
		const shown = list.filter((l) => keep.has(l.fvarId));
		return { shown, hidden: list.length - shown.length };
	});
	const factsUsed = $derived(goal ? goal.facts.filter((l) => l.used).length : 0);
	const objectsUsed = $derived(goal ? goal.objects.filter((l) => l.used).length : 0);

	/** "Copied" shows for a moment after a copy button worked. */
	let copied = $state<'link' | 'lean' | null>(null);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	async function copy(which: 'link' | 'lean') {
		const row = board.row;
		if (!row) return;
		const text =
			which === 'link'
				? `${location.origin}${location.pathname}${location.search}#${(board.at ? stateAddress(reader.model, board.at.state) : addressOf(row)) ?? ''}`
				: sourceText(reader.model, row);
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			const area = document.createElement('textarea');
			area.value = text;
			document.body.append(area);
			area.select();
			document.execCommand('copy');
			area.remove();
		}
		copied = which;
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = null), 1600);
	}
	const total = $derived(goal ? goal.objects.length + goal.facts.length : 0);

	function change(node: Element) {
		return fade(node, { duration: prefersReducedMotion.current ? 0 : 180 });
	}
</script>

<div class="board" aria-live="polite">
	<div class="move">
		{#if board.at}
			<!-- a state inside the row: the rule it follows (or precedes), as the author wrote it -->
			<span class="label">{board.at.state.side === 'after' ? WORDS.after : WORDS.before}</span>
			<span class="phrase">
				{#if board.at.place}{@const p = board.at.place}<span class="word">
						{WORDS.ruleAt(board.at.state.side, p.k, p.of, p.source, p.hyp)},
					</span>{/if}
				<code class="code">{board.at.text}</code>
			</span>
		{:else if board.row}
			<span class="label">{WORDS.after}</span>
			<span class="phrase">
				{#if board.row.role === 'step'}<Mark move={board.row.move} />{/if}
				{#if board.row.role === 'header' && board.row.caseTag}<span class="case" data-box="chip">
						{board.row.caseTag}
					</span>{/if}
				{#each board.row.phrase as seg, i (i)}
					{#if seg.k === 'word'}<span class={['word', seg.s === ',' && 'comma']}>{seg.s}</span>
					{:else if seg.k === 'expr'}<Formula f={seg.f} />
					{:else if seg.k === 'name'}<code class="lead">
							{#if seg.full}<NameCard full={seg.full}><Name name={seg.s} /></NameCard>{:else}<Name
									name={seg.s}
								/>{/if}
						</code>
					{:else}<code class="code">{seg.s}</code>{/if}
				{/each}
			</span>
		{:else}
			<span class="label">{WORDS.startOfProof}</span>
		{/if}
	</div>

	{#if board.goals.length > 1}
		<div class="tabs" role="tablist" aria-label="Goals">
			{#each board.goals as g, i (g.key)}
				<button
					role="tab"
					data-box="control"
					data-size="small"
					aria-selected={tab === i}
					class={['tab', tab === i && 'on']}
					onclick={() => (reader.goalTab = i)}
				>
					{g.tag ?? `goal ${i + 1}`}
				</button>
			{/each}
		</div>
	{/if}

	{#if stage}<Stage {stage} {glow} {onglow} />{/if}

	{#if goal}
		<section class="granted" aria-label={WORDS.granted}>
			<h3>
				{WORDS.granted}
				<!-- the counts, in words where the line has room for them and the switch; as numbers where not -->
				<span class="n">
					{total}{#if lit && factsUsed}<span class="dot">·</span><span class="long">
							{WORDS.factsUsed(factsUsed)}
						</span><span class="short">
							{WORDS.factsUsedShort(factsUsed)}
						</span>{/if}{#if lit && objectsUsed}<span class="dot">·</span><span class="long">
							{WORDS.objectsMentioned(objectsUsed)}
						</span><span class="short">{WORDS.objectsMentionedShort(objectsUsed)}</span>{/if}
				</span>
				{#if typed}
					<span
						class="switch"
						role="group"
						aria-label="Arrange"
						data-box="control"
						data-size="small"
						data-joined
					>
						<button
							data-segment
							aria-pressed={byObject}
							onclick={() => lens.inOrder && lens.toggle('inOrder')}
						>
							{WORDS.byObject}
						</button><button
							data-segment
							aria-pressed={!byObject}
							onclick={() => !lens.inOrder && lens.toggle('inOrder')}
						>
							{WORDS.inOrder}
						</button>
					</span>
				{/if}
			</h3>
			{#if cast}
				<Cast {cast} order={[...goal.objects, ...goal.facts]} {lit} {glow} {onglow} {key} />
			{:else if granted.shown.length}
				<ul>
					{#each runsBy(joinAdded(granted.shown), (x) => x.l.added) as run (`${key}:${run.items[0].l.fvarId}`)}
						{#if run.added}
							<!-- what the step added, in rows next to each other: one outline (defect 91) -->
							<li class="added-outline" data-box="formula" data-joined>
								<ul>
									{#each run.items as { l, also } (l.fvarId)}
										<GrantedLine
											{l}
											{also}
											{lit}
											within
											glow={[l, ...also].some((x) => !!glow?.has(x.fvarId))}
										/>
									{/each}
								</ul>
							</li>
						{:else}
							{#each run.items as { l, also } (l.fvarId)}
								<GrantedLine
									{l}
									{also}
									{lit}
									glow={[l, ...also].some((x) => !!glow?.has(x.fvarId))}
								/>
							{/each}
						{/if}
					{/each}
				</ul>
			{:else}
				<p class="none">nothing yet</p>
			{/if}
			{#if !cast && (granted.hidden || all)}
				<button class="more" onclick={() => (all = !all)}>
					{all ? 'show fewer' : WORDS.more(granted.hidden)}
				</button>
			{/if}
			{#if goal.instances}<p class="inst">{WORDS.instances(goal.instances)}</p>{/if}
			{#if lit && goal.gone?.length}
				<!-- what the step took away: no longer granted after it (what-a-step-does.md) -->
				<p class="gone">
					<span class="gone-head">{WORDS.goneWithStep}</span>
					{#each goneAll ? goal.gone : goal.gone.slice(0, GONE_CAP) as g (g.fvarId)}
						<s class="gone-chip" data-box="chip" title="{g.name} : {g.type.text}">{g.name}</s>
					{/each}
					{#if goal.gone.length > GONE_CAP}
						<button class="more" onclick={() => (goneAll = !goneAll)}>
							{goneAll ? 'show fewer' : WORDS.moreArgs(goal.gone.length - GONE_CAP)}
						</button>
					{/if}
				</p>
			{/if}
		</section>

		<section class={['show', board.closed && 'done']} aria-label={WORDS.toShow}>
			<h3>{board.closed ? WORDS.closedGoal : 'To show'}</h3>
			{#key `${key}:${goal.key}`}
				<div class="target" data-box="formula" in:change>
					{#if board.closed}
						<svg class="tick" width="16" height="16" viewBox="0 0 13 13" aria-hidden="true">
							<path
								d="M2.5 7 5.3 9.6 10.6 3.6"
								fill="none"
								stroke="currentColor"
								stroke-width="1.8"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
					{/if}
					{#if targetShape}
						<Shape
							statement={goal.target.text}
							skeleton={targetShape}
							formula={goal.target}
							small
						/>
						{#if lit && goal.target.was}
							<span class="changed" title="{WORDS.wasBefore}: {goal.target.was.text}">
								{WORDS.changedNote}
							</span>
						{/if}
					{:else}
						<Formula f={goal.target} />
					{/if}
				</div>
			{/key}
		</section>
	{/if}

	{#if board.open.length}
		<section class="open" aria-label="Still open">
			<h3>{WORDS.stillOpen(board.open.length)}</h3>
			<ul>
				{#each openAll ? board.open : board.open.slice(0, OPEN_CAP) as g, i (i)}
					<li>
						{#if g.tag}<span class="case" data-box="chip">{g.tag}</span>{/if}
						<Formula f={{ text: g.target }} />
					</li>
				{/each}
			</ul>
			{#if board.open.length > OPEN_CAP}
				<button class="more" onclick={() => (openAll = !openAll)}>
					{openAll ? 'show fewer' : WORDS.more(board.open.length - OPEN_CAP)}
				</button>
			{/if}
		</section>
	{/if}

	{#if board.row}
		<div class="tools">
			<button data-box="control" onclick={() => copy('link')} aria-live="polite">
				{copied === 'link' ? WORDS.copied : WORDS.copyLink}
			</button>
			<button data-box="control" onclick={() => copy('lean')} aria-live="polite">
				{copied === 'lean' ? WORDS.copied : WORDS.copyLean}
			</button>
		</div>
	{/if}
</div>

<style>
	.board {
		display: flex;
		flex-direction: column;
		gap: var(--s-12);
		font-family: var(--serif);
		color: var(--ink);
	}
	/* a heading, and on its line the counts and the switch: the switch never drops to a line of its own */
	h3 {
		display: flex;
		align-items: center;
		gap: var(--s-8);
		margin: 0 0 var(--s-8);
		line-height: 1;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.granted {
		container-type: inline-size;
	}
	.n {
		min-width: 0;
		white-space: nowrap;
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
		font-variant-numeric: tabular-nums;
	}
	.dot {
		margin: 0 var(--s-4);
		color: var(--hairline-strong);
	}
	.short {
		display: none;
	}
	@container (max-width: 380px) {
		.long {
			display: none;
		}
		.short {
			display: inline;
		}
	}
	.move {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		padding-bottom: var(--s-12);
		border-bottom: var(--line) solid var(--hairline);
	}
	.label {
		line-height: 1;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.phrase {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.15rem 0.4rem;
		font-size: 1rem;
		line-height: 1.45rem;
	}
	.phrase :global(.mark) {
		align-self: center;
	}
	.word {
		font-style: italic;
		color: var(--ink-2);
	}
	.word.comma {
		margin-left: -0.4rem;
	}
	.lead,
	.code {
		font-family: var(--mono);
		font-size: 0.78rem;
	}
	.lead {
		color: var(--teal);
	}
	/* a case tag: a chip (app.css, data-box) */
	.case {
		color: var(--case-ink);
		background: var(--case-bg);
		margin-right: var(--s-6);
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	/* a goal's tab: a small control (app.css, data-box) holding a case name, in the mono face */
	.tab {
		--sink: var(--sink-mono);
		font-family: var(--mono);
		font-size: 0.75rem;
		border: var(--line) solid var(--hairline-strong);
		background: var(--surface);
		color: var(--ink-2);
		cursor: pointer;
	}
	.tab.on {
		background: var(--ink);
		border-color: var(--ink);
		color: var(--surface);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* joined small controls (app.css, data-box): one outline */
	/* a joined control (app.css, data-joined): its look is shared with the file page's Outline / Full */
	.switch {
		flex: none;
		margin-left: auto;
		letter-spacing: 0;
		text-transform: none;
		font-weight: 400;
	}
	.none,
	.inst {
		margin: 0.2rem 0 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
	}
	.more {
		margin-top: 0.25rem;
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	/* what the step took away: pale names, struck through, after what is granted */
	.gone {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem;
		margin: 0.45rem 0 0;
		/* its words start where the facts' do, inside their boxes */
		padding-left: calc(var(--inset) + var(--line));
	}
	.gone-head {
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
		margin-right: 0.25rem;
	}
	.gone-chip {
		color: var(--ink-3);
		border-color: var(--hairline-strong);
		border-style: dashed;
		text-decoration: line-through;
		text-decoration-color: color-mix(in srgb, var(--ink-3) 70%, transparent);
	}
	.gone .more {
		margin-top: 0;
	}
	/* beside a goal drawn as a shape: the step changed it (its text, on pointing, says how) */
	.changed {
		flex: none;
		align-self: flex-start;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-style: italic;
		color: var(--violet);
	}
	.show {
		padding-top: var(--s-12);
		border-top: var(--line) solid var(--hairline);
	}
	/* a formula box (app.css, data-box) */
	.target {
		display: flex;
		align-items: baseline;
		gap: var(--s-6);
		font-size: 1.1rem;
		/* whole pixels, the one where the capitals centre (the box audit) */
		line-height: 25px;
		background: var(--surface);
		border: var(--line) solid var(--hairline);
	}
	.done .target {
		background: var(--green-bg);
		border-color: transparent;
		color: var(--green-ink);
	}
	.tick {
		flex: none;
		align-self: center;
		color: var(--green);
	}
	@media (prefers-reduced-motion: no-preference) {
		.tick path {
			stroke-dasharray: 12;
			animation: draw 240ms ease-out both;
		}
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 12;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-8);
		padding-top: var(--s-12);
		border-top: var(--line) solid var(--hairline);
	}
	/* regular controls (app.css, data-box), sharing the line */
	.tools button {
		flex: 1 1 0;
		border: var(--line) solid var(--hairline-strong);
		background: var(--surface);
		font-size: 0.85rem;
		color: var(--ink-2);
		cursor: pointer;
	}
	.tools button:hover {
		border-color: var(--ink-3);
		color: var(--ink);
	}
	.open li {
		font-size: 0.95rem;
		line-height: 1.35rem;
		margin-bottom: 0.25rem;
		color: var(--ink-2);
	}
</style>
