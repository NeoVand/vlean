<!--
	The welcome page (design/side-by-side.md, "The welcome page"): what this is
	in two sentences, a small real proof drawn as the reader draws every proof,
	the two ways in, and the shelf as a plain list from small to large.
-->
<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import type { AssetPath } from '$app/types';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import { WORDS } from '#lib/derive/index.js';
	import { modelsOf } from '#lib/data/load.js';
	import { readFile, type Item, type ReadBlock } from '#lib/reading/read.js';
	import { S } from '#lib/reading/sentences.js';
	import SidePage from '#lib/side/SidePage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/**
	 * The example: one theorem of the tutorial's first chapter, its docstring and its
	 * steps; read from the file the server loaded, so it is drawn when the site is built.
	 */
	const EXAMPLE_DECL = 'Learn.even_add_even';
	const example = $derived.by(() => {
		const file = data.example;
		const items = readFile(file, modelsOf(file), { file: data.exampleFile }).filter(
			(it): it is ReadBlock => !('fold' in it)
		);
		const at = items.findIndex(
			(it) => it.block.kind === 'statement' && it.block.decl === EXAMPLE_DECL
		);
		if (at < 0) return null;
		const doc = items[at - 1]?.block.kind === 'doc' ? [items[at - 1]] : [];
		return {
			data: file,
			items: [...doc, ...items.slice(at).filter((it) => it.block.decl === EXAMPLE_DECL)] as Item[]
		};
	});

	const mil = $derived(data.mil);
</script>

<svelte:head><title>{S.homeTitle}</title></svelte:head>

<main class="home">
	<header class="intro">
		<h1 class="name">vlean</h1>
		<p class="lede">{S.homeWhat}</p>
		<p class="lede">{S.homeHow}</p>
	</header>

	{#if example}
		<section class="example" aria-label={S.homeExample}>
			<p class="caption">
				<span class="wide">{S.homeExample}</span><span class="narrow">
					{S.homeExampleNarrow}
				</span><span class="picture-say">{' ' + S.homeExamplePicture}</span>
			</p>
			<div class="frame">
				<SidePage data={example.data} items={example.items} embedded />
			</div>
		</section>
	{/if}

	<nav class="ways" aria-label={S.homeLearn + ', ' + S.homeRead}>
		<a class="way" href={resolve('/learn')}>
			<GraduationCap size={22} strokeWidth={1.75} aria-hidden="true" />
			<span class="way-title">{S.homeLearn}</span>
			<span class="way-say">{S.homeLearnSay}</span>
		</a>
		<a class="way" href="#proofs">
			<BookOpen size={22} strokeWidth={1.75} aria-hidden="true" />
			<span class="way-title">{S.homeRead}</span>
			<span class="way-say">{S.homeReadSay}</span>
		</a>
	</nav>

	<section class="proofs" id="proofs" aria-labelledby="proofs-title">
		<h2 id="proofs-title">{S.homeProofs}</h2>
		<ol class="list">
			{#each data.proofs as p (p.slug)}
				<li>
					<div class="row-text">
						<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() and the main theorem's anchor -->
						<a
							class="title"
							href={p.main
								? `${resolve('/side/[file]', { file: p.slug })}#decl-${p.main}`
								: resolve('/side/[file]', { file: p.slug })}
						>
							{p.title}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{#if p.says}<p class="says">{p.says}</p>{/if}
					</div>
					<span class="size">{S.homeLines(p.lines)}</span>
				</li>
			{/each}
		</ol>
	</section>

	<section class="more" aria-labelledby="more-title">
		<h3 id="more-title">{S.homeMore}</h3>
		<p class="group">{S.homeBenchmarks}</p>
		<ul class="plain">
			{#each data.benchmarks as f (f.id)}
				<li>
					<a href={resolve('/side/[file]', { file: f.id })}>{f.id}</a>
					<span class="muted">{f.label}</span>
				</li>
			{/each}
		</ul>
		<p class="group" id="book-{mil.id}">
			<cite>{mil.title}</cite>, {WORDS.book.by(mil.authors)}
		</p>
		<ul class="plain">
			{#each mil.sections as s (s.section)}
				<li>
					<span class="num">{s.section}</span>
					<a href={resolve('/side/[file]', { file: s.text.id })}>{s.title}</a>
					{#if s.solutions}<span class="muted">·</span>
						<a href={resolve('/side/[file]', { file: s.solutions.id })}>{S.homeSolutions}</a>{/if}
				</li>
			{/each}
		</ul>
		<div class="attribution">
			<p>
				<cite>{mil.title}</cite>, {WORDS.book.by(mil.authors)}. {WORDS.book.from}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site -->
				<a href={mil.repositoryAt} rel="external">{WORDS.book.source(mil.commit)}</a>.
			</p>
			{#if mil.checkedWith}
				<p>
					{WORDS.book.checked(mil.checkedWith)}
					{#if mil.toolchain}{WORDS.book.states(mil.toolchain)}{/if}
				</p>
			{/if}
			<p>
				{WORDS.book.licence(mil.codeLicense, mil.textLicense)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a static file -->
				<a href={asset(mil.notice as AssetPath)} rel="external">{WORDS.book.notice}</a>
				<span class="muted">·</span>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a static file -->
				<a href={asset(mil.licence as AssetPath)} rel="external">{WORDS.book.licenceFile}</a>
			</p>
		</div>
	</section>

	<footer class="foot">
		<p>
			{S.homeFree}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site -->
			<a href="https://github.com/NeoVand/vlean" rel="external">{S.homeSource}</a>
		</p>
		<p><a href={resolve('/old')}>{S.homeOld}</a></p>
	</footer>
</main>

<style>
	.home {
		max-width: 76rem;
		margin: 0 auto;
		padding: 3rem 1.5rem 4rem;
	}
	.name {
		margin: 0 0 1rem;
		font-family: var(--serif);
		font-style: italic;
		font-weight: 600;
		font-size: 1.6rem;
		line-height: 1;
	}
	.lede {
		max-width: 44rem;
		margin: 0 0 0.6rem;
		font-family: var(--serif);
		font-size: 1.45rem;
		line-height: 1.4;
		color: var(--ink);
	}
	.example {
		margin: 2.25rem 0 2.5rem;
	}
	.caption {
		margin: 0 0 0.6rem;
		color: var(--ink-2);
	}
	.frame {
		border: var(--line) solid var(--hairline-strong);
		padding: 0.75rem 0.5rem;
	}
	/* the example's Lean and reading sit side by side, or one under the other below 900 pixels (as on a proof page) */
	.narrow {
		display: none;
	}
	@media (max-width: 899px) {
		.wide {
			display: none;
		}
		.narrow {
			display: inline;
		}
	}
	/* said only where the picture is drawn: a narrow page has none */
	.example:not(:has(.moves-row)) .picture-say {
		display: none;
	}
	.ways {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
		margin: 0 0 3rem;
	}
	.way {
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: 0.75rem;
		row-gap: 0.25rem;
		align-items: center;
		padding: 1rem 1.1rem;
		border: var(--line) solid var(--hairline-strong);
		color: var(--ink);
		text-decoration: none;
		background: var(--paper);
	}
	.way:hover,
	.way:focus-visible {
		background: var(--paper-2);
	}
	.way-title {
		font-size: 1.15rem;
		font-weight: 600;
	}
	.way-say {
		grid-column: 2;
		color: var(--ink-2);
		line-height: 1.45;
	}
	h2 {
		font-size: 1.3rem;
		margin: 0 0 0.75rem;
	}
	h3 {
		font-size: 1.05rem;
		margin: 2.5rem 0 0.5rem;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.list li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1.5rem;
		padding: 0.7rem 0;
		border-top: var(--line) solid var(--hairline);
	}
	.list li:last-child {
		border-bottom: var(--line) solid var(--hairline);
	}
	.title {
		font-weight: 600;
		font-size: 1.05rem;
		color: var(--ink);
	}
	.says {
		margin: 0.2rem 0 0;
		max-width: 46rem;
		color: var(--ink-2);
		line-height: 1.45;
	}
	.size {
		flex: none;
		color: var(--ink-2);
		font-size: 0.9rem;
		white-space: nowrap;
	}
	.group {
		margin: 1rem 0 0.3rem;
		color: var(--ink-2);
	}
	.plain {
		margin: 0;
		padding-left: 1.2rem;
		line-height: 1.7;
	}
	.num {
		display: inline-block;
		min-width: 2.2em;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--ink-2);
	}
	.attribution {
		margin-top: 0.75rem;
		font-size: 0.88rem;
		color: var(--ink-2);
	}
	.attribution p {
		margin: 0 0 0.3rem;
	}
	.foot {
		margin-top: 3rem;
		padding-top: 1rem;
		border-top: var(--line) solid var(--hairline);
		color: var(--ink-2);
	}
	.foot p {
		margin: 0 0 0.4rem;
	}
	@media (max-width: 720px) {
		.home {
			padding: 2rem 1rem 3rem;
		}
		.lede {
			font-size: 1.2rem;
		}
		.ways {
			grid-template-columns: 1fr;
		}
		.list li {
			flex-direction: column;
			gap: 0.2rem;
		}
		.frame {
			padding: 0.5rem 0.25rem;
		}
	}
</style>
