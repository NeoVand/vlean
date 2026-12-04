<!--
	The cast: the board's granted side arranged by object instead of by order.
	Objects grouped (types; numbers and elements; functions; sets; other), each
	with the facts that mention it and no other object hanging under it. Facts
	about several objects sit in "between"; pointing at one lights its objects.
	Quantified facts, and facts about no object, are "other facts".
-->
<script lang="ts">
	import type { BoardFact } from '#lib/derive/index.js';
	import { WORDS, joinAdded } from '#lib/derive/index.js';
	import { castShown, type Cast, type CastObject } from '#lib/derive/stage/index.js';
	import GrantedLine from './GrantedLine.svelte';
	import { runsBy } from './outline';

	interface Props {
		cast: Cast;
		/** The granted lines in Lean's order (what the cast replaces). */
		order: BoardFact[];
		/** A row is selected. */
		lit: boolean;
		/** Facts and objects lit from elsewhere (fvar ids). */
		glow: ReadonlySet<string> | null;
		/** Light these (fvar ids) while pointed at; null to let go. */
		onglow: (ids: string[] | null) => void;
		/** Changes with the selected step: the cap comes back. */
		key: string;
	}

	let { cast, order, lit, glow, onglow, key }: Props = $props();

	/** As many lines as the list in Lean's order shows before "show more". */
	const CAP = 12;

	let all = $derived.by(() => {
		void key;
		return false;
	});
	// one line less than the list: indented facts under an object wrap sooner
	const shown = $derived(all || order.length <= CAP ? null : castShown(cast, order, CAP - 1));
	const hidden = $derived(shown ? order.filter((l) => !shown.has(l.fvarId)).length : 0);
	const show = (id: string) => !shown || shown.has(id);

	const glows = (id: string) => !!glow?.has(id);
	type Item = { item: CastObject; also: CastObject['object'][]; block: boolean };
	/**
	 * A group's objects as drawn: added ones of one type joined into one line
	 * (`a b c d : ℕ`); plain ones side by side in runs, and an added one or one
	 * with tags on a line of its own, its box across the column.
	 */
	/**
	 * A group's name sits on its first member's first line when it fits there; when it takes a
	 * line of its own, it stands above the member, outside the member's box and bar (defect 90).
	 * Measured with the name floated, on every change of the group's size.
	 */
	const apart = (step: string) => (section: HTMLElement) => {
		// measured again at each step, whose lines may differ in width
		void step;
		const check = () => {
			const h4 = section.querySelector('h4');
			delete section.dataset.apart;
			const first = section.querySelector('.fact .formula')?.getClientRects()[0];
			if (h4 && first && first.top >= h4.getBoundingClientRect().bottom - 1)
				section.dataset.apart = '';
		};
		check();
		const frame = requestAnimationFrame(check);
		const seen = new ResizeObserver(check);
		seen.observe(section);
		return () => {
			cancelAnimationFrame(frame);
			seen.disconnect();
		};
	};

	function runsOf(items: CastObject[], tagsOf: (i: CastObject) => number) {
		const by = new Map(items.map((i) => [i.object.fvarId, i]));
		const joined: Item[] = joinAdded(
			items.map((i) => i.object),
			(o) => tagsOf(by.get(o.fvarId)!) > 0
		).map(({ l, also }) => {
			const item = by.get(l.fvarId)!;
			return { item, also, block: l.added || tagsOf(item) > 0 };
		});
		const runs: { block: boolean; items: Item[] }[] = [];
		for (const j of joined) {
			const last = runs[runs.length - 1];
			if (last && !last.block && !j.block) last.items.push(j);
			else runs.push({ block: j.block, items: [j] });
		}
		return runs;
	}
</script>

{#snippet between(b: Cast['between'][number], within: boolean)}
	<GrantedLine
		l={b.fact}
		{lit}
		{within}
		glow={glows(b.fact.fvarId)}
		onenter={() => onglow(b.objects)}
		onleave={() => onglow(null)}
	/>
{/snippet}

<div class="cast">
	{#each cast.groups as g (g.group)}
		{@const items = g.items.filter((i) => show(i.object.fvarId))}
		{#if items.length}
			<section class="group" {@attach apart(key)} aria-label={WORDS.groups[g.group]}>
				<h4><span>{WORDS.groups[g.group]}</span></h4>
				<ul class="objects">
					{#each runsOf(items, (i) => i.tags.filter( (t) => show(t.fvarId) ).length) as run (run.items[0].item.object.fvarId)}
						{#if run.block}
							{@const { item, also } = run.items[0]}
							{@const tags = item.tags.filter((t) => show(t.fvarId))}
							<!-- an added object and the facts about it that came with it: one outline (defect 91) -->
							{@const whole = !!item.object.added}
							<li
								class={['object', 'card', whole && 'added-outline']}
								data-box={whole ? 'formula' : undefined}
								data-joined={whole || undefined}
							>
								<ul>
									<GrantedLine
										l={item.object}
										{also}
										{lit}
										within={whole}
										glow={[item.object, ...also].some((o) => glows(o.fvarId))}
									/>
								</ul>
								{#if tags.length}
									<ul class="tags">
										{#each runsBy(tags, (t) => !whole && !!t.added) as tr (tr.items[0].fvarId)}
											{#if tr.added}
												<!-- facts added under an object that was there before: outlined at their indent -->
												<li class="added-outline tag-outline" data-box="formula" data-joined>
													<ul>
														{#each tr.items as f (f.fvarId)}
															<GrantedLine l={f} {lit} tag within glow={glows(f.fvarId)} />
														{/each}
													</ul>
												</li>
											{:else}
												{#each tr.items as f (f.fvarId)}
													<GrantedLine l={f} {lit} tag within={whole} glow={glows(f.fvarId)} />
												{/each}
											{/if}
										{/each}
									</ul>
								{/if}
							</li>
						{:else}
							<li class="run">
								<ul class="side">
									{#each run.items as { item } (item.object.fvarId)}
										<GrantedLine l={item.object} {lit} glow={glows(item.object.fvarId)} />
									{/each}
								</ul>
							</li>
						{/if}
					{/each}
				</ul>
			</section>
		{/if}
	{/each}

	{#if cast.between.some((b) => show(b.fact.fvarId))}
		<section class="group" {@attach apart(key)} aria-label={WORDS.between}>
			<h4><span>{WORDS.between}</span></h4>
			<ul>
				{#each runsBy( cast.between.filter( (b) => show(b.fact.fvarId) ), (b) => !!b.fact.added ) as run (run.items[0].fact.fvarId)}
					{#if run.added}
						<li class="added-outline" data-box="formula" data-joined>
							<ul>
								{#each run.items as b (b.fact.fvarId)}
									{@render between(b, true)}
								{/each}
							</ul>
						</li>
					{:else}
						{#each run.items as b (b.fact.fvarId)}
							{@render between(b, false)}
						{/each}
					{/if}
				{/each}
			</ul>
		</section>
	{/if}

	{#if cast.others.some((f) => show(f.fvarId))}
		<section class="group" {@attach apart(key)} aria-label={WORDS.otherFacts}>
			<h4><span>{WORDS.otherFacts}</span></h4>
			<ul>
				{#each runsBy( cast.others.filter( (f) => show(f.fvarId) ), (f) => !!f.added ) as run (run.items[0].fvarId)}
					{#if run.added}
						<li class="added-outline" data-box="formula" data-joined>
							<ul>
								{#each run.items as f (f.fvarId)}
									<GrantedLine l={f} {lit} within glow={glows(f.fvarId)} />
								{/each}
							</ul>
						</li>
					{:else}
						{#each run.items as f (f.fvarId)}
							<GrantedLine l={f} {lit} glow={glows(f.fvarId)} />
						{/each}
					{/if}
				{/each}
			</ul>
		</section>
	{/if}

	{#if hidden || all}
		<button class="more" onclick={() => (all = !all)}>
			{all ? 'show fewer' : WORDS.more(hidden)}
		</button>
	{/if}
</div>

<style>
	.cast {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0;
	}
	.group {
		align-self: stretch;
		display: flow-root;
	}
	/*
	 * The group's name sits at the right of its first line: it costs no line of
	 * its own. It shares that line's baseline: the heading is a line of the facts'
	 * face, size and height, as far down as their text (border, padding, the
	 * face's sink), and the small words sit on it; it ends where their text does.
	 */
	h4 {
		float: right;
		margin: calc(var(--line) + var(--s-6) + var(--sink-serif)) calc(var(--line) + var(--inset)) 0
			var(--s-8);
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.35rem;
		font-weight: 400;
	}
	/* on a line of its own: above the first member, at the right */
	.group:global([data-apart]) > h4 {
		float: none;
		margin-top: 0;
		text-align: right;
	}
	h4 span {
		line-height: 0;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-style: italic;
		color: var(--ink-3);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/*
	 * Objects without facts of their own sit side by side; an added object, or
	 * one with tags, is a block whose box spans the column, the group's name
	 * inside it as in an added fact's (design/polish.md, defect 33).
	 */
	.side {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0 var(--s-4);
	}
	/* an object's tags hang from a line under its text */
	.tags {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		margin: 0 0 var(--s-6) calc(var(--line) + var(--inset));
		padding-left: var(--s-6);
		border-left: var(--line) solid var(--hairline);
	}
	/* an added object's outline stands where its line's border was: the tags keep their place */
	.card.added-outline .tags {
		margin-top: var(--line);
		margin-left: var(--inset);
		margin-bottom: calc(var(--s-6) - var(--line));
	}
	/* facts added under an object that was there before: at their indent, across the column,
	   4 px from the row above (the list's 2 px and 2 more) */
	.tag-outline {
		align-self: stretch;
		margin: var(--s-2) 0 0 calc(-1 * var(--line));
	}
	.tag-outline > ul {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.more {
		margin-top: 0.2rem;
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
</style>
