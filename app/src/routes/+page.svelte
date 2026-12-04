<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { WORDS } from '#lib/derive/index.js';
	import { clothOf } from '#lib/ui/cloth.js';
	import MarksList from '#lib/ui/MarksList.svelte';
	import Name from '#lib/ui/Name.svelte';
	import Shape from '#lib/ui/Shape.svelte';
	import SiteHeader from '#lib/ui/SiteHeader.svelte';
	import Skyline from '#lib/ui/Skyline.svelte';
	import type { AssetPath } from '$app/types';
	import type { PageProps } from './$types';
	import { S } from '#lib/reading/sentences.js';

	let { data }: PageProps = $props();

	/** The book lit together with its tower: pointed at or focused, on the shelf or in the skyline. */
	let lit = $state<string | null>(null);
	const towers = $derived(
		data.books.flatMap((b) =>
			b.tower
				? [
						{
							slug: b.slug,
							title: b.title,
							pair: b.tower
						}
					]
				: []
		)
	);
	const mil = $derived(data.mil);

	/**
	 * Thickness grows with the step count, on a square-root scale so that the
	 * largest proof (over a hundred times the smallest) still fits the shelf,
	 * clamped to a spine that holds a line of type and to a fifth of the shelf.
	 */
	function thickness(steps: number): number {
		return Math.round(Math.min(120, Math.max(30, 20 + 6.5 * Math.sqrt(steps))));
	}
	/** Lying flat on a narrow screen, the same scale, smaller. */
	function flatThickness(steps: number): number {
		return Math.round(Math.min(46, Math.max(22, 16 + 2.2 * Math.sqrt(steps))));
	}

	/** Under thin books the counts alternate between two lines, so neighbours do not collide. */
	const lowCount = $derived.by(() => {
		const out: boolean[] = [];
		data.books.forEach((b, i) => {
			const thin = thickness(b.steps) < 64;
			out.push(thin && i > 0 && thickness(data.books[i - 1].steps) < 64 && !out[i - 1]);
		});
		return out;
	});

	const areas = $derived([...new Set(data.books.map((b) => b.area))]);
	const areaName = (a: string) => (a === 'Archive' ? WORDS.theArchive : a);

	let open = $state<string | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	function show(slug: string, delay = 0) {
		clearTimeout(timer);
		if (delay) timer = setTimeout(() => (open = slug), delay);
		else open = slug;
	}
	function hide(slug: string) {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (open === slug) open = null;
		}, 180);
	}

	/**
	 * Fit a spine title before cutting it: shrink it down to 12 px, then let it
	 * take two lines where the book is thick enough, or thicken the book until
	 * two lines fit; an ellipsis only as a last resort (the full title is on the card).
	 */
	function fitTitle(node: HTMLElement) {
		const book = node.parentElement as HTMLElement;
		const FLOOR = 12;
		const run = () => {
			node.style.fontSize = '';
			node.classList.remove('two');
			const base = parseFloat(getComputedStyle(node).fontSize);
			const vertical = getComputedStyle(node).writingMode.startsWith('vertical');
			const inlineFits = () =>
				vertical
					? node.scrollHeight <= node.clientHeight + 0.5
					: node.scrollWidth <= node.clientWidth + 0.5;
			const across = () => (vertical ? node.offsetWidth : node.offsetHeight);
			const room = (vertical ? book.clientWidth : book.clientHeight) - 4;
			for (let size = base; size >= FLOOR; size -= 0.5) {
				node.style.fontSize = `${size}px`;
				if (inlineFits()) return;
			}
			node.classList.add('two');
			for (let size = base; size >= FLOOR; size -= 0.5) {
				node.style.fontSize = `${size}px`;
				if (inlineFits() && across() <= room && across() < 2.6 * size * 1.1) return;
			}
			// a spine is at least as thick as its title on two lines at the floor size (defect 54),
			// standing or lying flat: the book thickens, and the observer fits the title again
			node.style.fontSize = `${FLOOR}px`;
			const need = Math.ceil(across()) + 6;
			const slot = book.parentElement as HTMLElement;
			const side = vertical ? 'minWidth' : 'minHeight';
			if (inlineFits() && need > parseFloat(slot.style[side] || '0')) {
				slot.style[side] = `${need}px`;
				return;
			}
			node.classList.remove('two');
		};
		run();
		const ro = new ResizeObserver(run);
		ro.observe(book);
		return () => ro.disconnect();
	}

	let dragging = $state(false);
</script>

<svelte:head>
	<title>vlean — a visual reader for Lean proofs</title>
</svelte:head>

<p class="side-notice">
	{S.welcomeNotice}
	<a href={resolve('/side/[file]', { file: 'infinitely-many-primes' })}>{S.welcomeEuclid}</a> ·
	<a href={resolve('/side/[file]', { file: 'cantor' })}>{S.welcomeCantor}</a> ·
	<a href={resolve('/side/[file]', { file: 'sqrt-two-irrational' })}>{S.welcomeSqrt2}</a>.
	{S.welcomeLearn}
	<a href={resolve('/learn')}>{S.welcomeLearnLink}</a>.
</p>
<SiteHeader />

<main>
	<section class="intro">
		<h1>vlean</h1>
		<p class="lede">
			Read a Lean proof as an argument: each step, what it did to the claim, and the Lean that did
			it.
		</p>
	</section>

	<section class="shelf-section" aria-labelledby="proofs">
		<h2 id="proofs">Famous proofs <span class="by">smallest first</span></h2>
		<ol class="shelf" data-texture>
			{#each data.books as b, i (b.slug)}
				{@const pulled = open === b.slug}
				<!-- Hover over the whole slot keeps the card open while the pointer moves onto it;
				     the book link and the card's own controls take keyboard focus. -->
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<li
					class={[
						'slot',
						pulled && 'pulled',
						i >= data.books.length / 2 && 'late',
						lowCount[i] && 'low',
						lit === b.slug && 'lit'
					]}
					style:--w="{thickness(b.steps)}px"
					style:--flat="{flatThickness(b.steps)}px"
					style:--cloth={clothOf(b.area)}
					onmouseenter={() => {
						lit = b.slug;
						show(b.slug, 90);
					}}
					onmouseleave={() => {
						if (lit === b.slug) lit = null;
						hide(b.slug);
					}}
					onfocusin={() => {
						lit = b.slug;
						show(b.slug);
					}}
					onfocusout={(e) => {
						if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) {
							if (lit === b.slug) lit = null;
							hide(b.slug);
						}
					}}
					onkeydown={(e) => {
						if (e.key === 'Escape' && pulled) {
							e.stopPropagation();
							open = null;
						}
					}}
				>
					<a
						class="book"
						data-picture
						href={resolve('/read/[file]', { file: b.slug })}
						aria-describedby={pulled ? `card-${b.slug}` : undefined}
						onclick={(e) => {
							// on a touch screen the first tap pulls the book out; Read opens it
							if (!pulled && matchMedia('(hover: none)').matches) {
								e.preventDefault();
								show(b.slug);
							}
						}}
					>
						<span class="title" {@attach fitTitle}>{b.title}</span>
					</a>
					<span class="count" title={WORDS.stepDef}>{WORDS.steps(b.steps)}</span>
					{#if pulled}
						<div class="book-card" data-box="panel" id="card-{b.slug}">
							<div class="card-title">{b.title}</div>
							<div class="card-name"><Name name={b.main.name} /></div>
							<div class="card-stmt">
								<Shape statement={b.main.statement} skeleton={b.main.skeleton} small />
							</div>
							<div class="card-counts">
								<span title={WORDS.stepDef}>{WORDS.steps(b.steps)}</span>
								{#if b.standsOn !== null}<span class="dot">·</span>{WORDS.standsOn(b.standsOn)}{/if}
							</div>
							{#if b.note}<div class="card-note">{b.note}</div>{/if}
							<a class="read" data-box="control" href={resolve('/read/[file]', { file: b.slug })}>
								{WORDS.read}
							</a>
						</div>
					{/if}
				</li>
			{/each}
		</ol>
		<p class="cloth-key">
			{WORDS.clothIs}
			{#each areas as a, i (a)}<span class="swatch-item">
					<span class="swatch" data-picture style:background={clothOf(a)}></span>{areaName(a)}
				</span>{#if i < areas.length - 1}<span class="sep">, </span>{/if}{/each}
		</p>
	</section>

	{#if towers.length}
		<section class="skyline-section" aria-labelledby="skyline">
			<h2 id="skyline">{WORDS.tower.skyline}</h2>
			<p class="apart">{WORDS.tower.apart}</p>
			<Skyline {towers} {lit} onlight={(slug: string | null) => (lit = slug)} />
		</section>
	{/if}

	<section class="book-shelf" id="book-{mil.id}" aria-labelledby="book-title">
		<h2 id="book-title">{mil.title} <span class="by">{WORDS.book.by(mil.authors)}</span></h2>
		<ol class="sections" data-texture>
			{#each mil.sections as s (s.section)}
				<li class="volume">
					<a class="vol" data-picture href={resolve('/read/[file]', { file: s.text.id })}>
						<span class="num">{s.section}</span>
						<span class="vol-title">{s.title}</span>
						<span class="chapter">{s.chapterTitle}</span>
					</a>
					<span class="vol-foot">
						{#if s.exercises}<span class="ex">{WORDS.exercises(s.exercises)}</span>{/if}
						{#if s.solutions}<a href={resolve('/read/[file]', { file: s.solutions.id })}>
								{WORDS.book.solutions}
							</a>{/if}
					</span>
				</li>
			{/each}
		</ol>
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
				<span class="sep">·</span>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- a static file -->
				<a href={asset(mil.licence as AssetPath)} rel="external">{WORDS.book.licenceFile}</a>
			</p>
		</div>
	</section>

	<section
		data-box="panel"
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

	<section class="benchmarks" aria-labelledby="benchmarks">
		<h2 id="benchmarks">{WORDS.benchmarks}</h2>
		<ul>
			{#each data.benchmarks as f (f.id)}
				<li>
					<a href={resolve('/read/[file]', { file: f.id })}>{f.id}</a>
					<span class="label">{f.label}</span>
				</li>
			{/each}
		</ul>
	</section>

	<section class="legend" aria-labelledby="legend">
		<h2 id="legend">{WORDS.marks}</h2>
		<MarksList />
	</section>
</main>

<style>
	main {
		max-width: 68rem;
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
		margin: 0.9rem 0 2.75rem;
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

	/* the shelf: books stand on a board, thickness by steps */
	.shelf {
		list-style: none;
		margin: 2.5rem 0 0;
		padding: 0 0.25rem;
		display: flex;
		align-items: flex-end;
		gap: 3px;
		height: 300px;
		border-bottom: 7px solid var(--plank);
		box-shadow: 0 1px 0 var(--plank-edge);
	}
	.slot {
		position: relative;
		flex: 0 1 var(--w);
		min-width: 22px;
		height: 270px;
	}
	.book {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border-radius: 3px 3px 1px 1px;
		background:
			linear-gradient(
				to bottom,
				transparent 18px,
				rgb(from var(--sheen) r g b / 0.22) 18px 20px,
				transparent 20px 24px,
				rgb(from var(--sheen) r g b / 0.22) 24px 25px,
				transparent 25px calc(100% - 25px),
				rgb(from var(--sheen) r g b / 0.22) calc(100% - 25px) calc(100% - 24px),
				transparent calc(100% - 24px)
			),
			linear-gradient(
				to right,
				rgb(from var(--shade) r g b / 0.18),
				rgb(from var(--sheen) r g b / 0.07) 22%,
				rgb(from var(--sheen) r g b / 0.1) 50%,
				rgb(from var(--shade) r g b / 0.05) 80%,
				rgb(from var(--shade) r g b / 0.22)
			),
			var(--cloth);
		color: var(--cloth-text);
		text-decoration: none;
		transition:
			translate 180ms ease,
			box-shadow 180ms ease;
	}
	.book:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	/* an engine without relative colours (the sheen and shade are drawn with them) shows the
	   cloth alone: a declaration that holds var() cannot fall back to an earlier one */
	@supports not (color: rgb(from red r g b)) {
		.book {
			background: var(--cloth) !important;
		}
		.vol {
			background: var(--cloth-key) !important;
		}
	}
	.pulled .book {
		translate: 0 -16px;
		box-shadow:
			0 10px 18px color-mix(in srgb, var(--shadow) 22%, transparent),
			0 0 0 1px rgb(from var(--shade) r g b / 0.08);
	}
	.title {
		writing-mode: vertical-rl;
		/* every character turned with the line: a curly apostrophe is not set upright as a dash */
		text-orientation: sideways;
		rotate: 180deg;
		max-height: calc(100% - 64px);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--serif);
		font-size: 0.98rem;
		letter-spacing: 0.01em;
	}
	.title:global(.two) {
		white-space: normal;
		line-height: 1.1;
		text-align: center;
	}
	.count {
		position: absolute;
		top: calc(100% + 14px);
		left: 50%;
		translate: -50% 0;
		white-space: nowrap;
		font-family: var(--sans);
		font-size: 0.72rem;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
	}
	/* the counts of thin books alternate between two lines, so neighbours do not collide */
	.slot.low .count {
		top: calc(100% + 30px);
	}
	/* lit with its tower in the skyline */
	.slot.lit:not(.pulled) .book {
		translate: 0 -8px;
	}
	.slot.lit .count {
		color: var(--ink);
	}

	.skyline-section {
		margin-top: 3rem;
	}
	.apart {
		margin: -0.4rem 0 1rem;
		max-width: 40rem;
		font-family: var(--serif);
		font-size: 1.05rem;
		line-height: 1.45;
		color: var(--ink-2);
	}

	.book-shelf {
		margin-top: 3rem;
		scroll-margin-top: 1rem;
	}
	.sections {
		list-style: none;
		margin: 0;
		padding: 0 0 0.6rem;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: 0.6rem;
		border-bottom: 7px solid var(--plank);
		box-shadow: 0 1px 0 var(--plank-edge);
	}
	.volume {
		display: grid;
		grid-template-rows: 1fr auto;
		gap: 0.35rem;
		min-width: 0;
	}
	.vol {
		display: grid;
		align-content: start;
		gap: 0.3rem;
		min-height: 8.5rem;
		padding: 0.7rem 0.75rem 0.8rem;
		border-radius: 3px 3px 1px 1px;
		background:
			linear-gradient(
				to bottom,
				rgb(from var(--sheen) r g b / 0.16) 0 2px,
				transparent 2px calc(100% - 2px),
				rgb(from var(--shade) r g b / 0.18) calc(100% - 2px)
			),
			var(--cloth-key);
		color: var(--cloth-text);
		text-decoration: none;
		transition: translate 150ms ease;
	}
	.vol:hover {
		translate: 0 -4px;
	}
	.num {
		font-family: var(--sans);
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		opacity: 0.8;
		font-variant-numeric: tabular-nums;
	}
	.vol-title {
		font-family: var(--serif);
		font-size: 1.05rem;
		line-height: 1.2;
	}
	.chapter {
		font-family: var(--sans);
		font-size: 0.75rem;
		opacity: 0.7;
	}
	.vol-foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.2rem 0.6rem;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.vol-foot a {
		color: var(--ink);
	}
	.ex {
		color: var(--gold-ink);
	}
	.attribution {
		margin-top: 1.1rem;
		max-width: 44rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--ink-2);
	}
	.attribution p {
		margin: 0 0 0.35rem;
	}
	.attribution cite {
		font-family: var(--serif);
		font-size: 1rem;
		color: var(--ink);
	}
	.attribution a {
		color: var(--ink);
	}

	.book-card {
		position: absolute;
		z-index: 20;
		top: 24px;
		left: calc(100% + 12px);
		width: 25rem;
		max-width: calc(100vw - 3rem);
		max-height: 31rem;
		overflow: auto;
		display: grid;
		gap: var(--s-8);
		background: var(--surface);
		border: var(--line) solid var(--hairline-strong);
		box-shadow: 0 14px 36px color-mix(in srgb, var(--shadow) 16%, transparent);
	}
	.late .book-card {
		left: auto;
		right: calc(100% + 12px);
	}
	.card-title {
		font-family: var(--serif);
		font-size: 1.4rem;
		line-height: 1.2;
	}
	.card-name {
		font-family: var(--mono);
		font-size: 0.75rem;
		color: var(--ink-3);
		margin-top: -0.3rem;
	}
	.card-stmt {
		padding: 0.55rem 0 0.65rem;
		border-block: 1px solid var(--hairline);
		min-width: 0;
	}
	.card-counts {
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
		font-variant-numeric: tabular-nums;
	}
	.dot {
		color: var(--hairline-strong);
		margin: 0 0.35rem;
	}
	.card-note {
		font-family: var(--sans);
		font-size: 0.8rem;
		line-height: 1.4;
		color: var(--ink-3);
	}
	/* a regular control (app.css, data-box) */
	.read {
		justify-self: start;
		background: var(--ink);
		color: var(--paper);
		font-size: 0.9rem;
		font-weight: 600;
		text-decoration: none;
	}
	.read:hover {
		background: var(--read-hover);
	}
	.read:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}

	.cloth-key {
		margin: 3.6rem 0 0;
		font-family: var(--sans);
		font-size: 0.85rem;
		line-height: 1.7;
		color: var(--ink-2);
	}
	.swatch-item {
		white-space: nowrap;
		margin-left: 0.3rem;
	}
	.swatch {
		display: inline-block;
		width: 0.7rem;
		height: 0.9rem;
		margin-right: 0.3rem;
		vertical-align: -0.12rem;
		border-radius: 2px;
	}
	.sep {
		color: var(--ink-3);
	}

	.drop {
		margin-top: var(--s-48);
		border: var(--line) dashed var(--hairline-strong);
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
		/* at least 11px (was 0.85em alone, 10.9px): nothing drawn smaller (defect 50) */
		font-size: max(0.85em, 11px);
	}

	.benchmarks {
		margin-top: 2.5rem;
	}
	.benchmarks ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.35rem;
		font-family: var(--sans);
		font-size: 0.95rem;
	}
	.benchmarks a {
		font-family: var(--mono);
		font-size: 0.88rem;
		color: var(--ink);
		min-width: 8rem;
		display: inline-block;
	}
	.benchmarks .label {
		color: var(--ink-2);
	}

	.legend {
		margin-top: 2.5rem;
	}

	/* a narrow screen: the books lie flat in a stack, smallest on top */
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
		.shelf {
			flex-direction: column;
			align-items: stretch;
			height: auto;
			gap: 2px;
			margin-top: 1rem;
			padding: 0;
		}
		.slot {
			flex: none;
			height: var(--flat);
			min-width: 0;
			/* each book a little shorter or longer, by its thickness, so the stack is not a wall */
			margin-right: calc(5.5rem + (46px - var(--flat)) * 1.2);
		}
		.slot:nth-child(odd) {
			margin-left: 0.6rem;
		}
		.book {
			background:
				linear-gradient(
					to right,
					transparent 14px,
					rgb(from var(--sheen) r g b / 0.22) 14px 16px,
					transparent 16px calc(100% - 16px),
					rgb(from var(--sheen) r g b / 0.22) calc(100% - 16px) calc(100% - 14px),
					transparent calc(100% - 14px)
				),
				linear-gradient(
					to bottom,
					rgb(from var(--sheen) r g b / 0.08),
					rgb(from var(--sheen) r g b / 0.02) 50%,
					rgb(from var(--shade) r g b / 0.2)
				),
				var(--cloth);
			border-radius: 2px;
			justify-content: flex-start;
			padding-left: 24px;
		}
		.pulled .book {
			translate: 10px 0;
		}
		.slot.lit:not(.pulled) .book {
			translate: 6px 0;
		}
		.vol {
			min-height: 0;
		}
		.title {
			writing-mode: horizontal-tb;
			rotate: none;
			max-height: none;
			max-width: calc(100% - 32px);
			font-size: 0.9rem;
		}
		.count,
		.slot:nth-child(even) .count {
			top: 50%;
			left: calc(100% + 0.5rem);
			translate: 0 -50%;
		}
		.slot:has(.book-card) {
			height: auto;
		}
		.slot:has(.book-card) .book {
			position: relative;
			height: var(--flat);
		}
		.book-card,
		.late .book-card {
			position: relative;
			inset: auto;
			width: auto;
			max-height: none;
			margin: 0.5rem 0 0.75rem;
		}
		.slot:has(.book-card) {
			margin-right: 0;
		}
		.slot:has(.book-card) .count {
			top: calc(var(--flat) / 2);
			left: auto;
			right: 0.5rem;
			color: var(--cloth-text);
		}
	}
	.side-notice {
		margin: 0;
		padding: 0.6rem 1.25rem;
		background: var(--paper-2);
		border-bottom: var(--line) solid var(--hairline);
		font-size: 0.92rem;
		line-height: 1.5;
		text-align: center;
	}
</style>
