<!--
	The stage: a picture of what the proof talks about at the selected step.
	How many granted facts it drew, tagged and listed (each count a handle that
	lights those facts on the board), whether the claim is drawn, then one line
	per ordered number type that has something to draw, the sets and maps
	under them, and the fixed sentence, built from the clauses that are true.
	With nothing drawn and nothing tagged it is one plain line (the word, that
	there is nothing to draw, the listed count), and with nothing at all it is
	not shown (`stageLook`). In the band over the rows a handle folds it to its
	counts; the page holds the fold (below 1180 px the band starts folded).
-->
<script lang="ts">
	import { WORDS } from '#lib/derive/index.js';
	import { stageLook, type Stage } from '#lib/derive/stage/index.js';
	import StageLine from './StageLine.svelte';
	import StageSets from './StageSets.svelte';

	interface Props {
		stage: Stage;
		glow: ReadonlySet<string> | null;
		onglow: (ids: string[] | null) => void;
		/** In the band over the rows: it can fold to its counts line. */
		band?: boolean;
		/** Folded to its counts line (the band only; the page holds the state). */
		folded?: boolean;
		onfold?: () => void;
	}

	let { stage, glow, onglow, band = false, folded = false, onfold }: Props = $props();

	const kinds = ['drawn', 'tagged', 'listed'] as const;
	const look = $derived(stageLook(stage));
	let setsAsked = $state(false);
	const pictured = $derived(stage.axes.length > 0 || !!stage.sets);
	const claimDrawn = $derived(stage.axes.some((a) => a.claim) || !!stage.sets?.claim);
	/** The fixed sentence: only its true clauses. */
	const sentence = $derived.by(() => {
		if (!pictured) return '';
		const out: string[] = [WORDS.scale.notToScale];
		if (stage.axes.some((a) => a.signs.some((s) => s.byValue))) out.push(WORDS.scale.byValue);
		const granted =
			stage.axes.some((a) => a.marks.some((m) => m.sources.some((s) => !s.claim))) ||
			!!stage.sets?.shapes.some(
				(s) =>
					s.parts.some((p) => p.sources.some((x) => !x.claim)) ||
					s.dots.some((d) => d.sources.some((x) => !x.claim))
			);
		if (granted) out.push(WORDS.scale.granted);
		if (claimDrawn) out.push(WORDS.scale.claim);
		return out.join(' ');
	});
	/** A count clicked stays lit until clicked again or the step changes. */
	let held = $derived.by(() => {
		void stage;
		return null as (typeof kinds)[number] | null;
	});
	function light(k: (typeof kinds)[number] | null) {
		onglow(k ? stage.counts[k] : held ? stage.counts[held] : null);
	}
</script>

{#snippet count(k: (typeof kinds)[number])}<button
		class={['count', held === k && 'on']}
		aria-pressed={held === k}
		data-count={k}
		disabled={stage.counts[k].length === 0}
		onpointerenter={() => light(k)}
		onpointerleave={() => light(null)}
		onfocus={() => light(k)}
		onblur={() => light(null)}
		onclick={() => {
			held = held === k ? null : k;
			light(held);
		}}
	>
		{WORDS[k]}
		<span class="n">{stage.counts[k].length}</span>
	</button>{/snippet}

{#if look === 'line'}
	<!-- nothing drawn, nothing tagged: one plain line, no panel -->
	<p class={['stage', 'line', band && 'band']} aria-label={WORDS.stage}>
		<span class="word">{WORDS.stage}</span><span class="dot">·</span><span class="none">
			{WORDS.nothingToDraw}
		</span><span class="dot">·</span>{@render count('listed')}
	</p>
{:else if look === 'panel'}
	<section class={['stage', band && 'band', folded && 'folded']} aria-label={WORDS.stage}>
		<h3>
			{#if band}
				<button
					class="fold"
					aria-expanded={!folded}
					aria-label={folded ? WORDS.unfoldStage : WORDS.foldStage}
					title={folded ? WORDS.unfoldStage : WORDS.foldStage}
					onclick={() => onfold?.()}
				>
					<svg
						width="10"
						height="10"
						viewBox="0 0 10 10"
						aria-hidden="true"
						class={[folded && 'shut']}
					>
						<path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" />
					</svg>
					{WORDS.stage}
				</button>
			{:else}
				{WORDS.stage}
			{/if}
			<span class="counts">
				{#each kinds as k, i (k)}{#if i}<span class="dot">·</span>{/if}{@render count(
						k
					)}{/each}{#if claimDrawn}<span class="dot">·</span><span class="claim-drawn">
						{WORDS.claimDrawn}
					</span>{/if}
			</span>
		</h3>
		{#if !folded}
			{#if stage.axes.length}
				<div class="lines">
					{#each stage.axes as a (a.type)}
						<StageLine axis={a} {glow} {onglow} />
					{/each}
				</div>
			{/if}
			{#if stage.sets && (stage.sets.touched || setsAsked || !stage.axes.length)}
				<StageSets sets={stage.sets} {glow} {onglow} compact={stage.axes.length > 0} />
			{/if}
			{#if stage.sets && !stage.sets.touched && stage.axes.length}
				<!-- a sets picture the step does not touch waits behind a button, as untouched numbers do -->
				<button class="more" aria-expanded={setsAsked} onclick={() => (setsAsked = !setsAsked)}>
					{setsAsked ? WORDS.hideSets : WORDS.showSets(stage.sets.shapes.length)}
				</button>
			{/if}
			{#if sentence}<p class="scale">{sentence}</p>{/if}
			{#if stage.cycle.size}<p class="scale">{WORDS.noOrderLine}</p>{/if}
		{/if}
	</section>
{/if}

<style>
	.stage {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding-bottom: 0.5rem;
		border-bottom: 1px solid var(--hairline);
	}
	/* in the band the stage is the panel's whole content: the panel's border is its only line */
	.stage.band {
		padding-bottom: 0;
		border-bottom: 0;
	}
	/* folded, or with nothing to draw: one line of 32 px */
	.stage.folded {
		justify-content: center;
		min-height: 32px;
	}
	.stage.line {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		align-items: baseline;
		align-content: center;
		min-height: 32px;
		margin: 0;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--ink-3);
	}
	.stage.line:not(.band) {
		padding-bottom: 0.5rem;
		border-bottom: 1px solid var(--hairline);
	}
	.line .word {
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.line .none {
		font-style: italic;
	}
	h3 {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.5rem;
		margin: 0;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-3);
	}
	.counts {
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
	}
	.dot {
		margin: 0 0.3rem;
		color: var(--hairline-strong);
	}
	/* a text button (polish.md, decisions after round 1): no box in any state; its dotted
	   underline turns solid when pointed at, gold while it holds the light */
	.count {
		border: 0;
		background: none;
		padding: 0;
		font: inherit;
		color: var(--ink-2);
		cursor: pointer;
	}
	.count:disabled {
		cursor: default;
		color: var(--ink-3);
	}
	.count .n {
		font-variant-numeric: tabular-nums;
		color: var(--ink);
		text-decoration: underline dotted var(--hairline-strong);
		text-underline-offset: 3px;
	}
	.count:not(:disabled):hover .n {
		text-decoration-style: solid;
		text-decoration-color: var(--ink-3);
	}
	.count.on .n {
		text-decoration-style: solid;
		text-decoration-color: var(--gold-line);
	}
	.fold {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		border: 0;
		background: none;
		padding: 0.1rem 0.2rem 0.1rem 0;
		font: inherit;
		letter-spacing: inherit;
		text-transform: inherit;
		color: inherit;
		cursor: pointer;
		border-radius: 3px;
	}
	.fold:hover {
		color: var(--ink);
	}
	.fold svg {
		transition: transform 150ms ease;
	}
	.fold svg.shut {
		transform: rotate(-90deg);
	}
	.more {
		align-self: flex-start;
		border: 0;
		background: none;
		padding: 0.1rem 0.2rem;
		font-family: var(--sans);
		font-size: 0.8rem;
		color: var(--teal);
		text-decoration: underline dotted;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.claim-drawn {
		color: var(--gold-ink);
	}
	.lines {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		overflow-x: auto;
		padding: 0.1rem 0.1rem 0.2rem;
	}
	.scale {
		margin: 0;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-style: italic;
		color: var(--ink-3);
	}
</style>
