<!--
	The claims enclosing the current row, from the theorem down. Each is a way back.
-->
<script lang="ts">
	import { crumbRows, type Row } from '#lib/derive/index.js';
	import Formula from './Formula.svelte';

	interface Props {
		/** What the proof is to show: the conclusion of the initial goal. */
		statement: string;
		chain: Row[];
		onJump: (id: string | null) => void;
		/** At a line inside a row (a chain's): the goal at that state, the last crumb. */
		now?: string;
	}

	let { statement, chain: enclosing, onJump, now: at }: Props = $props();

	/** Two crumbs in a row that print the same are one crumb (the outer one). */
	const chain = $derived(crumbRows(statement, enclosing));
	const last = $derived(chain.length ? chain[chain.length - 1].label?.text : statement);
	const now = $derived(at === last ? undefined : at);

	/** Past two enclosing claims, the middle ones fold into "… n" (named on hover); no crumb collapses. */
	const KEEP = 2;
	const hidden = $derived(chain.length > KEEP ? chain.slice(0, chain.length - KEEP) : []);
	const shown = $derived(chain.length > KEEP ? chain.slice(-KEEP) : chain);
</script>

<nav class="bar" aria-label="Still to show">
	<span class="label">Still to show</span>
	<ol>
		<li class={{ last: chain.length === 0 && !now }}>
			<button onclick={() => onJump(null)} title={statement}>
				<Formula f={{ text: statement }} clip />
			</button>
		</li>
		{#if chain.length > 1}
			<!-- on a phone every middle crumb folds here; on a wide screen, the ones past two -->
			<li class={['gap', !hidden.length && 'narrow-only']}>
				<span class="sep" aria-hidden="true">›</span>
				<span
					class="hidden"
					title={chain
						.slice(0, -1)
						.map((r) => r.label?.text ?? r.tag)
						.join('\n› ')}
					aria-label={`${chain.length - 1} more enclosing claims`}
				>
					… <span class="wide">{hidden.length}</span><span class="narrow">{chain.length - 1}</span>
				</span>
			</li>
		{/if}
		{#each shown as r, i (r.id)}
			<li class={{ last: i === shown.length - 1 && !now }}>
				<span class="sep" aria-hidden="true">›</span>
				<button onclick={() => onJump(r.id)} title={r.label?.text}>
					{#if r.caseTag && r.role === 'header'}<span class="case">{r.caseTag}</span>{/if}
					<Formula f={{ text: r.label?.text ?? r.tag }} clip />
				</button>
			</li>
		{/each}
		{#if now}
			<li class="last now">
				<span class="sep" aria-hidden="true">›</span>
				<span class="here" title={now}><Formula f={{ text: now }} clip /></span>
			</li>
		{/if}
	</ol>
</nav>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		min-height: 2.5rem;
		padding: 0.35rem 0;
	}
	.label {
		flex: none;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	ol {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		min-width: 0;
		flex: 1;
	}
	li {
		display: flex;
		align-items: center;
		min-width: 0;
		flex: 0 1 auto;
		max-width: 16rem;
	}
	li.last {
		flex: 0 1 auto;
		max-width: none;
	}
	li:not(.last) {
		flex-shrink: 3;
	}
	.sep {
		color: var(--ink-3);
		padding: 0 0.3rem;
	}
	/* the fold of the middle crumbs never shrinks: it is what stands for them */
	li.gap:not(.last) {
		flex: none;
		max-width: none;
	}
	.hidden {
		color: var(--ink-3);
		padding: 0 0.2rem;
		cursor: default;
	}
	li:not(.last):not(.gap) {
		min-width: 4.5rem;
	}
	button {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
		min-width: 0;
		max-width: 100%;
		border: 1px solid var(--hairline);
		background: var(--surface);
		border-radius: 5px;
		padding: 0.1rem 0.55rem;
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.5rem;
		color: var(--ink-2);
		cursor: pointer;
	}
	li.last button {
		color: var(--ink);
		border-color: var(--hairline-strong);
	}
	/* the goal at a line of a chain: not a way back, so not a button; dashed like what is still to show */
	.here {
		display: flex;
		min-width: 0;
		max-width: 100%;
		border: 1px dashed var(--gold-line);
		background: var(--surface);
		border-radius: 5px;
		padding: 0.1rem 0.55rem;
		font-family: var(--serif);
		font-size: 0.95rem;
		line-height: 1.5rem;
		color: var(--ink);
	}
	button:hover {
		border-color: var(--ink-3);
		color: var(--ink);
	}
	.case {
		flex: none;
		font-family: var(--mono);
		font-size: 0.7rem;
		color: var(--case-ink);
	}
	.narrow,
	.narrow-only {
		display: none;
	}
	@media (max-width: 40rem) {
		.label {
			display: none;
		}
		li:not(.last):not(:first-child):not(.gap) {
			display: none;
		}
		.wide {
			display: none;
		}
		.narrow {
			display: inline;
		}
		li.narrow-only {
			display: flex;
		}
		li:first-child:not(.last) {
			max-width: 5.5rem;
		}
	}
</style>
