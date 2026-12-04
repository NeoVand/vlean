<!--
	The selected fact, in one line: where it is made and where it is used, uses
	by name and silent uses apart. Each line number goes to its row.
-->
<script lang="ts">
	import { WORDS, lineOf, varAt, type Thread, type ThreadUse } from '#lib/derive/index.js';
	import FactHandle from './FactHandle.svelte';
	import Formula from './Formula.svelte';
	import { getReader } from './context';

	interface Props {
		thread: Thread;
		onJump: (id: string) => void;
	}

	let { thread, onJump }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const at = $derived(reader.selected ? (reader.threads.index.get(reader.selected) ?? -1) : -1);
	const v = $derived(at >= 0 ? varAt(reader.threads, thread, at) : thread.vars[0]);
	/** One use per source line: two rows on one line (`cases n <;> …`) are one place to go. */
	const byLine = (list: ThreadUse[]) => {
		const lines = list.map((u) => lineOf(reader.model.byId.get(u.row)));
		return list.filter((_, i) => lines.indexOf(lines[i]) === i);
	};
	const named = $derived(byLine(thread.uses.filter((u) => u.inTerm && u.named)));
	const silent = $derived(byLine(thread.uses.filter((u) => u.inTerm && !u.named)));
	/** Named by a row's text, not in the term that row built. */
	const nameOnly = $derived(thread.uses.filter((u) => !u.inTerm));
	const pinned = $derived(reader.pins.has(thread.id));
	const line = (id: string) => lineOf(reader.model.byId.get(id)) ?? '?';
</script>

<div class="fact-bar" role="group" aria-label="Selected fact">
	<button
		class={['pin', pinned && 'on']}
		data-box="control"
		data-size="small"
		data-icon
		aria-pressed={pinned}
		title={pinned ? WORDS.unpin : WORDS.pin}
		onclick={() => reader.togglePin(thread.id)}
	>
		<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
			<path
				d="M9.5 1.5 14.5 6.5 12 7.5 9.5 10 9 13.5 2.5 7 6 6.5 8.5 4Z M5.5 10.5 1.5 14.5"
				fill={pinned ? 'currentColor' : 'none'}
				stroke="currentColor"
				stroke-width="1.3"
				stroke-linejoin="round"
				stroke-linecap="round"
			/>
		</svg>
		<span class="sr">{pinned ? WORDS.unpin : WORDS.pin}</span>
	</button>
	<span class="what">
		<FactHandle {thread}><Formula f={{ text: `${v.name} : ${v.type}` }} clip /></FactHandle>
	</span>
	<span class="where">
		{#if thread.made}
			<span class="word">{WORDS.madeAtLine}</span>
			<button class="ln" onclick={() => thread.made && onJump(thread.made)}>
				{line(thread.made)}
			</button>
		{:else}
			<span class="word">{WORDS.inStatement}</span>
		{/if}
		{#if !thread.uses.length}
			<span class="dot">·</span><span class="word">{WORDS.notInProof}</span>
		{:else if !named.length && !silent.length}
			<span class="dot">·</span><span class="word">{WORDS.namedNever}</span>
		{/if}
		{#if named.length}
			<span class="dot">·</span><span class="word">{WORDS.usedAt}</span>
			{#each named as u, i (u.row)}<button class="ln" onclick={() => onJump(u.row)}>
					{line(u.row)}
				</button>{#if i < named.length - 1}<span class="comma">,</span>{/if}{/each}
		{/if}
		{#if silent.length}
			<span class="dot">·</span><span class="word">{WORDS.silentAt(silent.length)}</span>
			{#each silent as u, i (u.row)}<button class="ln silent" onclick={() => onJump(u.row)}>
					{line(u.row)}
				</button>{#if i < silent.length - 1}<span class="comma">,</span>{/if}{/each}
		{/if}
		{#if nameOnly.length && (named.length || silent.length)}
			<span class="dot">·</span><span class="word">{WORDS.namedNotInTermAt}</span>
			{#each nameOnly as u, i (u.row)}<button class="ln name-only" onclick={() => onJump(u.row)}>
					{line(u.row)}
				</button>{#if i < nameOnly.length - 1}<span class="comma">,</span>{/if}{/each}
		{:else if nameOnly.length}
			{#each nameOnly as u, i (u.row)}<button class="ln name-only" onclick={() => onJump(u.row)}>
					{line(u.row)}
				</button>{#if i < nameOnly.length - 1}<span class="comma">,</span>{/if}{/each}
		{/if}
	</span>
	<button
		class="close"
		data-box="control"
		data-size="small"
		data-icon
		title={WORDS.letGo}
		onclick={() => reader.selectFact(null)}
	>
		<span aria-hidden="true">×</span><span class="sr">{WORDS.letGo}</span>
	</button>
</div>

<style>
	.fact-bar {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		min-width: 0;
		padding: 0.3rem 0 0.45rem;
		font-size: 0.95rem;
	}
	.what {
		flex: 0 1 auto;
		min-width: 4rem;
		max-width: 45%;
		overflow: hidden;
		font-family: var(--serif);
	}
	.where {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.3rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		color: var(--ink-2);
	}
	.word {
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.95rem;
	}
	.dot {
		color: var(--hairline-strong);
	}
	.comma {
		margin-left: -0.3rem;
	}
	.ln {
		border: 0;
		background: none;
		padding: 0 0.1rem;
		font-family: var(--sans);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		color: var(--teal);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.ln.silent {
		color: var(--ink-3);
	}
	.ln.name-only {
		color: var(--ink-3);
		text-decoration-style: dotted;
		text-decoration-color: currentColor;
	}
	.ln:hover {
		text-decoration-color: currentColor;
	}
	/* icon controls (app.css, data-box, data-icon) */
	.pin,
	.close {
		flex: none;
		align-self: center;
		border: var(--line) solid var(--hairline);
		background: none;
		color: var(--ink-2);
		cursor: pointer;
	}
	.pin:hover,
	.close:hover {
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.pin.on {
		color: var(--gold-ink);
		background: var(--gold-bg);
	}
	.close {
		margin-left: auto;
		font-size: 1.1rem;
		line-height: 1;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
