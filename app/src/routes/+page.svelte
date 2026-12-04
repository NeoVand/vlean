<script lang="ts">
	import { resolve } from '$app/paths';
	import { MOVES, MOVE_NAMES, WORDS } from '#lib/derive/index.js';
	import Mark from '#lib/ui/Mark.svelte';
	import Name from '#lib/ui/Name.svelte';
	import StatementSummary from '#lib/ui/StatementSummary.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import { plural, splitName } from '#lib/ui/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** The declaration with the most steps stands for the file on its card. */
	function largest(decls: (typeof data.files)[number]['decls']) {
		return decls.reduce((a, b) => (b.steps > a.steps ? b : a));
	}

	let dragging = $state(false);
</script>

<svelte:head>
	<title>vlean — a visual reader for Lean proofs</title>
</svelte:head>

<SiteHeader />

<main>
	<section class="intro">
		<h1>vlean</h1>
		<p class="lede">
			Read a Lean proof as an argument: each step, what it did to the claim, and the Lean that did
			it.
		</p>
	</section>

	<section aria-labelledby="proofs">
		<h2 id="proofs">Development proofs <span class="by">smallest first</span></h2>
		<ol class="cards">
			{#each data.files as f (f.file)}
				{@const top = largest(f.decls)}
				<li>
					<a class="card" href={resolve('/read/[file]', { file: f.file })}>
						<span class="file">{f.file}</span>
						<span class="counts">
							<span title={WORDS.stepDef}>{WORDS.steps(f.steps)}</span><span class="dot">
								·
							</span>{plural(f.decls.length, 'declaration')}
						</span>
						<span class="decl">
							<span class="ns"><Name name={splitName(top.name).ns} /></span><Name
								name={splitName(top.name).last}
							/>
						</span>
						<span class="stmt"><StatementSummary decl={top} /></span>
					</a>
				</li>
			{/each}
		</ol>
	</section>

	<section
		class={['drop', dragging && 'over']}
		aria-label="Your own Lean"
		ondragover={(e) => {
			e.preventDefault();
			dragging = true;
		}}
		ondragleave={() => (dragging = false)}
		ondrop={(e) => {
			e.preventDefault();
			dragging = false;
		}}
	>
		<p>
			Dropping your own Lean here is not available yet. To read a file of your own, run the
			extractor locally and put its output in <code>app/static/data/</code>:
		</p>
		<pre><code
				>cd spike && ./setup.sh
lake exe extract Path/To/File.lean out/File.json</code
			></pre>
	</section>

	<section class="legend" aria-labelledby="legend">
		<h2 id="legend">Marks</h2>
		<ul>
			{#each MOVES as m (m)}
				<li><Mark move={m} /><span>{MOVE_NAMES[m]}</span></li>
			{/each}
			<li><span class="diamond">◆</span><span>a choice the goal did not force</span></li>
		</ul>
	</section>
</main>

<style>
	main {
		max-width: 60rem;
		margin: 0 auto;
		padding: 3.5rem 1.5rem 5rem;
	}
	.intro h1 {
		margin: 0;
		font-family: var(--serif);
		font-style: italic;
		font-weight: 600;
		font-size: 3rem;
		line-height: 1;
		letter-spacing: -0.01em;
	}
	.lede {
		margin: 0.9rem 0 3rem;
		max-width: 34rem;
		font-family: var(--serif);
		font-size: 1.3rem;
		line-height: 1.45;
		color: var(--ink-2);
	}
	h2 {
		margin: 0 0 1rem;
		font-family: var(--sans);
		font-size: 0.8rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.by {
		font-weight: 400;
		letter-spacing: 0.02em;
		text-transform: none;
		margin-left: 0.5rem;
	}
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.75rem;
	}
	.card {
		display: grid;
		grid-template-columns: 11rem minmax(0, 1fr);
		grid-template-areas:
			'file decl'
			'counts stmt';
		gap: 0.15rem 1.5rem;
		padding: 1rem 1.25rem 1.1rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 8px;
		text-decoration: none;
		color: var(--ink);
		transition: border-color 150ms ease;
	}
	.card:hover {
		border-color: var(--ink-3);
	}
	.file {
		grid-area: file;
		font-family: var(--serif);
		font-size: 1.35rem;
		line-height: 1.6rem;
	}
	.counts {
		grid-area: counts;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.35rem;
	}
	.decl {
		grid-area: decl;
		align-self: end;
		font-family: var(--mono);
		font-size: 0.78rem;
		color: var(--ink-2);
	}
	.ns {
		color: var(--ink-3);
	}
	.stmt {
		grid-area: stmt;
		font-size: 1.1rem;
		line-height: 1.5;
		min-width: 0;
	}

	.drop {
		margin-top: 2.5rem;
		padding: 1.1rem 1.25rem;
		border: 1.5px dashed var(--hairline-strong);
		border-radius: 8px;
		font-family: var(--sans);
		font-size: 0.95rem;
		color: var(--ink-2);
		transition: border-color 150ms ease;
	}
	.drop.over {
		border-color: var(--ink-3);
	}
	.drop p {
		margin: 0 0 0.6rem;
		max-width: 40rem;
		line-height: 1.5;
	}
	.drop pre {
		margin: 0;
		font-family: var(--mono);
		font-size: 0.8rem;
		line-height: 1.4rem;
		color: var(--ink);
		overflow-x: auto;
	}
	.drop code {
		font-family: var(--mono);
		font-size: 0.85em;
	}

	.legend {
		margin-top: 2.5rem;
	}
	.legend ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr));
		gap: 0.45rem 1rem;
		font-family: var(--sans);
		font-size: 0.9rem;
		color: var(--ink-2);
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 0.55rem;
	}
	.diamond {
		width: 14px;
		text-align: center;
		color: var(--gold);
		font-family: var(--math);
	}

	@media (max-width: 40rem) {
		main {
			padding: 2rem 1rem 4rem;
		}
		.intro h1 {
			font-size: 2.4rem;
		}
		.lede {
			font-size: 1.15rem;
			margin-bottom: 2rem;
		}
		.card {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'file' 'counts' 'decl' 'stmt';
		}
		.decl {
			margin-top: 0.5rem;
		}
	}
</style>
