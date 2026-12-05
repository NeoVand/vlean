<!--
	The reading of one block, short: a step is its head line (icon, word,
	sentence, and "Known here" at its end), its facts under "Why", one line on
	each, and at most a line of what changed. The notes stand in three groups,
	Library, Lean words and Symbols, each under its label as "Why" is. A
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
	import Sigma from '@lucide/svelte/icons/sigma';
	import ListTree from '@lucide/svelte/icons/list-tree';
	import Compass from '@lucide/svelte/icons/compass';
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
			(r.statement?.start?.length ?? 0) > (r.statement?.listed ?? 0) ||
			r.steps.some((s) => s.changed.some((_, i) => !s.names?.[i])) ||
			(docs && r.docs.length > 0) ||
			(words && r.words.length > 0) ||
			stepNotes.length > 0
	);
	const control = $derived(level === 'steps' && more);
	/** The notes, in their groups: the library's descriptions, Lean's words, its symbols. */
	const libNotes = $derived(docs && notes ? r.docs : []);
	/** The library's descriptions, a group for each library, in the order they are first met. */
	const libGroups = $derived.by(() => {
		const out: [string, typeof libNotes][] = [];
		for (const d of libNotes) {
			const lib = d.library ?? S.leanLib;
			const g = out.find(([l]) => l === lib);
			if (g) g[1].push(d);
			else out.push([lib, [d]]);
		}
		return out;
	});
	const guideNotes = $derived(notes ? stepNotes : []);
	const wordNotes = $derived(notes && words ? r.words.filter((w) => !w.symbol) : []);
	const symbolNotes = $derived(notes && words ? r.words.filter((w) => w.symbol) : []);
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
	 * The space between a lead and the words after it, left out before a comma or a full stop
	 * (`For 0, the value …`), and where the lead is the whole sentence: its control then
	 * ends the lead.
	 */
	const SPACE = ' ';
	const tight = (say: SayT) => say[0]?.t === 'text' && /^[,.;:]/u.test(say[0].s);
	/** How many facts a Why list shows before its button: up to six, all of them. */
	const WHY_SHOWN = 6;
</script>

{#snippet icon(kind: ReadKind)}
	{@const I = KIND_ICONS[kind]}
	<span class="icon" title={KIND_WORDS[kind]}>
		<I size={16} strokeWidth={1.75} aria-hidden="true" />
	</span>
{/snippet}

{#snippet label(I: typeof Library, word: string)}
	<span class="label">
		<I size={13} strokeWidth={1.75} aria-hidden="true" /><span>{word}</span>
	</span>
{/snippet}

{#snippet why(list: WhyFact[], key: string)}
	{#if list.length && reasons}
		<div class="why">
			{@render label(ListTree, S.why)}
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
			<Say say={r.command} tail={control && anchor === 'command' ? moreToggle : undefined} />
		</p>
	{/if}

	{#if r.statement}
		{@const tail = control ? moreToggle : undefined}
		{@const alone = !r.statement.say.length}
		<p class={['head', control && 'runs']}>
			<span class="sentence">
				{@render icon(r.statement.kind)}<strong class:tight={tight(r.statement.say)}>
					<Say say={r.statement.lead} tail={alone ? tail : undefined} />
				</strong>{#if !alone && !tight(r.statement.say)}{SPACE}{/if}<Say
					say={r.statement.say}
					tail={alone ? undefined : tail}
				/>
			</span>
		</p>
		{#each r.statement.start ?? [] as s, i (i)}
			<!-- the statement's own numbered conditions are part of it at every level -->
			{#if reasons || i < (r.statement.listed ?? 0)}<p class="changed"><Say say={s} /></p>{/if}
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
		{@const here = control && anchor === 'step' && si === 0}
		{@const known = knownShown && !s.part}
		{@const alone = !s.say.length}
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
					{@render icon(s.kind)}<strong class:tight={tight(s.say)}>
						<Say say={s.lead} tail={alone && (known || here) ? toggle : undefined} />
					</strong>{#if !alone && !tight(s.say)}{SPACE}{/if}<Say
						say={s.say}
						tail={!alone && (known || here) ? toggle : undefined}
					/>
				</span>
			</p>
			{@render why(s.why, `why:${s.row.id}`)}
			{#each s.changed as c, i (i)}
				<!-- a line that gives a name its meaning is part of the step at every level -->
				{#if reasons || s.names?.[i]}<p class="changed"><Say say={c} /></p>{/if}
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

	{#if libNotes.length || wordNotes.length || symbolNotes.length || guideNotes.length}
		<div class="notes">
			{#each libGroups as [lib, list] (lib)}
				<div class="group" data-notes="library">
					{@render label(Library, S.notesLibrary(lib))}
					<ul>
						{#each list as d (d.full)}
							<li class="note">
								<code class="name">
									{#each codeBreaks(d.full) as c, k (k)}{#if k}<wbr />{/if}{c}{/each}
								</code>: <Inline text={d.doc} />
							</li>
						{/each}
					</ul>
				</div>
			{/each}
			{#each [[GraduationCap, S.notesWords, wordNotes, 'words'], [Sigma, S.notesSymbols, symbolNotes, 'symbols']] as const as [I, word, list, key] (key)}
				{#if list.length}
					<div class="group" data-notes={key}>
						{@render label(I, word)}
						<ul>
							{#each list as w (w.word)}
								<li class="note"><Inline text={w.plain} /></li>
							{/each}
						</ul>
					</div>
				{/if}
			{/each}
			{#each guideNotes as g, i (i)}
				<div class="group guide" data-notes="guide">
					{@render label(Compass, S.guideNote)}
					<div class="lines"><GuideNote {g} label={false} /></div>
				</div>
			{/each}
		</div>
	{/if}

	{#if r.unread}
		<p class="unread" data-unread>
			<CircleDashed size={14} strokeWidth={1.75} aria-hidden="true" />
			{S.noReading}
		</p>
	{/if}
</div>

<style>
	.reading {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		line-height: 1.5;
		/* every labelled group of the row (Why, the notes, the guide's note) has one rule:
		   on a narrow reading its label stands above its lines */
		container-type: inline-size;
		/* and one width of label, so that their lines begin at one edge */
		--label-w: 6rem;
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
	.known-toggle,
	.more-toggle {
		vertical-align: baseline;
	}
	/*
	 * The space before "Explain" or "Known here", inside the box that holds the control
	 * with the sentence's last stretch (Say's tail): the span's own (generated), never
	 * copied. A box that does not wrap is what keeps them on one line, in every engine.
	 */
	.gap {
		word-spacing: 0.35em;
	}
	.gap::before {
		content: '\00A0';
	}
	.why {
		display: grid;
		grid-template-columns: var(--label-w) minmax(0, 1fr);
		column-gap: 0.5rem;
		font-size: 0.93em;
	}
	/* a group's label: its icon and its word, once, at the left of its lines */
	.label {
		display: inline-flex;
		align-items: center;
		align-self: start;
		gap: 0.3em;
		font-size: 0.8rem;
		font-weight: 600;
		line-height: 1.35;
		color: var(--note-ink);
		padding-top: 0.2rem;
	}
	/* a label longer than its column ("Lean's library says") goes on to a second line */
	.label :global(svg) {
		flex: none;
		align-self: start;
		margin-top: 0.1em;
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
	/* the notes' groups share one column of labels, so that their lines begin at one edge */
	.notes {
		display: grid;
		grid-template-columns: var(--label-w) minmax(0, 1fr);
		column-gap: 0.5rem;
		row-gap: 0.45rem;
		margin-top: 0.15rem;
	}
	.group {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
	}
	.group ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* on a narrow column the label stands above its lines, which then have the column's
	   width; they begin under the label's word, after its icon */
	@container (max-width: 24rem) {
		.group,
		.why {
			display: block;
		}
		.label {
			display: flex;
			padding-top: 0;
		}
		.group :is(ul, .lines),
		.why ul,
		.why .more {
			padding-inline-start: calc(13px + 0.3rem);
		}
	}
	.guide .lines {
		padding-top: 0.05rem;
	}
	.note {
		font-size: 0.86em;
		color: var(--note-ink);
		line-height: 1.45;
		padding-top: 0.1rem;
	}
	.note + .note {
		margin-top: 0.15rem;
	}
	.note code {
		font-family: var(--mono);
		font-size: 0.92em;
	}
	/* a short piece of Lean in a note, such as `¬(a = b)` or `0 !`, is never cut across two lines */
	.note :global(code.short) {
		white-space: nowrap;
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
	.unread {
		display: flex;
		align-items: center;
		gap: 0.4em;
		color: var(--note-ink);
		font-style: italic;
	}
</style>
