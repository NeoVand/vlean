<!--
	One line of the stage: the numbers of one ordered type, placed only by what
	is granted. Marks on the main rail in the order the facts give, the sign
	between neighbours with the fact's name beneath; a number of unknown order
	on a bar below, from the column of its lower bound to that of its upper
	bound (a missing bound fades out), joined to the axis by short dotted
	verticals that carry their sign and fact; spans for interval sets; bands
	for `c ≤ g t` and `g t ≤ c`; the claim in gold, dashed. No slanted lines.
	Only the numbers the step touches get bars; the rest wait behind a button.
	Positions are percentages of the line, so that a pushed mark slides.
-->
<script lang="ts">
	import type { Axis, LineBar, LineMark, LineSign, Source } from '#lib/derive/stage/index.js';
	import { WORDS, type Formula as FormulaT } from '#lib/derive/index.js';
	import Formula from './Formula.svelte';
	import StageDisc from './StageDisc.svelte';
	import { tick } from 'svelte';
	import { getReader } from './context';
	import { lens } from './lens.svelte.js';

	interface Props {
		axis: Axis;
		/** Fact ids lit from elsewhere on the board. */
		glow: ReadonlySet<string> | null;
		onglow: (ids: string[] | null) => void;
	}

	let { axis, glow, onglow }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const uid = $props.id();

	/** Narrowest and widest column, in px; the line scrolls sideways when the columns need more room. */
	const COL_MIN = 58;
	const COL_MAX = 170;
	/** Labels shown on a mark (an equation can merge many); the rest on pointing. */
	/** Names shown on a mark until asked: the shortest; the equal ones open with "+ n equal". */
	const LABELS = 1;
	/** Marks whose equal names are all shown. */
	let opened = $state<ReadonlySet<string>>(new Set());
	function openNames(key: string, e: Event) {
		e.stopPropagation();
		opened = new Set([...opened, key]);
	}
	const BAND = 24;
	const RAIL = 46;
	/** A label longer than this (code points) is cut in the middle. */
	const LONG = 16;
	/** A label is a formula box, a tag a tag: their heights (polish.md, the kinds). */
	const LABEL_H = 37;
	const TAG_H = 22;
	/**
	 * A span's line runs under its tag, never through it (defect 48): the tag on
	 * top, its line 6 px below. One span's height was 26 with the line at 15,
	 * across the tag; now 36 with the line at 28.
	 */
	const SPAN_LINE = TAG_H + 6;
	const SPAN = SPAN_LINE + 8;

	const spans = $derived(axis.spans);
	const above = $derived(axis.bands.filter((b) => b.above));
	const below = $derived(axis.bands.filter((b) => !b.above));
	const maxTags = $derived(
		Math.min(2, Math.max(0, ...axis.marks.filter((m) => m.rail === 0).map((m) => m.tags.length)))
	);

	/** The numbers the step did not touch, shown on asking. */
	let more = $state(false);
	const hiddenCount = $derived(axis.marks.filter((m) => m.hidden).length);
	const bars = $derived(axis.bars.filter((b) => more || !b.hidden));
	/** A bar's row on screen (hidden bars leave no gap). */
	const row = $derived(new Map(bars.map((b, i) => [b.rail, i + 1])));
	const visibleMarks = $derived(axis.marks.filter((m) => m.rail === 0 || row.has(m.rail)));

	/**
	 * The marks as drawn, measured: a tall label (a typeset sum) makes its row
	 * taller, a wide one its column wider. Nothing on the line is clipped.
	 */
	let drawn = $state.raw<{ h: ReadonlyMap<string, number>; w: number }>({ h: new Map(), w: 0 });
	const tallest = (rail0: boolean) =>
		Math.max(
			0,
			...visibleMarks.filter((m) => (m.rail === 0) === rail0).map((m) => drawn.h.get(m.key) ?? 0)
		);
	function measure(node: HTMLElement) {
		void axis;
		void lens.typeset;
		void opened;
		void more;
		let live = true;
		const run = () => {
			if (!live) return;
			// a plain map: built here, then handed over whole
			// eslint-disable-next-line svelte/prefer-svelte-reactivity
			const h = new Map<string, number>();
			let w = 0;
			for (const el of node.querySelectorAll<HTMLElement>('.mark[data-key]')) {
				h.set(el.dataset.key!, el.offsetHeight);
				w = Math.max(w, el.offsetWidth);
			}
			const same =
				w === drawn.w && h.size === drawn.h.size && [...h].every(([k, v]) => drawn.h.get(k) === v);
			if (!same) drawn = { h, w };
		};
		void tick().then(run);
		void document.fonts?.ready.then(() => tick()).then(run);
		return () => {
			live = false;
		};
	}

	const top = 4;
	const spanTop = top;
	const aboveTop = $derived(spanTop + spans.length * SPAN + (spans.length ? 4 : 0));
	const axisY = $derived(aboveTop + above.length * BAND + 14);
	const labelTop = $derived(axisY + 8);
	const belowTop = $derived(
		labelTop + Math.max(LABEL_H + Math.max(15, maxTags * TAG_H), tallest(true) + 6) + 4
	);
	const railTop = $derived(belowTop + below.length * BAND + (below.length ? 6 : 0));
	/** A bar's row: its marks, and the signs and names under them. */
	const railStep = $derived(Math.max(RAIL, tallest(false) + 30));
	// the last bar keeps room for the signs and names under it
	const height = $derived(railTop + bars.length * railStep + (bars.length ? 18 : 2));

	const byKey = $derived(new Map(axis.marks.map((m) => [m.key, m])));
	/** Shown labels: the context variable first, then the shortest. */
	const shownLabels = (m: LineMark) =>
		[...m.labels]
			.sort(
				(a, b) => Number(!!b.fvar) - Number(!!a.fvar) || cps(a.text).length - cps(b.text).length
			)
			.slice(0, opened.has(m.key) ? m.labels.length : LABELS);
	/** Even spacing: every column as wide as the widest mark needs (estimated from its text). */
	const col = $derived.by(() => {
		let need = 0;
		for (const m of axis.marks) {
			const shown = shownLabels(m);
			const chars = shown.reduce((n, l) => n + Math.min(LONG, cps(l.text).length), 0);
			// the text, the `=` between labels and the `= …` of hidden ones, the padding
			const labels =
				chars * 9.6 + (shown.length - 1) * 17 + (m.labels.length > shown.length ? 60 : 0) + 22;
			const tags = Math.max(
				0,
				...m.tags.slice(0, 2).map((t) => Math.min(LONG, cps(t.text).length))
			);
			need = Math.max(need, labels, tags * 7.6 + 14);
		}
		// as drawn, when it is wider than the estimate
		need = Math.max(need, drawn.w);
		// and room for the sign between two neighbours (a formula box: its padding too)
		return Math.round(Math.min(COL_MAX + 80, Math.max(COL_MIN, need + 36)));
	});
	const pct = (x: number) => ((x + 0.5) / axis.width) * 100;
	const xOf = (key: string | undefined) => {
		const m = key ? byKey.get(key) : undefined;
		return m ? pct(m.x) : 0;
	};
	const railY = (rail: number) =>
		rail === 0 ? axisY : railTop + ((row.get(rail) ?? 1) - 1) * railStep + 16;
	/** Below a main-rail mark's labels and tags: where a dotted vertical to a bar starts. */
	const under = (key: string) => {
		const m = byKey.get(key);
		return (
			labelTop + Math.max(LABEL_H + Math.min(2, m?.tags.length ?? 0) * TAG_H, drawn.h.get(key) ?? 0)
		);
	};
	/** A bar's ends, in percent: a missing bound fades out past the last mark. */
	const barEnds = (b: LineBar): [number, number] => {
		const first = byKey.get(b.marks[0])!;
		const last = byKey.get(b.marks[b.marks.length - 1])!;
		return [
			b.lo ? xOf(b.lo.mark) : Math.max(0, pct(first.x - 0.7)),
			b.hi ? xOf(b.hi.mark) : Math.min(100, pct(last.x + 0.7))
		];
	};

	const cps = (s: string) => Array.from(s);
	const long = (s: string) => cps(s).length > LONG;

	/** A fact id lit anywhere: pointed at, its thread lit, or lit from the board. */
	function factLit(id: string | null): boolean {
		if (!id) return false;
		if (glow?.has(id) || reader.pointed?.ref === id) return true;
		const t = reader.threads.byFVar.get(id);
		return !!t && reader.lit.has(t.id);
	}
	function markLit(m: LineMark): boolean {
		if (m.fvar && (reader.pointed?.ref === m.fvar || glow?.has(m.fvar))) return true;
		return m.sources.some((s) => factLit(s.fvarId));
	}
	const signLit = (s: LineSign) => s.sources.some((x) => factLit(x.fvarId));

	const ids = (ss: Source[]) => ss.flatMap((s) => (s.fvarId ? [s.fvarId] : []));
	const said = (s: Source) => (s.claim ? `${WORDS.toShow}: ${s.text}` : `${s.name} : ${s.text}`);

	function enterMark(m: LineMark) {
		if (m.fvar) reader.pointVar({ ref: m.fvar, name: m.labels[0].text });
		else onglow(ids(m.sources));
	}
	function enterFacts(ss: Source[]) {
		const own = ss.filter((s) => s.fvarId);
		if (own.length === 1) reader.pointVar({ ref: own[0].fvarId!, name: own[0].name });
		else onglow(ids(ss));
	}
	function leave() {
		reader.pointVar(null);
		onglow(null);
	}
	/** Enter or click: select the fact (its thread), as a fact handle does. */
	function choose(ss: Source[], e: Event) {
		if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		const id = ss.find((s) => s.fvarId)?.fvarId;
		const t = id ? reader.threads.byFVar.get(id) : undefined;
		if (t) reader.selectFact(t.id);
	}
	const signText = (s: LineSign) => (s.strict ? '<' : '≤');
	const markSaid = (m: LineMark) =>
		[m.labels.map((l) => l.text).join(' = '), ...m.sources.map(said), ...m.tags.map(said)].join(
			'; '
		);
	const signSaid = (s: LineSign) =>
		s.byValue
			? `${byKey.get(s.from)?.labels[0].text} ${signText(s)} ${byKey.get(s.to)?.labels[0].text}: ${WORDS.byValue}`
			: s.sources.map(said).join('; ');
	const label = (f: FormulaT) => f;
</script>

{#snippet text(f: FormulaT)}
	{#if long(f.text)}<span class="cut" data-lean-root data-lean={f.text}>
			<Formula f={label(f)} />
		</span><span class="whole" role="tooltip">
			<Formula f={label(f)} />
		</span>{:else}<Formula f={label(f)} />{/if}
{/snippet}

{#snippet sign(s: LineSign, x: number, y: number, between = true)}
	<span
		data-box="formula"
		class={[
			'sign',
			s.claim && 'claim',
			s.byValue && 'value',
			signLit(s) && 'lit',
			s.sources.some((q) => q.added) && 'added'
		]}
		style:left="{x}%"
		style:top="{y}px"
		role="button"
		tabindex="0"
		aria-label={signSaid(s)}
		title={s.byValue ? WORDS.byValue : undefined}
		data-sign={between ? `${s.from}\u0001${s.to}` : undefined}
		onpointerenter={() => enterFacts(s.sources)}
		onpointerleave={leave}
		onfocus={() => enterFacts(s.sources)}
		onblur={leave}
		onclick={(e) => choose(s.sources, e)}
		onkeydown={(e) => choose(s.sources, e)}
	>
		<span class="op">{signText(s)}</span>
		{#if !s.byValue && !s.claim}<span class="who">
				{s.sources.map((q) => q.name).join(', ')}
			</span>{/if}
	</span>
{/snippet}

<div
	class="line"
	style:min-width="{axis.width * col}px"
	style:height="{height}px"
	data-axis={axis.type}
	{@attach measure}
>
	<svg class="strokes" aria-hidden="true">
		<defs>
			<marker
				id="{uid}-arrow"
				viewBox="0 0 8 8"
				refX="7"
				refY="4"
				markerWidth="8"
				markerHeight="8"
				orient="auto"
			>
				<path d="M1 1 7 4 1 7" fill="none" stroke="currentColor" stroke-width="1.2" />
			</marker>
		</defs>
		<!-- the axis -->
		<line class="axis" x1="0.5%" x2="94%" y1={axisY} y2={axisY} marker-end="url(#{uid}-arrow)" />
		<!-- short dotted verticals: a bar's bounds on the main rail -->
		{#each bars as b (b.rail)}
			{#each [b.lo, b.hi] as e, i (i)}
				{#if e}
					<line
						class={['drop', e.sign && signLit(e.sign) && 'lit']}
						x1="{xOf(e.mark)}%"
						x2="{xOf(e.mark)}%"
						y1={under(e.mark)}
						y2={railY(b.rail)}
					/>
				{/if}
			{/each}
		{/each}
		{#each spans as s, i (i)}
			{@const y = spanTop + i * SPAN + SPAN_LINE}
			{@const x1 = s.lo ? xOf(s.lo) : 0.5}
			{@const x2 = s.hi ? xOf(s.hi) : 94}
			<line
				class={['span', s.source.claim && 'claim']}
				x1="{x1}%"
				x2="{x2}%"
				y1={y}
				y2={y}
				marker-end={s.hi ? undefined : `url(#${uid}-arrow)`}
			/>
			{#if s.lo}<line class="drop" x1="{x1}%" x2="{x1}%" y1={y} y2={axisY} />{/if}
			{#if s.hi}<line class="drop" x1="{x2}%" x2="{x2}%" y1={y} y2={axisY} />{/if}
			{#if s.lo}<circle class={['end', s.loOpen && 'open']} cx="{x1}%" cy={y} r="3.2" />{/if}
			{#if s.hi}<circle class={['end', s.hiOpen && 'open']} cx="{x2}%" cy={y} r="3.2" />{/if}
		{/each}
	</svg>

	<span class="type" style:top="{axisY - 11}px">{axis.type}</span>

	{#each spans as s, i (i)}
		<span
			data-box="tag"
			class={['span-tag', factLit(s.source.fvarId) && 'lit', s.source.added && 'added']}
			style:left="{s.lo ? xOf(s.lo) : 0.5}%"
			style:top="{spanTop + i * SPAN}px"
			role="button"
			tabindex="0"
			aria-label={said(s.source)}
			onpointerenter={() => enterFacts([s.source])}
			onpointerleave={leave}
			onfocus={() => enterFacts([s.source])}
			onblur={leave}
			onclick={(e) => choose([s.source], e)}
			onkeydown={(e) => choose([s.source], e)}
		>
			<span class="who">{s.source.name}</span>
			{#if !long(s.source.text) || cps(s.source.text).length <= 40}<span class="said">
					<Formula f={{ text: s.source.text }} />
				</span>{/if}
		</span>
	{/each}

	{#each [...above.map( (b, i) => ({ b, y: aboveTop + i * BAND }) ), ...below.map( (b, i) => ({ b, y: belowTop + i * BAND }) )] as { b, y } (`${b.above}${b.label}`)}
		<div class="band" style:top="{y}px" style:height="{BAND - 4}px">
			<span class="band-label"><Formula f={{ text: b.label }} /></span>
			{#each b.dots as d (`${d.at}:${d.source.fvarId ?? d.source.text}`)}
				<span
					class={[
						'dot',
						xOf(d.at) > 70 && 'left',
						d.source.claim && 'claim',
						factLit(d.source.fvarId) && 'lit',
						d.source.added && 'added'
					]}
					style:left="{xOf(d.at)}%"
					title={said(d.source)}
					role="button"
					tabindex="0"
					aria-label={said(d.source)}
					onpointerenter={() => enterFacts([d.source])}
					onpointerleave={leave}
					onfocus={() => enterFacts([d.source])}
					onblur={leave}
					onclick={(e) => choose([d.source], e)}
					onkeydown={(e) => choose([d.source], e)}
				>
					<StageDisc claim={d.source.claim} />
					{#if !d.source.claim}<span class="who">{d.source.name}</span>{/if}
				</span>
			{/each}
		</div>
	{/each}

	{#each bars as b (b.rail)}
		{@const [x1, x2] = barEnds(b)}
		<span
			class={['bar', !b.lo && 'fade-lo', !b.hi && 'fade-hi']}
			style:left="{x1}%"
			style:width="{x2 - x1}%"
			style:top="{railY(b.rail)}px"
			data-bar={b.marks.map((k) => byKey.get(k)?.labels[0].text).join(' ')}
			aria-hidden="true"
		></span>
		{#if b.free}
			<span class="free-note" style:top="{railY(b.rail) - 19}px">{WORDS.orderAbove}</span>
		{/if}
	{/each}

	{#each visibleMarks as m (m.key)}
		{@const y = railY(m.rail)}
		<span
			class={['tick', m.witness && 'witness', markLit(m) && 'lit', !m.touched && 'pale']}
			style:left="{pct(m.x)}%"
			style:top="{y}px"
			aria-hidden="true"
		></span>
		<span
			class={[
				'mark',
				m.witness && 'witness',
				m.added && 'added',
				markLit(m) && 'lit',
				!m.touched && !markLit(m) && 'pale'
			]}
			style:left="{pct(m.x)}%"
			style:top="{y + 8}px"
			role="button"
			tabindex="0"
			aria-label={markSaid(m)}
			data-mark={m.labels[0].text}
			data-key={m.key}
			data-rail={m.rail}
			onpointerenter={() => enterMark(m)}
			onpointerleave={leave}
			onfocus={() => enterMark(m)}
			onblur={leave}
			onclick={(e) => choose(m.sources, e)}
			onkeydown={(e) => choose(m.sources, e)}
		>
			<span class="labels" data-box="formula">
				{#each shownLabels(m) as l, i (l.key)}{#if i}<span class="eq">=</span>{/if}{@render text(
						l.formula
					)}{/each}{#if m.labels.length > shownLabels(m).length}<button
						class="equal"
						onclick={(e) => openNames(m.key, e)}
						onkeydown={(e) => e.stopPropagation()}
						aria-label={WORDS.equalNames(m.labels.length - 1)}
					>
						<span class="long">{WORDS.equalNames(m.labels.length - 1)}</span><span class="short">
							+{m.labels.length - 1}
						</span>
					</button>{/if}
			</span>
			{#each m.tags.slice(0, 2) as t, i (i)}
				<span data-box="tag" class={['tag', t.claim && 'claim', factLit(t.fvarId) && 'lit']}>
					{@render text({ text: t.text })}
				</span>
			{/each}
			{#if m.tags.length > 2}<span class="tag" data-box="tag">
					{WORDS.moreArgs(m.tags.length - 2)}
				</span>{/if}
		</span>
	{/each}

	{#each axis.signs.filter((s) => s.rail === 0 || row.has(s.rail)) as s (`${s.from}\u0001${s.to}`)}
		{@render sign(s, (xOf(s.from) + xOf(s.to)) / 2, railY(s.rail) + 8)}
	{/each}
	<!-- a bar's end signs: between the bound's column and the bar's nearest mark, on the bar's row -->
	{#each bars as b (b.rail)}
		{#if b.lo?.sign}
			{@render sign(b.lo.sign, (xOf(b.lo.mark) + xOf(b.marks[0])) / 2, railY(b.rail) + 8, false)}
		{/if}
		{#if b.hi?.sign}
			{@render sign(
				b.hi.sign,
				(xOf(b.marks[b.marks.length - 1]) + xOf(b.hi.mark)) / 2,
				railY(b.rail) + 8,
				false
			)}
		{/if}
	{/each}
</div>
{#if hiddenCount}
	<button class="more" aria-expanded={more} onclick={() => (more = !more)}>
		{more ? WORDS.fewerNumbers : WORDS.moreNumbers(hiddenCount)}
	</button>
{/if}

<style>
	.line {
		position: relative;
		width: 100%;
		font-family: var(--math);
		color: var(--ink);
	}
	.strokes {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
		color: var(--ink);
	}
	.axis {
		stroke: var(--ink);
		stroke-width: 1.2;
	}
	.bar {
		position: absolute;
		height: 3px;
		margin-top: -1.5px;
		border-radius: 2px;
		background: var(--ink-2);
		transition:
			left 200ms ease,
			width 200ms ease,
			top 200ms ease;
	}
	.bar.fade-lo {
		background: linear-gradient(to right, transparent, var(--ink-2) 45%);
	}
	.bar.fade-hi {
		background: linear-gradient(to right, var(--ink-2) 55%, transparent);
	}
	.bar.fade-lo.fade-hi {
		background: linear-gradient(
			to right,
			transparent,
			var(--ink-2) 30%,
			var(--ink-2) 70%,
			transparent
		);
	}
	.free-note {
		position: absolute;
		left: 0;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-style: italic;
		color: var(--ink-3);
		white-space: nowrap;
	}
	.drop.lit {
		stroke: var(--gold-ink);
		stroke-width: 1.6;
	}
	.pale {
		opacity: 0.45;
	}
	.mark.pale:hover,
	.mark.pale:focus-visible {
		opacity: 1;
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
	.span {
		stroke: var(--ink);
		stroke-width: 1.2;
	}
	.drop {
		stroke: var(--ink-3);
		stroke-width: 1.2;
		stroke-dasharray: 1.5 3;
	}
	.end {
		fill: var(--ink);
		stroke: var(--ink);
		stroke-width: 1.2;
	}
	.end.open {
		fill: var(--surface);
	}
	.type {
		position: absolute;
		right: 0;
		font-size: 1rem;
		color: var(--ink-2);
	}
	.band {
		position: absolute;
		left: 0;
		right: 0;
		background: color-mix(in srgb, var(--ink) 4.5%, transparent);
		border-radius: 4px;
	}
	.band-label {
		position: absolute;
		left: 0.4rem;
		top: 50%;
		transform: translateY(-50%);
		font-size: 0.82rem;
		color: var(--ink-2);
		white-space: nowrap;
	}
	.dot {
		position: absolute;
		top: 50%;
		display: flex;
		align-items: center;
		gap: 0.25rem;
		transform: translate(-5px, -50%);
		cursor: pointer;
		transition: left 200ms ease;
	}
	.dot.left {
		flex-direction: row-reverse;
		transform: translate(calc(-100% + 5px), -50%);
	}
	.dot .who {
		white-space: nowrap;
		font-size: 0.72rem;
		font-style: italic;
		color: var(--ink-2);
	}
	.dot.claim .who {
		color: var(--gold-ink);
	}
	.dot.lit :global(.disc) {
		box-shadow: 0 0 0 3px var(--gold-bg);
	}
	.dot.added :global(.disc) {
		outline: 1.5px solid var(--gold-line);
		outline-offset: 1.5px;
	}
	.tick {
		position: absolute;
		width: 1.4px;
		height: 11px;
		background: var(--ink);
		transform: translate(-50%, -50%);
		transition:
			left 200ms ease,
			top 200ms ease;
	}
	.tick.witness {
		width: 10px;
		height: 10px;
		background: var(--surface);
		border: 1.6px dashed var(--gold-line);
		border-radius: 50%;
	}
	.tick.lit {
		background: var(--gold-ink);
	}
	.mark {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		transform: translateX(-50%);
		max-width: 12em;
		white-space: nowrap;
		cursor: pointer;
		transition:
			left 200ms ease,
			top 200ms ease;
		animation: appear 200ms ease both;
	}
	.labels {
		display: inline-flex;
		white-space: nowrap;
		align-items: baseline;
		gap: 0.25rem;
		font-size: 1.1rem;
		/* whole pixels, the one where the capitals centre (the box audit) */
		line-height: 23px;
		background: var(--surface);
		border: var(--line) solid transparent;
	}
	/* a strut: the label's line is 23 px and its baseline the text's, whatever a
	   typeset formula in it measures (the gap after it taken back) */
	.labels::before {
		content: '\200b';
		margin-right: -0.25rem;
	}
	.labels:has(:global(math)) {
		--sink: var(--sink-math);
	}
	.mark.added .labels {
		border-color: var(--gold-line);
	}
	.mark.lit .labels {
		background: var(--gold-bg);
	}
	.mark.witness .labels {
		color: var(--gold-ink);
		border: var(--line) dashed var(--gold-line);
	}
	.eq {
		color: var(--ink-2);
	}
	.mark :global(.formula) {
		white-space: nowrap;
	}
	.tag {
		color: var(--ink-2);
		background: var(--surface);
	}
	.tag.claim {
		color: var(--gold-ink);
	}
	.tag.lit {
		background: var(--gold-bg);
		color: var(--ink);
	}
	.cut + .whole {
		display: none;
	}
	/* a long name is never cut inside: it fades out at the edge, whole on pointing */
	.cut {
		position: relative;
		display: inline-block;
		max-width: 9.5em;
		overflow: hidden;
		vertical-align: bottom;
		mask-image: linear-gradient(to right, #000 calc(100% - 2em), transparent);
	}
	.equal .short {
		display: none;
	}
	/* on a phone the count alone: the names must not push into the neighbours */
	@media (max-width: 600px) {
		.equal .long {
			display: none;
		}
		.equal .short {
			display: inline;
		}
	}
	.equal {
		border: 0;
		background: none;
		padding: 0 0.1rem;
		font-family: var(--serif);
		font-style: italic;
		font-size: 0.8rem;
		color: var(--ink-2);
		white-space: nowrap;
		cursor: pointer;
		text-decoration: underline dotted;
		text-underline-offset: 3px;
	}
	.mark:hover .whole,
	.mark:focus-visible .whole,
	.tag:hover .whole {
		display: block;
		position: absolute;
		z-index: 30;
		left: 50%;
		top: calc(100% + 4px);
		transform: translateX(-50%);
		padding: 0.25rem 0.5rem;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		border-radius: 6px;
		box-shadow: 0 6px 18px color-mix(in srgb, var(--shadow) 12%, transparent);
		white-space: nowrap;
		color: var(--ink);
	}
	.sign {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		transform: translateX(-50%);
		cursor: pointer;
		border: var(--line) solid transparent;
		transition: left 200ms ease;
		animation: appear 200ms ease both;
	}
	.op {
		font-size: 1.1rem;
		line-height: 23px;
	}
	.sign .who {
		font-size: 0.78rem;
		line-height: 0.9rem;
		font-style: italic;
		color: var(--ink-2);
	}
	.sign.value .op {
		color: var(--ink-2);
	}
	.sign.claim {
		color: var(--gold-ink);
		border: var(--line) dashed var(--gold-line);
	}
	.sign.lit {
		background: var(--gold-bg);
	}
	.sign.added {
		border-color: var(--gold-line);
	}
	.span-tag {
		position: absolute;
		display: inline-flex;
		align-items: baseline;
		gap: 0.3rem;
		color: var(--ink-2);
		cursor: pointer;
	}
	.span-tag .who {
		font-style: italic;
	}
	.span-tag.lit {
		background: var(--gold-bg);
		color: var(--ink);
	}
	.span-tag.added {
		border-color: var(--gold-line);
	}
	[role='button']:focus-visible {
		outline: 2px solid var(--teal);
		outline-offset: 1px;
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.mark,
		.sign,
		.tick,
		.dot {
			transition: none;
			animation: none;
		}
	}
</style>
