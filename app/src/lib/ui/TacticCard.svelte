<!--
	Lean's own words on a step (design/lean-words.md): pointing at a row's Lean
	tag, or focusing it, opens a card under the row. The tactic as written;
	Lean's documentation, verbatim (its first paragraph, the rest on request);
	how this page reads it (the move mark and our word, marked as ours); and
	how many rows of this proof use it, a button that lights them on the page
	and on the strip. Two voices kept apart: Lean's text is set as a quotation
	with its source. A kind that is not a tactic has no card.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		MOVE_NAMES,
		WORDS,
		firstParagraph,
		type Row,
		type TacticWords
	} from '#lib/derive/index.js';
	import AuthorWords from './AuthorWords.svelte';
	import Mark from './Mark.svelte';
	import { getReader } from './context';

	interface Props {
		row: Row;
		words: TacticWords | null;
		/** How many rows of this proof are written with it. */
		count: number;
		children: Snippet;
	}

	let { row, words, count, children }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	let shown = $state(false);
	let more = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const parts = $derived(words?.doc ? firstParagraph(words.doc) : null);
	const cardId = $derived(`tactic-card-${row.id}`);
	const lit = $derived(words !== null && reader.kindLit === words.kind);
	/** "A variant of …" only when the name written is not the one whose documentation this is. */
	const variant = $derived(
		words?.variantOf && words.variantOf !== row.tag ? words.variantOf : undefined
	);
	/** The word the row itself uses ("Obtain"); the mark's name when its phrase opens with none. */
	const rowWord = $derived.by(() => {
		const w = row.phrase[0];
		return w?.k === 'word' && w.s !== ',' ? w.s : row.move ? MOVE_NAMES[row.move] : '';
	});
	/** Under the row when it fits in the window; above it when there is more room there. */
	let above = $state(false);
	let room = $state<number | null>(null);
	function place(node: HTMLElement) {
		// placed again when the rest of the documentation opens
		void more;
		const host = node.offsetParent ?? node.parentElement;
		if (!host) return;
		const r = host.getBoundingClientRect();
		const h = node.scrollHeight;
		const below = window.innerHeight - r.bottom - 8;
		const over = r.top - 8;
		above = h > below && over > below;
		const space = above ? over : below;
		room = h > space ? Math.max(space, 120) : null;
	}

	function show() {
		clearTimeout(timer);
		timer = setTimeout(() => (shown = true), 220);
	}
	function hide() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			shown = false;
			more = false;
		}, 180);
	}
	function onFocusOut(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		if (!to || !(e.currentTarget as Node).contains(to)) hide();
	}
</script>

{#if words}
	<!-- Hover on the wrapper is a pointer convenience; the tag button inside takes keyboard focus. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<span
		class="tactic-card"
		onmouseenter={show}
		onmouseleave={hide}
		onfocusin={() => {
			clearTimeout(timer);
			shown = true;
		}}
		onfocusout={onFocusOut}
		onkeydown={(e) => {
			if (e.key === 'Escape' && shown) {
				e.stopPropagation();
				shown = false;
			}
		}}
	>
		{@render children()}
		{#if shown}
			<span
				class={['card', above && 'above']}
				id={cardId}
				role="group"
				aria-label={`${words.name}: ${WORDS.leansDoc}`}
				style:max-height={room === null ? undefined : `${room}px`}
				{@attach place}
			>
				<span class="head">
					<code class="written">{row.tag}</code><span class="kind">{WORDS.tacticKind}</span>
				</span>
				<span class="label">{WORDS.leansDoc}</span>
				{#if variant}
					<span class="variant">
						<span class="word">{WORDS.variantOf}</span>
						<code class="written small">{variant}</code><span class="word">
							, {WORDS.itsDoc}
						</span>
					</span>
				{/if}
				{#if parts}
					<span class="doc">
						<AuthorWords text={parts[0]} compact />
						{#if parts[1] && more}<AuthorWords text={parts[1]} compact />{/if}
						{#if parts[1]}
							<button class="more" aria-expanded={more} onclick={() => (more = !more)}>
								{more ? 'less' : WORDS.restOfDoc}
							</button>
						{/if}
						{#if words.docOf}<span class="source">{words.docOf}</span>{/if}
					</span>
				{:else}
					<span class="word none">{WORDS.noDoc}</span>
				{/if}
				{#if row.move}
					<span class="label">{WORDS.howRead}</span>
					<span class="reads">
						<Mark move={row.move} />
						<span class="row-word">{rowWord}</span>
					</span>
				{/if}
				<span class="label">{WORDS.inThisProof}</span>
				<button
					class={['count', lit && 'on']}
					aria-pressed={lit}
					onclick={() => reader.lightKind(words.kind)}
				>
					{WORDS.steps(count)}
				</button>
			</span>
		{/if}
	</span>
{:else}
	{@render children()}
{/if}

<style>
	/* not positioned: the card hangs from the row, under it, so it never covers the row */
	.tactic-card {
		display: inline-flex;
	}
	.card {
		position: absolute;
		top: calc(100% + 2px);
		right: 0.5rem;
		z-index: 30;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.3rem;
		width: max-content;
		max-width: min(30rem, 86vw);
		padding: 0.6rem 0.8rem 0.7rem;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		border-radius: 8px;
		box-shadow: 0 8px 24px color-mix(in srgb, var(--shadow) 12%, transparent);
		font-family: var(--serif);
		font-style: normal;
		text-align: left;
		white-space: normal;
		cursor: auto;
	}
	.head {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
	}
	.written {
		font-family: var(--mono);
		font-size: 0.85rem;
		color: var(--ink);
		padding: 0.05rem 0.35rem;
		border-radius: 4px;
		background: color-mix(in srgb, var(--ink) 7%, transparent);
	}
	.written.small {
		font-size: 0.75rem;
	}
	.kind {
		font-family: var(--mono);
		font-size: 0.75rem;
		color: var(--ink-2);
	}
	.label {
		margin-top: 0.25rem;
		font-family: var(--sans);
		font-size: 0.68rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.word {
		font-style: italic;
		color: var(--ink-2);
		font-size: 0.9rem;
	}
	.variant {
		display: inline-flex;
		align-items: baseline;
		gap: 0.3rem;
		flex-wrap: wrap;
	}
	/* the comma sits against the name it follows */
	.variant > .word:last-child {
		margin-left: -0.3rem;
	}
	/* Lean's text: a quotation, with its source */
	.doc {
		display: block;
		max-height: 16rem;
		overflow: auto;
		padding-left: 0.6rem;
		border-left: 2px solid var(--hairline-strong);
		font-size: 0.92rem;
	}
	.source {
		display: block;
		margin-top: 0.2rem;
		font-family: var(--mono);
		font-size: 0.7rem;
		color: var(--ink-3);
		overflow-wrap: anywhere;
	}
	.more,
	.count {
		border: 0;
		background: none;
		padding: 0;
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.9rem;
		color: var(--ink-2);
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.count {
		font-style: normal;
		font-family: var(--sans);
		font-size: 0.82rem;
		padding: 0.05rem 0.45rem;
		border-radius: 4px;
		text-decoration: none;
		border: 1px solid var(--hairline-strong);
	}
	.count.on {
		background: var(--ink);
		color: var(--surface);
		border-color: var(--ink);
	}
	.card.above {
		top: auto;
		bottom: calc(100% + 2px);
	}
	.card[style*='max-height'] {
		overflow: auto;
	}
	.row-word {
		font-size: 0.95rem;
		color: var(--ink);
	}
	.reads {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.none {
		font-size: 0.88rem;
	}
</style>
