<!--
	One of the guide's notes: its label (unless a label column beside it says it),
	its title in bold, its text. A "line 135"
	it names becomes a link to that line of the Lean. Beside a step it stands in
	the reading; about a whole theorem it stands above the theorem, across the page.
-->
<script lang="ts">
	import Compass from '@lucide/svelte/icons/compass';
	import { S } from '#lib/reading/sentences.js';
	import type { GuideNote } from '#lib/reading/read.js';
	import Inline from './Inline.svelte';

	/** `label`: the note says "Guide's note" itself (off where a label column says it). */
	let { g, label = true }: { g: GuideNote; label?: boolean } = $props();

	/** The note cut at each "line 135" it names. */
	function lineLinks(t: string): (string | { n: number; text: string })[] {
		const out: (string | { n: number; text: string })[] = [];
		let last = 0;
		for (const m of t.matchAll(/\b[Ll]ine (\d+)\b/gu)) {
			if (m.index > last) out.push(t.slice(last, m.index));
			out.push({ n: Number(m[1]), text: m[0] });
			last = m.index + m[0].length;
		}
		if (last < t.length) out.push(t.slice(last));
		return out;
	}
</script>

<div class="guide" data-guide>
	<p>
		{#if label}<span class="gwho">
				<Compass size={14} strokeWidth={1.75} aria-hidden="true" />
				{S.guideNote}
			</span>{/if}
		<strong>{g.title}.</strong>
		{#each lineLinks(g.text) as part, k (k)}{#if typeof part === 'string'}<Inline
					text={part}
				/>{:else}<a class="line-link" href="#L{part.n}">{part.text}</a>{/if}{/each}
	</p>
</div>

<style>
	p {
		margin: 0;
	}
	.guide {
		font-size: 0.88em;
		color: var(--ink-2);
		line-height: 1.45;
	}
	.gwho {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		color: var(--note-ink);
		font-weight: 600;
		margin-right: 0.3em;
	}
	.guide strong {
		font-weight: 650;
		color: var(--ink);
	}
	.line-link {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 2px;
	}
</style>
