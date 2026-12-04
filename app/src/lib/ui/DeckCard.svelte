<!--
	Sibling blocks whose bodies are the same Lean text, stacked as one card:
	what each one proves, listed; the shared proof, shown once.
-->
<script lang="ts">
	import type { Row } from '#lib/derive/index.js';
	import { WORDS } from '#lib/derive/index.js';
	import Formula from './Formula.svelte';
	import { indentOf } from './format';

	interface Props {
		lead: Row;
		members: Row[];
		selected: boolean;
		onSelect: (id: string) => void;
		onExpand: (lead: string) => void;
	}

	let { lead, members, selected, onSelect, onExpand }: Props = $props();

	const body = $derived(lead.children.map((c) => c.lean.trim()).join('\n'));
	const closes = $derived(lead.children.some((c) => c.closes));
</script>

<div
	class={['deck', selected && 'selected']}
	style:--x={indentOf(lead.depth)}
	style:--layers={Math.min(members.length - 1, 3)}
	data-row={lead.id}
	role="treeitem"
	aria-level={lead.depth + 1}
	aria-selected={selected}
	aria-expanded={false}
	tabindex={selected ? 0 : -1}
	onclick={(e) => {
		if (!(e.target as HTMLElement).closest('button')) onSelect(lead.id);
	}}
	onkeydown={(e) => {
		if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
			e.preventDefault();
			onExpand(lead.id);
		}
	}}
>
	<div class="card">
		<div class="head">
			<span class="count">{WORDS.sameWay(members.length)}</span>
			<button class="all" onclick={() => onExpand(lead.id)}>{WORDS.showAll(members.length)}</button>
		</div>
		<ul class="members">
			{#each members as m (m.id)}
				<li>
					{#if m.caseTag}<span class="case">{m.caseTag}</span>{/if}
					<Formula f={m.label ?? { text: m.tag }} />
				</li>
			{/each}
		</ul>
		<div class="shared">
			<code>{body}</code>
			{#if closes}<span class="ok" aria-label={WORDS.closed}>✓</span>{/if}
		</div>
	</div>
</div>

<style>
	.deck {
		position: relative;
		padding: 0.35rem 0.5rem calc(0.5rem + var(--layers) * 3px) calc(var(--x) + 2.25rem - 0.5rem);
		border-radius: var(--radius);
	}
	.deck.selected {
		background: var(--select-bg);
		box-shadow: inset 2px 0 0 var(--ink);
	}
	.card {
		position: relative;
		padding: 0.5rem 0.75rem 0.6rem;
		background: var(--surface);
		border: 1px solid var(--green);
		border-radius: 6px;
		box-shadow:
			3px 3px 0 -1px var(--surface),
			3px 3px 0 0 var(--green),
			6px 6px 0 -1px var(--surface),
			6px 6px 0 0 color-mix(in srgb, var(--green) 60%, transparent);
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 1rem;
	}
	.count {
		font-family: var(--serif);
		font-style: italic;
		color: var(--ink-2);
		font-size: 1rem;
	}
	.all {
		margin-left: auto;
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
	.members {
		list-style: none;
		margin: 0.25rem 0 0.4rem;
		padding: 0;
		font-size: 1rem;
		line-height: 1.5rem;
	}
	.members li {
		display: flex;
		gap: 0.5rem;
		align-items: baseline;
	}
	.case {
		font-family: var(--mono);
		font-size: 0.72rem;
		color: var(--case-ink);
		background: var(--case-bg);
		border-radius: 4px;
		padding: 0 0.35rem;
	}
	.shared {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		padding: 0.15rem 0.5rem;
		border-radius: 4px;
		background: repeating-linear-gradient(
			-45deg,
			color-mix(in srgb, var(--grey) 13%, transparent) 0 1px,
			transparent 1px 6px
		);
		box-shadow: inset 0 0 0 1px var(--hairline);
	}
	.shared code {
		font-family: var(--mono);
		font-size: 0.8rem;
		white-space: pre-wrap;
		color: var(--ink);
	}
	.ok {
		color: var(--green);
	}
</style>
