<!--
	One row of the page: a step the author wrote, or the header of a block.
	Every word comes from the phrasebook, Lean's printed text, or a count.
-->
<script lang="ts">
	import type { Choice, FactLine, Row } from '#lib/derive/index.js';
	import { WORDS } from '#lib/derive/index.js';
	import Formula from './Formula.svelte';
	import Mark from './Mark.svelte';

	interface Props {
		row: Row;
		open: boolean;
		selected: boolean;
		leanShown: boolean;
		onToggle: (id: string) => void;
		onSelect: (id: string) => void;
		onLean: (id: string) => void;
	}

	let { row, open, selected, leanShown, onToggle, onSelect, onLean }: Props = $props();

	const isBlock = $derived(row.children.length > 0);
	const choice = $derived(row.flags.find((f) => f !== 'claim'));
	const claimFlag = $derived(row.flags.includes('claim'));
	const leanStart = $derived(row.range?.[0] ?? 1);
	const leanLines = $derived(row.lean.split('\n'));

	const CHOICE_TITLES: Record<Choice, string> = {
		witness: 'choice: a witness',
		definition: 'choice: a definition',
		splitOn: 'choice: what to split on',
		induction: 'choice: induction',
		reduction: 'choice: a reduction',
		claim: 'choice: a stated claim'
	};

	function onRowClick(e: MouseEvent) {
		const sel = window.getSelection();
		if (sel && !sel.isCollapsed) return;
		if ((e.target as HTMLElement).closest('button')) return;
		onSelect(row.id);
	}

	function onKey(e: KeyboardEvent) {
		if (e.target !== e.currentTarget) return;
		if ((e.key === 'Enter' || e.key === ' ') && isBlock) {
			e.preventDefault();
			onToggle(row.id);
		}
	}
</script>

{#snippet factLine(l: FactLine)}
	<div class="fact">
		{#if l.replaces}<span
				class="replaced"
				title={l.heuristic
					? `replaces ${l.replaces} (matched by name, as Lean's own goal view does)`
					: `replaces ${l.replaces}`}
			>
				↻
			</span>{/if}<Formula f={{ text: `${l.name} : `, spans: [] }} /><Formula f={l.type} />
	</div>
{/snippet}

<div
	class={['row', row.role, row.move, { selected, block: isBlock, folded: isBlock && !open }]}
	style:--depth={row.depth}
	data-row={row.id}
	role="treeitem"
	aria-level={row.depth + 1}
	aria-selected={selected}
	aria-expanded={isBlock ? open : undefined}
	tabindex={selected ? 0 : -1}
	onclick={onRowClick}
	onkeydown={onKey}
>
	<span class="gutter" aria-hidden={!choice && !claimFlag}>
		{#if choice}
			<span class="diamond" title={CHOICE_TITLES[choice]}>◆</span>
		{:else if claimFlag}
			<span class="diamond hollow" title={CHOICE_TITLES.claim}>◇</span>
		{/if}
	</span>
	<span class="rails" aria-hidden="true"></span>
	<span class="node">
		{#if isBlock}
			<button
				class="fold"
				aria-label={open ? 'Fold' : 'Unfold'}
				aria-expanded={open}
				onclick={() => onToggle(row.id)}
			>
				<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
					<path d="M3 1.5 7.5 5 3 8.5Z" fill="currentColor" />
				</svg>
			</button>
		{/if}
		{#if row.role === 'step'}<Mark move={row.move} />{/if}
	</span>

	<div class="body">
		<div class="line">
			{#if (row.role === 'header' && row.caseTag) || row.arm}
				<span class="case">{row.arm ?? row.caseTag}</span>
			{/if}
			{#each row.phrase as seg, i (i)}
				{#if seg.k === 'word'}
					<span class={['word', seg.s === ',' && 'comma']}>{seg.s}</span>
				{:else if seg.k === 'expr'}
					<span class="expr"><Formula f={seg.f} /></span>
				{:else if seg.k === 'name'}
					<span class="lead">{seg.s}</span>
				{:else}
					<code class="code">{seg.s}</code>
				{/if}
			{/each}
			{#if row.hints.length}
				<span class="chips">
					{#each row.hints as h, i (i)}<code class="chip hint">{h}</code>{/each}
				</span>
			{/if}
			{#if row.facts.length}
				<span class="chips">
					{#if row.move === 'known' || row.move === 'claim' || row.move === 'contradiction'}<span
							class="word small"
						>
							{WORDS.by}
						</span>{/if}
					{#each row.facts as fact (fact.full)}<code class="chip" title={fact.full}>
							{fact.name}
						</code>{/each}
				</span>
			{/if}
			{#if row.using.length}
				<span class="using">
					<span class="word small">{WORDS.using}</span>
					{#each row.using as u, i (i)}<span class="uname">
							{u}
						</span>{#if i < row.using.length - 1}<span class="sep">,</span>{/if}{/each}
				</span>
			{/if}
			{#if row.closes && row.role === 'step' && !isBlock}
				<span class="closed" title={WORDS.closed}>
					<svg width="13" height="13" viewBox="0 0 13 13" aria-label={WORDS.closed}>
						<path
							d="M2.5 7 5.3 9.6 10.6 3.6"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
				</span>
			{/if}
		</div>

		{#if row.lines.length}
			<div class="facts">
				{#each row.lines as l, i (i)}{@render factLine(l)}{/each}
			</div>
		{/if}

		{#if row.cases.length && !(isBlock && open)}
			<div class="cases">
				{#each row.cases as c, i (i)}
					<div class="case-line">
						{#if c.tag}<span class="case">{c.tag}</span>{/if}
						{#if c.added.length}
							{#each c.added as l, j (j)}<span class="case-fact">
									<Formula f={{ text: `${l.name} : ${l.type.text}` }} />
								</span>{/each}
						{:else}
							<span class="turnstile">⊢</span><Formula f={c.target} />
						{/if}
					</div>
				{/each}
			</div>
		{/if}

		{#if row.after.length}
			<div class="after">
				{#each row.after as a, i (i)}
					<div class="goal"><span class="turnstile">⊢</span><Formula f={a} /></div>
				{/each}
			</div>
		{/if}
	</div>

	<div class="meta">
		{#if isBlock}
			<span class="weight">{WORDS.steps(row.weight)}</span>
		{/if}
		<button
			class={['tag', leanShown && 'on']}
			aria-expanded={leanShown}
			title="Show this step's Lean"
			onclick={() => onLean(row.id)}
		>
			{row.tag}
		</button>
	</div>
</div>

{#if leanShown}
	<div class="lean" style:--depth={row.depth}>
		<pre><code
				>{#each leanLines as line, i (i)}<span class="ln">{leanStart + i}</span>{line}
				{/each}</code
			></pre>
	</div>
{/if}

<style>
	.row {
		--x: calc(var(--depth) * var(--indent));
		position: relative;
		display: grid;
		grid-template-columns: var(--x) 2.25rem minmax(0, 1fr) auto;
		align-items: start;
		padding: 0.3rem 0.5rem 0.3rem 0;
		border-radius: var(--radius);
		cursor: default;
	}
	.row:focus-visible {
		outline-offset: -2px;
	}
	.row.selected {
		background: rgb(20 49 47 / 0.045);
	}

	/* The spine: one hairline per level, through the marks of that level. */
	.rails {
		grid-column: 1 / 3;
		grid-row: 1;
		position: absolute;
		inset: 0 auto 0 0;
		width: calc(var(--x) + var(--indent));
		--at: calc(1.75rem - 7px);
		background: repeating-linear-gradient(
			to right,
			transparent 0 calc(var(--at) - 0.5px),
			var(--hairline-strong) calc(var(--at) - 0.5px) calc(var(--at) + 0.5px),
			transparent calc(var(--at) + 0.5px) var(--indent)
		);
		pointer-events: none;
	}

	.gutter {
		position: absolute;
		left: -1.5rem;
		top: 0.3rem;
		width: 1.25rem;
		height: 1.6rem;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.diamond {
		color: var(--gold);
		font-family: var(--math);
		font-size: 0.95rem;
		line-height: 1;
	}
	.diamond.hollow {
		color: var(--gold);
		opacity: 0.85;
	}

	.node {
		grid-column: 2;
		grid-row: 1;
		position: relative;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.125rem;
		height: 1.6rem;
		padding-right: 0.5rem;
	}
	.fold {
		display: grid;
		place-items: center;
		width: 1.125rem;
		height: 1.125rem;
		padding: 0;
		border: 0;
		background: var(--paper);
		color: var(--ink-2);
		border-radius: 3px;
		cursor: pointer;
	}
	.fold:hover {
		color: var(--ink);
		background: rgb(20 49 47 / 0.06);
	}
	.fold svg {
		transition: transform 180ms ease;
	}
	.block:not(.folded) .fold svg {
		transform: rotate(90deg);
	}
	.header .node {
		justify-content: flex-end;
	}

	.body {
		grid-column: 3;
		min-width: 0;
		font-family: var(--serif);
		font-size: 1.0625rem;
		line-height: 1.6rem;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.4rem;
		row-gap: 0.1rem;
	}
	.word {
		font-style: italic;
		color: var(--ink-2);
	}
	.word.comma {
		margin-left: -0.4rem;
	}
	.word.small {
		font-size: 0.95rem;
	}
	.expr {
		min-width: 0;
		color: var(--ink);
	}
	.lead {
		font-family: var(--mono);
		font-size: 0.8125rem;
		color: var(--teal);
		overflow-wrap: anywhere;
	}
	.code {
		font-family: var(--mono);
		font-size: 0.8125rem;
		color: var(--ink);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.chips {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem;
		min-width: 0;
	}
	.chip {
		font-family: var(--mono);
		font-size: 0.75rem;
		line-height: 1.25rem;
		padding: 0 0.375rem;
		border-radius: 4px;
		background: var(--teal-bg);
		color: var(--teal);
		overflow-wrap: anywhere;
		white-space: normal;
	}
	.chip.hint {
		background: var(--surface);
		color: var(--ink);
		box-shadow: inset 0 0 0 1px var(--hairline-strong);
	}
	.rewrite .chip.hint {
		background: var(--violet-bg);
		box-shadow: none;
		color: #4a3d93;
	}
	.using {
		color: var(--ink);
	}
	.uname {
		font-family: var(--math);
	}
	.sep {
		color: var(--ink-3);
		margin-right: 0.25rem;
	}
	.closed {
		color: var(--green);
		display: inline-flex;
		align-self: center;
	}

	.facts,
	.after,
	.cases {
		font-size: 1rem;
		line-height: 1.45rem;
		margin-top: 0.05rem;
	}
	.fact,
	.goal,
	.case-line {
		padding-left: 0.1rem;
	}
	.fact :global(.formula:first-of-type) {
		color: var(--ink);
	}
	.replaced {
		color: var(--violet);
		font-family: var(--sans);
		font-size: 0.8rem;
		margin-right: 0.3rem;
	}
	.turnstile {
		color: var(--ink-3);
		margin-right: 0.45rem;
	}
	.case {
		font-family: var(--mono);
		font-size: 0.72rem;
		color: #8a4f12;
		background: #fbe9d4;
		border-radius: 4px;
		padding: 0 0.35rem;
		line-height: 1.2rem;
		margin-right: 0.15rem;
		align-self: center;
	}
	.case-line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.15rem 0.6rem;
	}
	.case-fact {
		color: var(--ink);
	}

	.meta {
		grid-column: 4;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		justify-content: flex-end;
		min-width: 8.5rem;
		height: 1.6rem;
		padding-left: 0.75rem;
	}
	.weight {
		font-family: var(--sans);
		font-size: 0.8125rem;
		color: var(--ink-3);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.folded .weight {
		color: var(--ink);
		font-weight: 600;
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
		white-space: nowrap;
		max-width: 7rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tag:hover {
		color: var(--ink);
		background: rgb(20 49 47 / 0.06);
	}
	.tag.on {
		color: var(--surface);
		background: var(--ink);
	}

	/* Automation: hatched. */
	.machine .body {
		background: repeating-linear-gradient(
			-45deg,
			rgb(138 143 140 / 0.13) 0 1px,
			transparent 1px 6px
		);
		border-radius: 4px;
		padding: 0 0.4rem;
		margin-left: -0.4rem;
	}
	.machine .code {
		color: var(--ink-2);
	}

	/* Block headers: a quiet band naming what the block proves. */
	.row.header .body {
		background: var(--surface);
		box-shadow: inset 0 0 0 1px var(--hairline);
		border-radius: 5px;
		padding: 0 0.5rem;
		margin-left: -0.5rem;
	}
	.row.header .line {
		column-gap: 0.5rem;
	}

	.unknown .code {
		color: var(--ink);
	}

	.lean {
		--x: calc(var(--depth) * var(--indent));
		margin: 0.15rem 0.5rem 0.5rem calc(var(--x) + 2.25rem);
	}
	.lean pre {
		margin: 0;
		padding: 0.6rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: var(--radius);
		font-family: var(--mono);
		font-size: 0.78rem;
		line-height: 1.25rem;
		color: var(--ink);
		overflow-x: auto;
		white-space: pre;
	}
	.ln {
		display: inline-block;
		width: 2.5rem;
		color: var(--ink-3);
		user-select: none;
		text-align: right;
		padding-right: 0.9rem;
	}

	@media (max-width: 40rem) {
		.row {
			grid-template-columns: var(--x) 2rem minmax(0, 1fr) auto;
		}
		.body {
			font-size: 1rem;
		}
		.meta {
			min-width: 0;
			padding-left: 0.35rem;
			gap: 0.3rem;
		}
		.weight {
			font-size: 0.75rem;
		}
	}
</style>
