<!--
	The cast: the board's granted side arranged by object instead of by order.
	Objects grouped (types; numbers and elements; functions; sets; other), each
	with the facts that mention it and no other object hanging under it. Facts
	about several objects sit in "between"; pointing at one lights its objects.
	Quantified facts, and facts about no object, are "other facts".
-->
<script lang="ts">
	import type { BoardFact } from '#lib/derive/index.js';
	import { WORDS } from '#lib/derive/index.js';
	import { castShown, type Cast, type CastObject } from '#lib/derive/stage/index.js';
	import GrantedLine from './GrantedLine.svelte';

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
	const hasTags = (o: CastObject) => o.tags.length > 0;
</script>

<div class="cast">
	{#each cast.groups as g (g.group)}
		{@const items = g.items.filter((i) => show(i.object.fvarId))}
		{#if items.length}
			<section class="group" aria-label={WORDS.groups[g.group]}>
				<h4>{WORDS.groups[g.group]}</h4>
				<ul class="objects">
					{#each items as item (item.object.fvarId)}
						{@const tags = item.tags.filter((t) => show(t.fvarId))}
						<li class={['object', hasTags(item) && 'card']}>
							<ul>
								<GrantedLine l={item.object} {lit} glow={glows(item.object.fvarId)} />
							</ul>
							{#if tags.length}
								<ul class="tags">
									{#each tags as f (f.fvarId)}
										<GrantedLine l={f} {lit} tag glow={glows(f.fvarId)} />
									{/each}
								</ul>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/each}

	{#if cast.between.some((b) => show(b.fact.fvarId))}
		<section class="group" aria-label={WORDS.between}>
			<h4>{WORDS.between}</h4>
			<ul>
				{#each cast.between.filter((b) => show(b.fact.fvarId)) as b (b.fact.fvarId)}
					<GrantedLine
						l={b.fact}
						{lit}
						glow={glows(b.fact.fvarId)}
						onenter={() => onglow(b.objects)}
						onleave={() => onglow(null)}
					/>
				{/each}
			</ul>
		</section>
	{/if}

	{#if cast.others.some((f) => show(f.fvarId))}
		<section class="group" aria-label={WORDS.otherFacts}>
			<h4>{WORDS.otherFacts}</h4>
			<ul>
				{#each cast.others.filter((f) => show(f.fvarId)) as f (f.fvarId)}
					<GrantedLine l={f} {lit} glow={glows(f.fvarId)} />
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
	/* the group's name sits at the right of its first line: it costs no line of its own */
	h4 {
		float: right;
		margin: 0.15rem 0 0 0.6rem;
		line-height: 1rem;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 400;
		font-style: italic;
		color: var(--ink-3);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* objects without facts of their own sit side by side; an object with tags is a small card */
	.objects {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0 1.1rem;
	}
	.object.card {
		flex: 1 1 100%;
	}
	.tags {
		margin-left: 0.55rem;
		padding-left: 0.45rem;
		border-left: 1px solid var(--hairline);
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
