<script lang="ts">
	import { resolve } from '$app/paths';
	import { WORDS, namespacesOf } from '#lib/derive/index.js';
	import { exerciseOf } from '#lib/data/book.js';
	import AuthorWords from '#lib/ui/AuthorWords.svelte';
	import Name from '#lib/ui/Name.svelte';
	import Shape from '#lib/ui/Shape.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import { setNames } from '#lib/ui/context.js';
	import { declLabel, splitName } from '#lib/ui/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.summary);
	const heading = $derived(data.title ?? s.file);
	const book = $derived(data.book);
	/** A book's text file: its declarations with `sorry` are the exercises. */
	const exercises = $derived(book?.part === 'text' ? s.decls.filter((d) => d.sorry).length : 0);

	setNames({
		get current() {
			return data.names;
		}
	});
</script>

<svelte:head>
	<title>{heading} · vlean</title>
</svelte:head>

<SiteHeader crumbs={[{ label: heading }]} />

<main>
	<header>
		<h1>{heading}</h1>
		{#if book}
			<p class="book">
				<a href="{resolve('/')}#book-{book.book}">{book.bookTitle}</a>, {WORDS.book.by(
					book.authors
				)}
				{#if book.other}
					<span class="dot">·</span>
					<a href={resolve('/read/[file]', { file: book.other })}>
						{book.part === 'text' ? WORDS.book.solutionsFile : WORDS.book.textOf}
					</a>
				{/if}
			</p>
		{/if}
		<p class="path">
			<code>{data.path}</code> <span class="dot">·</span> Lean {s.leanVersion}
			{#if exercises}<span class="dot">·</span>
				<span class="exercises">{WORDS.exercises(exercises)}</span>{/if}
		</p>
	</header>

	{#if s.moduleDoc}
		<div class="opening">
			<AuthorWords text={s.moduleDoc} label={WORDS.moduleDoc} />
		</div>
	{/if}

	<ol class="decls">
		{#each s.decls as d (d.name)}
			{@const n = splitName(d.name)}
			{@const href = resolve('/read/[file]/[decl]', { file: s.file, decl: d.name })}
			{@const ex = exerciseOf(book, d.name, d.sorry)}
			{#each d.sections as sec, i (i)}
				<li class="section">
					<AuthorWords text={sec} label={WORDS.moduleDoc} namespaces={namespacesOf(d.name)} />
				</li>
			{/each}
			<li class="decl">
				<span class="head">
					<span class="kind">{d.kind}</span>
					{#if ex.exercise}<span class="exercise">{WORDS.exercise}</span>{/if}
					<a class="name" {href}>
						<span class="ns"><Name name={n.ns} /></span><Name name={n.last} />
					</a>
					<span class="line">line {d.firstLine}</span>
				</span>
				{#if d.docstring}
					<AuthorWords
						text={d.docstring}
						label={WORDS.fromSource}
						namespaces={namespacesOf(d.name)}
					/>
				{/if}
				<div class="stmt"><Shape statement={d.statement} skeleton={d.skeleton} /></div>
				<a class="proof" {href}>
					{#if d.mode === 'none'}
						no proof steps recorded
					{:else}
						proof, <span title={WORDS.stepDef}>{WORDS.steps(d.steps)}</span>
					{/if}
				</a>
				{#if ex.solution}
					<a
						class="pair"
						href={resolve('/read/[file]/[decl]', {
							file: ex.solution.file,
							decl: ex.solution.decl
						})}
					>
						{WORDS.solutionFromBook}
					</a>
				{/if}
				{#each ex.solves as x (x.decl)}
					<span class="pair">
						{WORDS.solves}
						<a href={resolve('/read/[file]/[decl]', { file: x.file, decl: x.decl })}>
							<Name name={declLabel(x.decl)} />
						</a>
						{WORDS.solvesIn}
					</span>
				{/each}
			</li>
		{/each}
	</ol>
</main>

<style>
	main {
		max-width: 50rem;
		margin: 0 auto;
		padding: 3rem 1.5rem 5rem;
	}
	h1 {
		margin: 0;
		font-family: var(--serif);
		font-weight: 400;
		font-size: 2.4rem;
	}
	.path {
		margin: 0.4rem 0 2rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
	}
	.path code {
		font-family: var(--mono);
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.3rem;
	}
	.opening {
		margin: 0 0 2.25rem;
		max-width: 40rem;
	}
	.decls {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--hairline);
	}
	.decls li {
		border-bottom: 1px solid var(--hairline);
	}
	.section {
		padding: 1.6rem 0 1.2rem;
		max-width: 40rem;
	}
	.decl {
		display: grid;
		gap: 0.6rem;
		padding: 1.2rem 0.25rem 1.25rem;
		color: var(--ink);
	}
	.decl > :global(.words) {
		max-width: 40rem;
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		min-width: 0;
	}
	.kind {
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
		flex: none;
	}
	.name {
		font-family: var(--serif);
		font-size: 1.2rem;
		min-width: 0;
		color: var(--ink);
		text-decoration: none;
	}
	.name:hover {
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 4px;
	}
	.ns {
		color: var(--ink-3);
	}
	.line {
		margin-left: auto;
		flex: none;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
	}
	.stmt {
		min-width: 0;
	}
	.book {
		margin: 0.5rem 0 0;
		font-family: var(--serif);
		font-size: 1.05rem;
		color: var(--ink-2);
	}
	.book a {
		color: var(--ink);
	}
	.exercises {
		color: var(--gold-ink);
	}
	.exercise {
		flex: none;
		padding: 0 0.4rem;
		border-radius: 3px;
		background: var(--gold-bg);
		color: var(--gold-ink);
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.04em;
	}
	.pair {
		justify-self: start;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.pair a {
		color: var(--ink);
		font-family: var(--serif);
	}
	.proof {
		justify-self: start;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	@media (max-width: 40rem) {
		main {
			padding: 2rem 1rem 4rem;
		}
		.line {
			display: none;
		}
	}
</style>
