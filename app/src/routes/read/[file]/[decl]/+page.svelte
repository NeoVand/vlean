<script lang="ts">
	import { tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { WORDS, type FactLine, type Row } from '#lib/derive/index.js';
	import Board from '#lib/ui/Board.svelte';
	import DeckCard from '#lib/ui/DeckCard.svelte';
	import Formula from '#lib/ui/Formula.svelte';
	import KeysDialog from '#lib/ui/KeysDialog.svelte';
	import LeanDrawer from '#lib/ui/LeanDrawer.svelte';
	import Mark from '#lib/ui/Mark.svelte';
	import Name from '#lib/ui/Name.svelte';
	import ProofRow from '#lib/ui/ProofRow.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import StillToShow from '#lib/ui/StillToShow.svelte';
	import Strip from '#lib/ui/Strip.svelte';
	import { binderText, plural, splitName } from '#lib/ui/format.js';
	import { Reader, type Item } from '#lib/ui/reader.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const model = $derived(data.model);
	const reader = $derived(new Reader(data.model));
	const name = $derived(splitName(model.decl.name));
	const given = $derived(model.given);
	const GIVEN_CAP = 6;
	let givenAll = $state(false);
	let asLean = $state(false);

	/** Wide screens put the board beside the page; narrower ones give it a sheet. */
	const wide = new MediaQuery('min-width: 1180px');

	const drawerRange = $derived(reader.selectedRow?.range ?? null);
	const conclusion = $derived(model.conclusion ?? model.statement);

	$effect(() => {
		const r = reader;
		requestAnimationFrame(() => {
			r.ready = true;
			track();
		});
	});

	let frame = 0;
	function track() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			const limit = 64;
			const rows = document.querySelectorAll<HTMLElement>('[data-row]');
			let top: string | null = null;
			let last: string | null = null;
			for (const el of rows) {
				const b = el.getBoundingClientRect();
				if (b.bottom > limit && b.top < window.innerHeight) {
					top ??= el.dataset.row ?? null;
					last = el.dataset.row ?? null;
				}
			}
			reader.topmost = top;
			reader.window = top && last ? [top, last] : null;
		});
	}

	function rowEl(id: string) {
		return document.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
	}

	async function jump(id: string | null) {
		if (id === null) {
			reader.select(null);
			window.scrollTo({ top: 0 });
			return;
		}
		reader.reveal(id);
		reader.select(id);
		await tick();
		const el = rowEl(id);
		el?.scrollIntoView({ block: 'center' });
		el?.focus({ preventScroll: true });
		track();
	}

	async function follow(id: string | null) {
		if (!id) return;
		await tick();
		const el = rowEl(id);
		el?.focus({ preventScroll: true });
		el?.scrollIntoView({ block: 'nearest' });
		track();
	}

	function onKey(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const t = e.target as HTMLElement;
		if (t.closest('input, textarea, select, [contenteditable], [role="slider"]')) return;
		const onButton = !!t.closest('button');
		switch (e.key) {
			case 'ArrowDown':
			case 'j':
				e.preventDefault();
				void follow(reader.step(1));
				break;
			case 'ArrowUp':
			case 'k':
				e.preventDefault();
				void follow(reader.step(-1));
				break;
			case 'ArrowRight':
				e.preventDefault();
				void follow(reader.right());
				break;
			case 'ArrowLeft':
				e.preventDefault();
				void follow(reader.left());
				break;
			case 'Enter':
				if (onButton || !reader.selectedRow || t.closest('[data-row]')) return;
				e.preventDefault();
				if (reader.selectedRow.children.length) reader.toggle(reader.selectedRow.id);
				break;
			case 'l':
				reader.drawer = !reader.drawer;
				break;
			case '?':
				reader.keys = !reader.keys;
				break;
			case 'Escape':
				if (reader.keys) reader.keys = false;
				else if (reader.drawer) reader.drawer = false;
				else if (reader.sheet) reader.sheet = false;
				else reader.select(null);
				break;
		}
	}

	const factsShown = $derived(
		given ? (givenAll ? given.facts : given.facts.slice(0, GIVEN_CAP)) : ([] as FactLine[])
	);

	function sideOpen(row: Row) {
		return (row.side ?? []).some((s) => reader.open.has(s.id));
	}
	function members(row: Row): Row[] {
		return (row.same?.members ?? []).flatMap((id) => model.byId.get(id) ?? []);
	}
</script>

<svelte:head>
	<title>{name.last} · vlean</title>
</svelte:head>

<svelte:window onscroll={track} onresize={track} onkeydown={onKey} />

{#snippet rowView(item: Item, base: number)}
	{@const row = item.row}
	{#if row.same && !reader.decks.has(row.same.lead)}
		<DeckCard
			lead={row}
			members={members(row)}
			selected={reader.selected === row.id}
			onSelect={(id: string) => reader.select(reader.selected === id ? null : id)}
			onExpand={(lead: string) => reader.toggleDeck(lead)}
		/>
	{:else}
		<ProofRow
			{row}
			{base}
			animate={reader.ready}
			open={reader.open.has(row.id)}
			selected={reader.selected === row.id}
			leanShown={reader.leanShown.has(row.id)}
			sideOpen={sideOpen(row)}
			onToggle={(id: string) => reader.toggle(id)}
			onSelect={(id: string) => reader.select(reader.selected === id ? null : id)}
			onLean={(id: string) => reader.toggleLean(id)}
			onSide={(r: Row) => reader.toggleSide(r)}
		>
			{#snippet side()}
				{#each item.side as inner (inner.row.id)}
					{@render rowView(inner, row.depth + 1)}
				{/each}
			{/snippet}
		</ProofRow>
	{/if}
{/snippet}

<SiteHeader
	crumbs={[
		{ label: data.file, href: resolve('/read/[file]', { file: data.file }) },
		{ label: model.decl.name, mono: true }
	]}
>
	{#snippet actions()}
		<button
			class={['head-button', reader.keys && 'on']}
			aria-pressed={reader.keys}
			title="Keys (?)"
			onclick={() => (reader.keys = !reader.keys)}
		>
			?
		</button>
		<button
			class={['head-button', 'lean-button', reader.drawer && 'on']}
			aria-pressed={reader.drawer}
			title="Lean source (l)"
			onclick={() => (reader.drawer = !reader.drawer)}
		>
			Lean
		</button>
	{/snippet}
</SiteHeader>

<div class="sticky">
	<div class="layout bar-row">
		<div class="page-col">
			<StillToShow statement={conclusion} chain={reader.chain} onJump={jump} />
		</div>
	</div>
</div>

<div class="layout">
	<main class="page-col">
		<header class="statement">
			<p class="kind">{model.decl.kind}</p>
			<h1 class="decl-name">
				{#if name.ns}<span class="ns"><Name name={name.ns} /></span>{/if}<span class="last">
					<Name name={name.last} />
				</span>
			</h1>

			{#if given}
				<div class="given">
					{#if given.objects.length}
						<div class="given-line">
							<span class="gmark"><Mark move="take" /></span>
							<span class="gword">{WORDS.takeAny}</span>
							<span class="gexpr"><Formula f={{ text: binderText(given.objects) }} /></span>
						</div>
					{/if}
					{#if given.facts.length}
						<div class="given-line">
							<span class="gmark"><Mark move="suppose" /></span>
							<span class="gword">{WORDS.suppose}</span>
							{#if given.facts.length === 1}
								<span class="gexpr">
									<Formula f={{ text: `${given.facts[0].name} : ${given.facts[0].type.text}` }} />
								</span>
							{/if}
						</div>
						{#if given.facts.length > 1}
							<div class="given-facts">
								{#each factsShown as l (l.name)}
									<div><Formula f={{ text: `${l.name} : ${l.type.text}` }} /></div>
								{/each}
								{#if given.facts.length > GIVEN_CAP}
									<button class="more" onclick={() => (givenAll = !givenAll)}>
										{givenAll ? 'show fewer' : WORDS.more(given.facts.length - GIVEN_CAP)}
									</button>
								{/if}
							</div>
						{/if}
					{/if}
					{#if given.instances}
						<div class="given-inst">{WORDS.instances(given.instances)}</div>
					{/if}
				</div>
				<p class="to-show">{WORDS.toShow}</p>
			{/if}
			<p class="claim"><Formula f={{ text: conclusion }} /></p>
			{#if model.conclusion !== null}
				<button class="as-lean" aria-expanded={asLean} onclick={() => (asLean = !asLean)}>
					{WORDS.asLeanStates}
				</button>
				{#if asLean}
					<p class="lean-statement"><Formula f={{ text: model.statement }} /></p>
				{/if}
			{/if}
			<p class="meta">
				{#if model.mode === 'none'}
					no proof steps recorded
				{:else}
					<span class="count" title={WORDS.stepDef}>{WORDS.steps(model.steps)}</span>
					<span class="dot">·</span>
					{plural(model.sourceLines, 'line')} of Lean, {model.firstLine}–{model.decl.range[3]}
					<span class="dot">·</span>
					{model.mode === 'term' ? 'term-mode proof' : 'tactic proof'}
				{/if}
			</p>
		</header>

		{#if model.mode === 'none'}
			<pre class="bare">{model.source}</pre>
		{:else}
			<div class="controls" role="toolbar" aria-label="Folding">
				<button onclick={() => reader.foldAll()} disabled={reader.open.size === 0}>Fold all</button>
				<button onclick={() => reader.unfoldLevel()} disabled={!reader.canUnfold}>
					Unfold one more level
				</button>
				<button onclick={() => reader.unfoldAll()} disabled={reader.allOpen}>Unfold all</button>
				<span class="visible">{plural(reader.visible.length, 'row')} shown</span>
			</div>

			<div class="spine" role="tree" aria-label="Proof">
				{#each reader.items as item (item.row.id)}
					{@render rowView(item, 0)}
				{/each}
			</div>
		{/if}

		<nav class="neighbours" aria-label="Other declarations in this file">
			{#if data.prev}
				<a href={resolve('/read/[file]/[decl]', { file: data.file, decl: data.prev })}>
					<span class="dir">previous</span><span class="nm">
						<Name name={splitName(data.prev).last} />
					</span>
				</a>
			{:else}<span></span>{/if}
			{#if data.next}
				<a class="next" href={resolve('/read/[file]/[decl]', { file: data.file, decl: data.next })}>
					<span class="dir">next</span><span class="nm">
						<Name name={splitName(data.next).last} />
					</span>
				</a>
			{/if}
		</nav>
	</main>

	{#if model.mode !== 'none'}
		{#if wide.current}
			<aside class="board-col" aria-label="Board">
				<div class="board-box">
					<Board board={reader.board} />
				</div>
			</aside>
		{/if}
		<div class="strip-col">
			<div class="strip-box">
				<Strip {model} window={reader.window} selected={reader.selected} onJump={jump} />
			</div>
		</div>
	{/if}
</div>

{#if model.mode !== 'none' && !wide.current}
	<section class={['sheet', reader.sheet && 'up']} aria-label="Board">
		<button
			class="handle"
			aria-expanded={reader.sheet}
			onclick={() => (reader.sheet = !reader.sheet)}
		>
			<span class="grip" aria-hidden="true"></span>
			<span class="peek">
				<span class="peek-label">{reader.board.closed ? WORDS.closedGoal : WORDS.toShow}</span>
				<Formula f={reader.board.goals[0]?.target ?? { text: '' }} clip />
			</span>
		</button>
		{#if reader.sheet}
			<div class="sheet-body">
				<Board board={reader.board} />
			</div>
		{/if}
	</section>
{/if}

{#if reader.drawer}
	<LeanDrawer
		source={data.data.source}
		path={data.data.file}
		decl={[model.firstLine, model.decl.range[3]]}
		range={drawerRange}
		onClose={() => (reader.drawer = false)}
	/>
{/if}

{#if reader.keys}
	<KeysDialog onClose={() => (reader.keys = false)} />
{/if}

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 44rem) 22rem 2.75rem;
		column-gap: 2.5rem;
		justify-content: center;
		padding: 0 1.5rem 0 3rem;
	}
	.page-col {
		grid-column: 1;
		min-width: 0;
	}
	.sticky {
		position: sticky;
		top: 0;
		z-index: 10;
		background: rgb(251 248 241 / 0.94);
		backdrop-filter: blur(6px);
		border-bottom: 1px solid var(--hairline);
	}
	main {
		padding-bottom: 6rem;
	}

	.board-col {
		grid-column: 2;
	}
	.board-box {
		position: sticky;
		top: 4.25rem;
		max-height: calc(100vh - 5.25rem);
		overflow-y: auto;
		margin-top: 2.5rem;
		padding: 1rem 1.1rem 1.1rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 8px;
		overscroll-behavior: contain;
	}
	.strip-col {
		grid-column: 3;
	}
	.strip-box {
		position: sticky;
		top: 4.25rem;
		height: calc(100vh - 5.25rem);
		margin-top: 2.5rem;
	}

	.statement {
		padding: 2.5rem 0 1.25rem;
	}
	.kind {
		margin: 0 0 0.35rem;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.decl-name {
		margin: 0 0 1.1rem;
		font-family: var(--serif);
		font-weight: 400;
		font-size: 1.5rem;
		line-height: 1.25;
	}
	.ns {
		color: var(--ink-3);
	}
	.to-show {
		margin: 0.9rem 0 0.15rem;
		font-family: var(--serif);
		font-style: italic;
		font-size: 1.0625rem;
		color: var(--ink-2);
	}
	.claim {
		margin: 0 0 0.35rem;
		font-size: 1.6rem;
		line-height: 1.4;
		color: var(--ink);
	}
	.as-lean,
	.more {
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.as-lean:hover,
	.more:hover {
		color: var(--ink);
	}
	.lean-statement {
		margin: 0.4rem 0 0;
		padding: 0.5rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: var(--radius);
		font-size: 1.05rem;
		line-height: 1.5;
	}
	.meta {
		margin: 0.9rem 0 0;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.count {
		color: var(--ink);
		font-weight: 600;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.35rem;
	}

	.given {
		font-family: var(--serif);
		font-size: 1.0625rem;
		line-height: 1.6rem;
	}
	.given-line {
		display: flex;
		align-items: baseline;
		gap: 0.4rem;
	}
	.gmark {
		width: 1.1rem;
		height: 1.6rem;
		flex: none;
		display: flex;
		align-items: center;
		align-self: flex-start;
	}
	.gword {
		font-style: italic;
		color: var(--ink-2);
		flex: none;
	}
	.gexpr {
		min-width: 0;
	}
	.given-facts,
	.given-inst {
		padding-left: 1.5rem;
		font-size: 1rem;
		line-height: 1.45rem;
	}
	.given-inst {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		padding-top: 0.15rem;
	}

	.controls {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.25rem 1.1rem;
		padding: 0.9rem 0 0.9rem;
		border-top: 1px solid var(--hairline);
		font-family: var(--sans);
		font-size: 0.85rem;
	}
	.controls button {
		border: 0;
		background: none;
		padding: 0;
		color: var(--ink-2);
		cursor: pointer;
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
	}
	.controls button:hover:not(:disabled) {
		color: var(--ink);
		text-decoration-color: var(--ink);
	}
	.controls button:disabled {
		color: var(--ink-3);
		opacity: 0.6;
		text-decoration: none;
		cursor: default;
	}
	.visible {
		margin-left: auto;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
	}

	.spine {
		position: relative;
	}
	.spine :global([data-row]) {
		scroll-margin-top: 4rem;
		scroll-margin-bottom: 4rem;
	}

	.bare {
		margin: 0.15rem 0 0.75rem;
		padding: 0.6rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: var(--radius);
		font-family: var(--mono);
		font-size: 0.78rem;
		line-height: 1.25rem;
		overflow-x: auto;
	}

	.head-button {
		font-family: var(--mono);
		font-size: 0.8rem;
		min-width: 2rem;
		padding: 0.25rem 0.6rem;
		border: 1px solid var(--hairline-strong);
		border-radius: 5px;
		background: var(--surface);
		color: var(--ink);
		cursor: pointer;
	}
	.lean-button {
		margin-left: 0.4rem;
		padding: 0.25rem 0.75rem;
	}
	.head-button:hover {
		border-color: var(--ink-3);
	}
	.head-button.on {
		background: var(--ink);
		color: var(--surface);
		border-color: var(--ink);
	}

	.neighbours {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 3rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--hairline);
		font-family: var(--sans);
	}
	.neighbours a {
		display: flex;
		flex-direction: column;
		text-decoration: none;
		min-width: 0;
	}
	.neighbours .next {
		text-align: right;
	}
	.dir {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--ink-3);
	}
	.nm {
		font-family: var(--serif);
		font-size: 1.05rem;
		color: var(--ink);
	}
	.neighbours a:hover .nm {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* The board's sheet, on screens without room beside the page. */
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 20;
		background: var(--surface);
		border-top: 1px solid var(--hairline-strong);
		box-shadow: 0 -8px 24px rgb(20 49 47 / 0.08);
		border-radius: 12px 12px 0 0;
	}
	.handle {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0.2rem;
		width: 100%;
		padding: 0.35rem 1rem 0.6rem;
		border: 0;
		background: none;
		cursor: pointer;
		text-align: left;
	}
	.grip {
		align-self: center;
		width: 2.5rem;
		height: 4px;
		border-radius: 2px;
		background: var(--hairline-strong);
		margin-bottom: 0.2rem;
	}
	.peek {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		min-width: 0;
		font-size: 1rem;
	}
	.peek-label {
		flex: none;
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
	}
	.sheet-body {
		max-height: 62vh;
		overflow-y: auto;
		padding: 0.25rem 1rem 1.25rem;
		overscroll-behavior: contain;
	}

	@media (max-width: 1179px) {
		.layout {
			grid-template-columns: minmax(0, 46rem) 2.25rem;
			column-gap: 1.75rem;
		}
		.strip-col {
			grid-column: 2;
		}
		main {
			padding-bottom: 8rem;
		}
	}
	@media (max-width: 600px) {
		.layout {
			grid-template-columns: minmax(0, 1fr) 1rem;
			column-gap: 0.6rem;
			padding: 0 0.5rem 0 1.6rem;
		}
		.strip-box {
			margin-top: 1rem;
		}
		.statement {
			padding-top: 1.5rem;
		}
		.decl-name {
			font-size: 1.2rem;
		}
		.claim {
			font-size: 1.3rem;
		}
		.visible {
			display: none;
		}
	}
</style>
