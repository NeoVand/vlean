<script lang="ts">
	import { resolve } from '$app/paths';
	import { WORDS } from '#lib/derive/index.js';
	import Name from '#lib/ui/Name.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import StatementSummary from '#lib/ui/StatementSummary.svelte';
	import { splitName } from '#lib/ui/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.summary);
</script>

<svelte:head>
	<title>{s.file} · vlean</title>
</svelte:head>

<SiteHeader crumbs={[{ label: s.file }]} />

<main>
	<header>
		<h1>{s.file}</h1>
		<p class="path"><code>{s.path}</code> <span class="dot">·</span> Lean {s.leanVersion}</p>
	</header>

	<ol class="decls">
		{#each s.decls as d (d.name)}
			{@const n = splitName(d.name)}
			<li>
				<a href={resolve('/read/[file]/[decl]', { file: s.file, decl: d.name })}>
					<span class="head">
						<span class="kind">{d.kind}</span>
						<span class="name">
							<span class="ns"><Name name={n.ns} /></span><Name name={n.last} />
						</span>
						<span class="line">line {d.firstLine}</span>
					</span>
					<span class="stmt"><StatementSummary decl={d} /></span>
					<span class="proof">
						{#if d.mode === 'none'}
							no proof steps recorded
						{:else}
							proof, <span title={WORDS.stepDef}>{WORDS.steps(d.steps)}</span>
						{/if}
					</span>
				</a>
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
		margin: 0.4rem 0 2.25rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-3);
	}
	.path code {
		font-family: var(--mono);
		font-size: 0.8rem;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.3rem;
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
	a {
		display: grid;
		gap: 0.35rem;
		padding: 1.2rem 0.25rem 1.25rem;
		text-decoration: none;
		color: var(--ink);
	}
	a:hover .name {
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 4px;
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
		font-size: 1.05rem;
		line-height: 1.5;
		min-width: 0;
	}
	.proof {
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
