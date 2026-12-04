<!--
	The reading of one block: everything needed to follow it is open. A press
	only adds (the library facts past the first three, everything known at a
	point, Lean's own description of a word).
-->
<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import Library from '@lucide/svelte/icons/library';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import Compass from '@lucide/svelte/icons/compass';
	import MessageSquareText from '@lucide/svelte/icons/message-square-text';
	import CircleDashed from '@lucide/svelte/icons/circle-dashed';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { KIND_WORDS, S } from '#lib/reading/sentences.js';
	import { commentWords, type ReadBlock } from '#lib/reading/read.js';
	import { KIND_ICONS } from './kinds.js';
	import { prefs } from './prefs.svelte.js';
	import Say from './Say.svelte';
	import Prose from './Prose.svelte';
	import Known from './Known.svelte';

	let { r }: { r: ReadBlock } = $props();
	const b = $derived(r.block);
	const shown = new SvelteSet<string>();
	function flip(k: string) {
		if (shown.has(k)) shown.delete(k);
		else shown.add(k);
	}
</script>

{#snippet icon(kind: keyof typeof KIND_ICONS)}
	{@const I = KIND_ICONS[kind]}
	<span class="icon" title={KIND_WORDS[kind]}>
		<I size={16} strokeWidth={1.75} aria-hidden="true" />
	</span>
{/snippet}

<div class="reading">
	{#each r.guide as g, i (i)}
		<div class="voice guide" data-guide>
			<p class="who"><Compass size={15} strokeWidth={1.75} aria-hidden="true" /> {S.guideNote}</p>
			<p class="gtitle">{g.title}</p>
			<Prose text={g.text} small />
		</div>
	{/each}

	{#if b.kind === 'doc' && b.comment}
		<div class="voice author">
			<p class="who">
				<MessageSquareText size={15} strokeWidth={1.75} aria-hidden="true" />
				{S.authorsDescription}
			</p>
			<Prose text={commentWords(b.comment.text)} />
		</div>
	{:else if b.kind === 'comment' && b.comment}
		<div class="voice author">
			<p class="who">
				<MessageSquareText size={15} strokeWidth={1.75} aria-hidden="true" />
				{S.authorsWords}
			</p>
			<Prose text={commentWords(b.comment.text)} small />
		</div>
	{/if}

	{#if r.command}
		<p class="sentence plain"><Say say={r.command} /></p>
	{/if}

	{#if r.statement}
		<p class="sentence">
			{@render icon(r.statement.kind)}<strong><Say say={r.statement.lead} /></strong>
			<Say say={r.statement.say} />
		</p>
		{#each r.statement.start ?? [] as s, i (i)}
			<p class="changed"><Say say={s} /></p>
		{/each}
		{#if r.statement.proof}
			{@const p = r.statement.proof}
			<div class="step">
				<p class="sentence">
					{@render icon(p.kind)}<strong><Say say={p.lead} /></strong><Say say={p.say} />
				</p>
				{#if p.why.length}
					<div class="why">
						<p class="label">{S.why}</p>
						<ul>
							{#each p.why as f (f.full)}
								<li><code class="name" title={f.full}>{f.name}</code>: <Say say={f.say} /></li>
							{/each}
						</ul>
					</div>
				{/if}
			</div>
		{/if}
		{#if b.bodyUnread}
			<p class="unread" data-unread>
				<CircleDashed size={15} strokeWidth={1.75} aria-hidden="true" />
				{S.unreadBody}
			</p>
		{/if}
	{/if}

	{#each r.steps as s (s.row.id)}
		<div class="step">
			<p class="sentence">
				{@render icon(s.kind)}<strong><Say say={s.lead} /></strong><Say say={s.say} />
			</p>
			{#if s.why.length}
				<div class="why">
					<p class="label">{S.why}</p>
					<ul>
						{#each shown.has(`why:${s.row.id}`) ? s.why : s.why.slice(0, 3) as f (f.full)}
							<li><code class="name" title={f.full}>{f.name}</code>: <Say say={f.say} /></li>
						{/each}
					</ul>
					{#if s.why.length > 3}
						<button type="button" class="press" onclick={() => flip(`why:${s.row.id}`)}>
							{shown.has(`why:${s.row.id}`) ? S.whyLess : S.whyMore(s.why.length - 3)}
						</button>
					{/if}
				</div>
			{/if}
			{#each s.whyNote as w, i (i)}
				<p class="note"><Say say={w} /></p>
			{/each}
			{#each s.changed as c, i (i)}
				<p class="changed"><Say say={c} /></p>
			{/each}
			{#if r.model}
				<button
					type="button"
					class="press"
					aria-expanded={shown.has(`known:${s.row.id}`)}
					onclick={() => flip(`known:${s.row.id}`)}
				>
					{#if shown.has(`known:${s.row.id}`)}<ChevronDown
							size={14}
							aria-hidden="true"
						/>{:else}<ChevronRight size={14} aria-hidden="true" />{/if}
					{S.known}
				</button>
				{#if shown.has(`known:${s.row.id}`)}
					<Known model={r.model} row={s.row} />
				{/if}
			{/if}
		</div>
	{/each}

	{#each r.comments as c, i (i)}
		<div class="voice author">
			<p class="who">
				<MessageSquareText size={15} strokeWidth={1.75} aria-hidden="true" />
				{S.authorsWords}
			</p>
			<Prose text={commentWords(c)} small />
		</div>
	{/each}

	{#each r.docs as d (d.full)}
		<div class="voice library">
			<p class="who">
				<Library size={15} strokeWidth={1.75} aria-hidden="true" />
				{S.libraryWords(d.library ?? S.leanLib)}<code>{d.full}</code>
			</p>
			<Prose text={d.doc} small />
		</div>
	{/each}

	{#if prefs.explain}
		{#each r.words as w (w.word)}
			<div class="voice word">
				<p class="who">
					<GraduationCap size={15} strokeWidth={1.75} aria-hidden="true" />
					{S.leanWord}<code>{w.word}</code>
				</p>
				<Prose text={w.plain} small />
				{#if w.lean}
					<button
						type="button"
						class="press"
						aria-expanded={shown.has(`lean:${w.word}`)}
						onclick={() => flip(`lean:${w.word}`)}
					>
						{shown.has(`lean:${w.word}`) ? S.leanOwnHide : S.leanOwn}
					</button>
					{#if shown.has(`lean:${w.word}`)}
						<div class="leanown"><Prose text={w.lean} small /></div>
					{/if}
				{/if}
			</div>
		{/each}
	{/if}

	{#if r.unread}
		<p class="unread" data-unread>
			<CircleDashed size={15} strokeWidth={1.75} aria-hidden="true" />
			{S.noReading}
		</p>
	{/if}
</div>

<style>
	.reading {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		line-height: 1.55;
	}
	p {
		margin: 0;
	}
	.sentence strong {
		font-weight: 650;
		margin-right: 0.3em;
	}
	.icon {
		display: inline-flex;
		vertical-align: -0.2em;
		margin-right: 0.4em;
		color: var(--ink-2);
	}
	.plain {
		color: var(--ink-2);
	}
	.why .label {
		font-weight: 600;
		font-size: 0.92em;
	}
	.why ul {
		margin: 0.1rem 0 0;
		padding-left: 1.2em;
	}
	.why li {
		margin: 0.1rem 0;
	}
	.name {
		font-family: var(--mono);
		font-size: 0.9em;
	}
	.note,
	.changed {
		color: var(--ink-2);
	}
	.step {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.press {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		font: inherit;
		font-size: 0.86em;
		color: var(--ink-2);
		background: none;
		border: var(--line, 1px) solid var(--hairline);
		border-radius: var(--r-small, 4px);
		padding: 0.1rem 0.5rem;
		cursor: pointer;
	}
	.press:hover {
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.voice {
		font-size: 0.95em;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.35em;
		font-size: 0.82em;
		font-weight: 600;
		color: var(--ink-3);
		margin-bottom: 0.15rem;
	}
	.who code {
		font-family: var(--mono);
		font-weight: 500;
	}
	.author {
		color: var(--ink-2);
	}
	.guide {
		background: var(--gold-bg, var(--paper-2));
		border-radius: var(--r-small, 4px);
		padding: 0.5rem 0.75rem;
	}
	.gtitle {
		font-weight: 650;
	}
	.word .press {
		margin-top: 0.3rem;
	}
	.leanown {
		margin-top: 0.3rem;
		color: var(--ink-2);
	}
	.unread {
		display: flex;
		align-items: center;
		gap: 0.4em;
		color: var(--ink-3);
		font-style: italic;
	}
</style>
