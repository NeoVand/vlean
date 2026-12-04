<!--
	The full Lean source of the file, with the selected row's range highlighted
	and scrolled into view. Lean text stays the source of truth.
-->
<script lang="ts">
	import type { Range } from '#lib/derive/index.js';
	import { lineCut } from './format';

	interface Props {
		source: string;
		path: string;
		/** The declaration's lines, lightly marked. */
		decl: [number, number];
		range: Range | null;
		onClose: () => void;
	}

	let { source, path, decl, range, onClose }: Props = $props();

	const lines = $derived(source.split('\n'));

	/** Keep the highlighted range in view: re-runs when the range changes. */
	function follow(scroller: HTMLElement) {
		const target = range?.[0] ?? decl[0];
		const el = scroller.querySelector<HTMLElement>(`[data-line="${target}"]`);
		if (el) scroller.scrollTop = Math.max(0, el.offsetTop - scroller.clientHeight / 3);
	}
</script>

<aside class="drawer" aria-label="Lean source">
	<header>
		<span class="title">Lean</span>
		<span class="path">{path}</span>
		<button
			class="close"
			data-box="control"
			data-size="small"
			data-icon
			onclick={onClose}
			aria-label="Close the Lean source"
		>
			<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
				<path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" />
			</svg>
		</button>
	</header>
	<div class="scroll" {@attach follow}>
		<pre><code
				>{#each lines as line, i (i)}{@const n = i + 1}{@const cut = range
						? lineCut(line, n, range)
						: null}<span
						class={['l', n >= decl[0] && n <= decl[1] && 'in-decl', cut && 'hit']}
						data-line={n}
						><span class="n">{n}</span>{#if cut}{line.slice(0, cut[0])}<mark
								>{line.slice(cut[0], cut[1])}</mark
							>{line.slice(cut[1])}{:else}{line}{/if}</span
					>{/each}</code
			></pre>
	</div>
</aside>

<style>
	.drawer {
		position: fixed;
		top: 0;
		right: 0;
		bottom: 0;
		width: min(40rem, 100vw);
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border-left: 1px solid var(--hairline-strong);
		box-shadow: -18px 0 40px -28px color-mix(in srgb, var(--shadow) 35%, transparent);
		z-index: 30;
	}
	header {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		padding: 0.9rem 1rem 0.75rem 1.25rem;
		border-bottom: 1px solid var(--hairline);
	}
	.title {
		font-family: var(--sans);
		font-weight: 600;
		font-size: 0.95rem;
	}
	.path {
		font-family: var(--mono);
		font-size: 0.75rem;
		color: var(--ink-3);
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* an icon control (app.css, data-box, data-icon) */
	.close {
		border: var(--line) solid var(--hairline);
		background: transparent;
		color: var(--ink-2);
		cursor: pointer;
		align-self: center;
	}
	.close:hover {
		border-color: var(--hairline-strong);
		color: var(--ink);
	}
	.scroll {
		flex: 1;
		overflow: auto;
		position: relative;
	}
	pre {
		margin: 0;
		padding: 0.75rem 0;
		font-family: var(--mono);
		font-size: 0.78rem;
		line-height: 1.3rem;
		color: var(--ink-3);
	}
	.l {
		display: block;
		padding-right: 1rem;
		white-space: pre;
	}
	.in-decl {
		color: var(--ink);
	}
	.n {
		display: inline-block;
		width: 3.25rem;
		padding-right: 1rem;
		text-align: right;
		color: var(--ink-3);
		opacity: 0.7;
		user-select: none;
	}
	.hit {
		background: color-mix(in srgb, var(--gold) 10%, transparent);
	}
	mark {
		background: var(--gold-bg);
		color: var(--ink);
		border-radius: 2px;
	}
</style>
