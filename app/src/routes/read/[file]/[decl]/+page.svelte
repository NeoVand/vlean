<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { WORDS, type FactLine } from '#lib/derive/index.js';
	import Formula from '#lib/ui/Formula.svelte';
	import LeanDrawer from '#lib/ui/LeanDrawer.svelte';
	import Mark from '#lib/ui/Mark.svelte';
	import ProofRow from '#lib/ui/ProofRow.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import StillToShow from '#lib/ui/StillToShow.svelte';
	import { binderText, plural, splitName } from '#lib/ui/format.js';
	import { Reader } from '#lib/ui/reader.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const model = $derived(data.model);
	const reader = $derived(new Reader(data.model));
	const name = $derived(splitName(model.decl.name));
	const given = $derived(model.given);
	const GIVEN_CAP = 6;
	let givenAll = $state(false);
	let givenLean = $state(false);

	const selectedRow = $derived(reader.selected ? model.byId.get(reader.selected) : undefined);
	const drawerRange = $derived(selectedRow?.range ?? null);

	let frame = 0;
	function trackTop() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			const limit = 64;
			const rows = document.querySelectorAll<HTMLElement>('[data-row]');
			let top: string | null = null;
			for (const el of rows) {
				if (el.getBoundingClientRect().bottom > limit) {
					top = el.dataset.row ?? null;
					break;
				}
			}
			const sel = reader.selected
				? document.querySelector(`[data-row="${CSS.escape(reader.selected)}"]`)
				: null;
			if (sel) {
				const r = sel.getBoundingClientRect();
				if (r.bottom < limit || r.top > window.innerHeight) reader.select(null);
			}
			reader.topmost = top;
		});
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
		document
			.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)
			?.scrollIntoView({ block: 'start' });
		document
			.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)
			?.focus({ preventScroll: true });
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && reader.drawer) reader.drawer = false;
	}

	const factsShown = $derived(
		given ? (givenAll ? given.facts : given.facts.slice(0, GIVEN_CAP)) : ([] as FactLine[])
	);
</script>

<svelte:head>
	<title>{name.last} · vlean</title>
</svelte:head>

<svelte:window onscroll={trackTop} onkeydown={onKey} />

<SiteHeader
	crumbs={[
		{ label: data.file, href: resolve('/read/[file]', { file: data.file }) },
		{ label: model.decl.name, mono: true }
	]}
>
	{#snippet actions()}
		<button
			class={['lean-button', reader.drawer && 'on']}
			aria-pressed={reader.drawer}
			onclick={() => (reader.drawer = !reader.drawer)}
		>
			Lean
		</button>
	{/snippet}
</SiteHeader>

<div class="sticky">
	<div class="column">
		<StillToShow statement={model.statement} chain={reader.chain} onJump={jump} />
	</div>
</div>

<main class="column">
	<header class="statement">
		<p class="kind">{model.decl.kind}</p>
		<h1 class="decl-name">
			{#if name.ns}<span class="ns">{name.ns}</span>{/if}<span class="last">{name.last}</span>
		</h1>
		<p class="claim"><Formula f={{ text: model.statement }} /></p>
		<p class="meta">
			{#if model.mode === 'none'}
				no proof steps recorded
			{:else}
				<span class="count">{WORDS.steps(model.steps)}</span>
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
			<button onclick={() => reader.unfoldAll()} disabled={!reader.canUnfold}>Unfold all</button>
			<span class="visible">{plural(reader.visible.length, 'row')} shown</span>
		</div>

		<div class="spine" role="tree" aria-label="Proof">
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
					<button
						class={['tag', givenLean && 'on']}
						aria-expanded={givenLean}
						onclick={() => (givenLean = !givenLean)}
					>
						{model.decl.kind}
					</button>
				</div>
				{#if givenLean}
					<pre class="given-lean">{given.lean}</pre>
				{/if}
			{/if}

			{#each reader.visible as row (row.id)}
				<ProofRow
					{row}
					open={reader.open.has(row.id)}
					selected={reader.selected === row.id}
					leanShown={reader.leanShown.has(row.id)}
					onToggle={(id: string) => reader.toggle(id)}
					onSelect={(id: string) => reader.select(reader.selected === id ? null : id)}
					onLean={(id: string) => reader.toggleLean(id)}
				/>
			{/each}
		</div>
	{/if}

	<nav class="neighbours" aria-label="Other declarations in this file">
		{#if data.prev}
			<a href={resolve('/read/[file]/[decl]', { file: data.file, decl: data.prev })}>
				<span class="dir">previous</span><span class="nm">{splitName(data.prev).last}</span>
			</a>
		{:else}<span></span>{/if}
		{#if data.next}
			<a class="next" href={resolve('/read/[file]/[decl]', { file: data.file, decl: data.next })}>
				<span class="dir">next</span><span class="nm">{splitName(data.next).last}</span>
			</a>
		{/if}
	</nav>
</main>

{#if reader.drawer}
	<LeanDrawer
		source={data.data.source}
		path={data.data.file}
		decl={[model.firstLine, model.decl.range[3]]}
		range={drawerRange}
		onClose={() => (reader.drawer = false)}
	/>
{/if}

<style>
	.column {
		max-width: var(--column);
		margin: 0 auto;
		padding: 0 1.5rem 0 3rem;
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
		margin: 0 0 1rem;
		font-family: var(--serif);
		font-style: italic;
		font-weight: 400;
		font-size: 1.55rem;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	.ns {
		color: var(--ink-3);
	}
	.claim {
		margin: 0 0 0.9rem;
		font-size: 1.6rem;
		line-height: 1.4;
		color: var(--ink);
	}
	.meta {
		margin: 0;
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
	}

	.given {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		padding: 0.3rem 0.5rem 0.6rem 0;
		margin-bottom: 0.3rem;
		border-bottom: 1px dashed var(--hairline);
		font-family: var(--serif);
		font-size: 1.0625rem;
		line-height: 1.6rem;
	}
	.given > :not(.tag) {
		grid-column: 1;
	}
	.given .tag {
		grid-column: 2;
		grid-row: 1;
		align-self: start;
		margin-top: 0.2rem;
	}
	.given-line {
		display: flex;
		align-items: baseline;
		gap: 0.4rem;
	}
	/* Mark and word line up with the rows' node column and body below. */
	.gmark {
		width: calc(2.25rem - 0.4rem);
		height: 1.6rem;
		flex: none;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		padding-right: 0.1rem;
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
		padding-left: 2.25rem;
		font-size: 1rem;
		line-height: 1.45rem;
	}
	.given-inst {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
		padding-top: 0.15rem;
	}
	.more {
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.tag {
		font-family: var(--mono);
		font-size: 0.72rem;
		line-height: 1.2rem;
		color: var(--ink-3);
		background: transparent;
		border: 0;
		border-radius: 4px;
		padding: 0 0.35rem;
		cursor: pointer;
	}
	.tag:hover {
		color: var(--ink);
		background: rgb(20 49 47 / 0.06);
	}
	.tag.on {
		color: var(--surface);
		background: var(--ink);
	}
	.given-lean,
	.bare {
		margin: 0.15rem 0.5rem 0.75rem 2.25rem;
		padding: 0.6rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: var(--radius);
		font-family: var(--mono);
		font-size: 0.78rem;
		line-height: 1.25rem;
		overflow-x: auto;
	}
	.bare {
		margin-left: 0;
	}

	.lean-button {
		font-family: var(--mono);
		font-size: 0.8rem;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--hairline-strong);
		border-radius: 5px;
		background: var(--surface);
		color: var(--ink);
		cursor: pointer;
	}
	.lean-button:hover {
		border-color: var(--ink-3);
	}
	.lean-button.on {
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
		font-style: italic;
		font-size: 1.05rem;
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.neighbours a:hover .nm {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	@media (max-width: 40rem) {
		.column {
			padding: 0 0.75rem 0 1.6rem;
		}
		.statement {
			padding-top: 1.5rem;
		}
		.decl-name {
			font-size: 1.25rem;
		}
		.claim {
			font-size: 1.3rem;
		}
		.visible {
			display: none;
		}
		.gmark {
			width: calc(2rem - 0.4rem);
		}
		.given-facts,
		.given-inst {
			padding-left: 2rem;
		}
	}
</style>
