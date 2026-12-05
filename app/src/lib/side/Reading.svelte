<!--
	The reading of one block, short: a step is its head line (icon, word,
	sentence, and "Known here" at its end), its facts under "Why", one line on
	each, and at most a line of what changed. Notes are one line each. A
	guide's note beside a step stands below the reading, so the reading is level
	with its Lean; a guide's note about a whole theorem stands above it (SidePage).
	How much of it is shown is the page's level (prefs.level): at "Steps" only
	the sentences, and a row with more to say has one control, "Explain", at the
	end of its first sentence, that opens the rest of that row, "Known here" with it.
-->
<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import Library from '@lucide/svelte/icons/library';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import CircleDashed from '@lucide/svelte/icons/circle-dashed';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { KIND_WORDS, S, type ReadKind } from '#lib/reading/sentences.js';
	import { commentWords, type ReadBlock, type WhyFact } from '#lib/reading/read.js';
	import { KIND_ICONS } from './kinds.js';
	import { prefs, type Level } from './prefs.svelte.js';
	import Say from './Say.svelte';
	import type { Say as SayT } from '#lib/reading/sentences.js';
	import Prose from './Prose.svelte';
	import Inline from './Inline.svelte';
	import Known from './Known.svelte';
	import GuideNote from './GuideNote.svelte';
	import type { Snippet } from 'svelte';
	import { codeBreaks } from './wrap';

	interface Props {
		r: ReadBlock;
		/** Library descriptions are shown (not in a chapter of the tutorial: its prose explains). */
		docs?: boolean;
		/** Lean-word notes, where the page's setting has them on (off on the welcome page's example). */
		words?: boolean;
		/** How much the reading says, when not the page's setting (the welcome page's example: everything). */
		level?: Level;
	}
	let { r, docs = true, words = true, level: given }: Props = $props();
	const b = $derived(r.block);
	const level = $derived(given ?? prefs.level);
	/** At "Steps": this row's own detail, opened by its control. */
	let opened = $state(false);
	/** The reasons and what changed are shown; the notes are shown. */
	const reasons = $derived(level !== 'steps' || opened);
	const notes = $derived(level === 'all' || opened);
	/** The guide's notes beside a single step; those about a whole theorem stand above it, on the page. */
	const stepNotes = $derived(b.kind === 'statement' ? [] : r.guide);
	/** The row says more than its sentences: at "Steps" it has a control that opens the rest. */
	const more = $derived(
		!!r.statement?.proof?.why.length ||
			r.steps.some((s) => s.why.length > 0) ||
			!!r.statement?.start?.length ||
			r.steps.some((s) => s.changed.length > 0) ||
			(docs && r.docs.length > 0) ||
			(words && r.words.length > 0) ||
			stepNotes.length > 0
	);
	const control = $derived(level === 'steps' && more);
	/** "Known here" at each step: at "Steps" a row with "Explain" has it inside what that opens. */
	const knownShown = $derived(!!r.model && (!control || opened));
	/** Where the control stands: the row's first sentence, or a line of its own when it has none. */
	const anchor = $derived(
		r.statement ? 'statement' : r.steps.length ? 'step' : r.command ? 'command' : 'alone'
	);
	const shown = new SvelteSet<string>();
	function flip(k: string) {
		if (shown.has(k)) shown.delete(k);
		else shown.add(k);
	}

	/**
	 * A sentence cut before its last word, so that "Known here" goes to a new line
	 * with that word and never stands alone on one.
	 */
	function lastWord(say: SayT): [SayT, SayT] {
		for (let i = say.length - 1; i >= 0; i--) {
			const p = say[i];
			// a formula takes its full stop and the control inside its last piece (Say's tail)
			if (p.t !== 'text') return [say.slice(0, i), say.slice(i)];
			const at = p.s.trimEnd().lastIndexOf(' ');
			if (at >= 0)
				return [
					[...say.slice(0, i), { t: 'text', s: p.s.slice(0, at + 1) }],
					[{ t: 'text', s: p.s.slice(at + 1) }, ...say.slice(i + 1)]
				];
		}
		return [[], say];
	}
	/** Words after a lead that begin with a stop (`For 0, the value …`) follow it with no gap. */
	/**
	 * The space between a lead and the words after it, left out before a comma or a full stop,
	 * and where the lead is the whole sentence: its control then keeps to the lead's last word.
	 */
	const SPACE = ' ';
	const tight = (say: SayT) => say[0]?.t === 'text' && /^[,.;:]/u.test(say[0].s);
	/**
	 * The sentence ends in a formula longer than Say's short one (24 characters; its stop
	 * after it): a line may still end before the control there. Held to it, the formula would
	 * break inside where it fits whole on the next line; holding the formula whole with its
	 * control is the typesetter's to do (the report of round 3 says what it needs).
	 */
	function longEnd(say: SayT): boolean {
		for (let i = say.length - 1; i >= 0; i--) {
			const p = say[i];
			if (p.t === 'math') return p.f.text.length > 24;
			if (p.t !== 'text' || /\s/u.test(p.s)) return false;
		}
		return false;
	}
	/** How many facts a Why list shows before its button: up to six, all of them. */
	const WHY_SHOWN = 6;
</script>

{#snippet icon(kind: ReadKind)}
	{@const I = KIND_ICONS[kind]}
	<span class="icon" title={KIND_WORDS[kind]}>
		<I size={16} strokeWidth={1.75} aria-hidden="true" />
	</span>
{/snippet}

{#snippet why(list: WhyFact[], key: string)}
	{#if list.length && reasons}
		<div class="why">
			<span class="label">{S.why}</span>
			<ul>
				{#each shown.has(key) ? list : list.slice(0, WHY_SHOWN) as f, i (i)}
					<li style:--depth={f.depth ?? 0}>
						{#if f.lead}<Say say={f.lead} />{/if}{#if f.name}<code class="name" title={f.full}>
								{#each codeBreaks(f.name) as c, k (k)}{#if k}<wbr />{/if}{c}{/each}
							</code>{#if f.say.length}:{SPACE}{/if}{/if}<Say say={f.say} /><Say say={f.more} />
					</li>
				{/each}
			</ul>
			{#if list.length > WHY_SHOWN}
				<button type="button" class="quiet more" onclick={() => flip(key)}>
					{shown.has(key) ? S.whyLess : S.whyMore(list.length - WHY_SHOWN)}
				</button>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet moreToggle()}<span class="gap"></span><button
		type="button"
		class="quiet more-toggle"
		data-more
		aria-expanded={opened}
		aria-label={S.explainRowLabel}
		onclick={() => (opened = !opened)}
	>
		{#if opened}<ChevronDown size={13} aria-hidden="true" />{:else}<ChevronRight
				size={13}
				aria-hidden="true"
			/>{/if}{S.explainRow}
	</button>{/snippet}

<!-- a sentence with a control at its end: the control keeps the last word with it, never a line alone -->
{#snippet ending(say: SayT, tail: Snippet | undefined)}
	{#if tail}
		{@const [said, last] = lastWord(say)}<Say say={said} /><span
			class={['keep', longEnd(last) && 'loose']}
		>
			<span class="sentence"><Say say={last} {tail} /></span>
		</span>
	{:else}<Say {say} />{/if}
{/snippet}

<div class="reading">
	{#if control && anchor === 'alone'}
		<p class="head">{@render moreToggle()}</p>
	{/if}
	{#if b.kind === 'doc' && b.comment}
		<div class="author">
			<p class="who">
				<MessageSquareText size={14} strokeWidth={1.75} aria-hidden="true" />
				{S.authorsDescription}
			</p>
			<Prose text={commentWords(b.comment.text)} small />
		</div>
	{:else if b.kind === 'comment' && b.comment}
		<div class="author">
			<p class="who">
				<MessageSquareText size={14} strokeWidth={1.75} aria-hidden="true" />
				{S.authorsWords}
			</p>
			<Prose text={commentWords(b.comment.text)} small />
		</div>
	{/if}

	{#if r.command}
		<p class="plain">
			{@render ending(r.command, control && anchor === 'command' ? moreToggle : undefined)}
		</p>
	{/if}

	{#if r.statement}
		<p class={['head', control && 'runs']}>
			<span class="sentence">
				{@render icon(r.statement.kind)}<strong class:tight={tight(r.statement.say)}>
					<Say say={r.statement.lead} />
				</strong>{#if !tight(r.statement.say)}{SPACE}{/if}{@render ending(
					r.statement.say,
					control ? moreToggle : undefined
				)}
			</span>
		</p>
		{#each reasons ? (r.statement.start ?? []) : [] as s, i (i)}
			<p class="changed"><Say say={s} /></p>
		{/each}
		{#if r.statement.proof}
			{@const p = r.statement.proof}
			<p class="head">
				<span class="sentence">
					{@render icon(p.kind)}<strong class:tight={tight(p.say)}>
						<Say say={p.lead} />
					</strong>{#if !tight(p.say)}{SPACE}{/if}<Say say={p.say} />
				</span>
			</p>
			{@render why(p.why, `why:${b.from}`)}
		{/if}
		{#if b.bodyUnread}
			<p class="unread" data-unread>
				<CircleDashed size={14} strokeWidth={1.75} aria-hidden="true" />
				{S.unreadBody}
			</p>
		{/if}
	{/if}

	{#each r.steps as s, si (s.row.id)}
		{@const [said, last] = lastWord(s.say)}
		{@const here = control && anchor === 'step' && si === 0}
		{@const known = knownShown && !s.part}
		{#snippet toggle()}{#if here}{@render moreToggle()}{/if}{#if known}<span class="gap"
				></span><button
					type="button"
					class="quiet known-toggle"
					aria-expanded={shown.has(`known:${s.row.id}`)}
					onclick={() => flip(`known:${s.row.id}`)}
				>
					{#if shown.has(`known:${s.row.id}`)}<ChevronDown
							size={13}
							aria-hidden="true"
						/>{:else}<ChevronRight size={13} aria-hidden="true" />{/if}{S.known}
				</button>{/if}{/snippet}
		<div class="step">
			<p class="head step-head">
				<span class="sentence">
					{@render icon(s.kind)}<strong class:tight={tight(said)}>
						<Say say={s.lead} />
					</strong>{#if s.say.length && !tight(s.say)}{SPACE}{/if}<Say say={said} />
				</span><span class={['keep', longEnd(last) && 'loose']}>
					<span class="sentence">
						<Say say={last} tail={known || here ? toggle : undefined} />
					</span>
				</span>
			</p>
			{@render why(s.why, `why:${s.row.id}`)}
			{#each reasons ? s.changed : [] as c, i (i)}
				<p class="changed"><Say say={c} /></p>
			{/each}
			{#if r.model && known && shown.has(`known:${s.row.id}`)}
				<Known model={r.model} row={s.row} />
			{/if}
		</div>
	{/each}

	{#each r.comments as c, i (i)}
		<div class="author">
			<p class="who">
				<MessageSquareText size={14} strokeWidth={1.75} aria-hidden="true" />
				{S.authorsWords}
			</p>
			<Prose text={commentWords(c)} small />
		</div>
	{/each}

	{#if docs && notes}
		{#each r.docs as d (d.full)}
			<p class="note">
				<span class="nicon"><Library size={14} strokeWidth={1.75} aria-hidden="true" /></span>
				<span>
					<code>{d.full}</code>: <Inline text={d.doc} />
					<span class="mark">{S.libraryMark(d.library ?? S.leanLib)}</span>
				</span>
			</p>
		{/each}
	{/if}

	{#if notes && words}
		{#each r.words as w (w.word)}
			<p class="note">
				<span class="nicon"><GraduationCap size={14} strokeWidth={1.75} aria-hidden="true" /></span>
				<span><Inline text={w.plain} /></span>
			</p>
		{/each}
	{/if}

	{#if r.unread}
		<p class="unread" data-unread>
			<CircleDashed size={14} strokeWidth={1.75} aria-hidden="true" />
			{S.noReading}
		</p>
	{/if}

	{#each notes ? stepNotes : [] as g, i (i)}
		<div class="step-guide"><GuideNote {g} /></div>
	{/each}
</div>

<style>
	.reading {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		line-height: 1.5;
	}
	p {
		margin: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		column-gap: 0.75rem;
	}
	.sentence {
		flex: 1 1 18rem;
		min-width: 0;
	}
	/* the gap after the lead is a space in the text, so that it is there when the words are copied or read aloud */
	.sentence strong {
		font-weight: 650;
	}
	.icon {
		display: inline-flex;
		vertical-align: -0.18em;
		margin-right: 0.35em;
		color: var(--ink-2);
	}
	.quiet {
		display: inline-flex;
		align-items: center;
		gap: 0.15em;
		font: inherit;
		font-size: 0.8rem;
		color: var(--note-ink);
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		white-space: nowrap;
	}
	.quiet:hover {
		color: var(--ink);
	}
	/* a step's head (and a theorem's, with its "Explain") is running text: its control sits at the end of its last line */
	.step-head,
	.runs {
		display: block;
	}
	:is(.step-head, .runs) .sentence {
		display: inline;
	}
	/* the sentence's last word and its control: nothing around them is no-wrap (Firefox
	   honours no break inside a box that is) but the gap between them, a no-break space */
	.keep {
		white-space: normal;
	}
	.known-toggle,
	.more-toggle {
		vertical-align: baseline;
	}
	/* a short formula is one box, which an engine may end a line after whatever follows it:
	   with the control after it inside its span, that span keeps them on one line */
	.keep :global(.math.short) {
		white-space: nowrap;
	}
	/*
	 * The space before "Explain" or "Known here": a no-break space, so that the control
	 * never begins a line; when it does not fit, the sentence's last word, or the
	 * formula that ends it, goes to the next line with it. The space is the span's own
	 * (generated), never copied.
	 */
	.gap {
		/* (no-wrap here, on the space alone: an engine may end a line after a box, such as a
		   formula's last stretch, whatever character follows it, unless that text is no-wrap) */
		white-space: nowrap;
		word-spacing: 0.35em;
	}
	.gap::before {
		content: '\00A0';
	}
	/* after a long formula: a space a line may end at (see longEnd) */
	.loose .gap {
		white-space: normal;
	}
	.loose .gap::before {
		content: ' \200B\200B';
	}
	.why {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: 0.5rem;
		font-size: 0.93em;
	}
	.why .label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--note-ink);
		padding-top: 0.12rem;
	}
	.why ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* a derivation: each part under the fact it feeds */
	.why li {
		padding-inline-start: calc(var(--depth, 0) * 1.25em);
	}
	.why .more {
		grid-column: 2;
		justify-self: start;
	}
	.name {
		font-family: var(--mono);
		font-size: 0.9em;
		overflow-wrap: anywhere;
	}
	.plain,
	.changed {
		color: var(--ink-2);
	}
	.step {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.step + .step {
		margin-top: 0.25rem;
	}
	.note {
		display: flex;
		gap: 0.4em;
		font-size: 0.86em;
		color: var(--note-ink);
		line-height: 1.45;
	}
	.nicon {
		flex: none;
		padding-top: 0.15em;
	}
	.note code {
		font-family: var(--mono);
		font-size: 0.92em;
	}
	.mark {
		color: var(--note-ink);
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.35em;
		font-size: 0.8em;
		font-weight: 600;
		color: var(--note-ink);
	}
	.author {
		color: var(--ink-2);
	}
	.step-guide {
		margin-top: 0.3rem;
	}
	.unread {
		display: flex;
		align-items: center;
		gap: 0.4em;
		color: var(--note-ink);
		font-style: italic;
	}
</style>
