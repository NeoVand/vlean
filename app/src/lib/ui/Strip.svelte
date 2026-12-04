<!--
	The strip: the whole proof as the page seen from far away. One thin block
	per row, everything unfolded, indented by nesting and tinted like its row's
	mark; gold diamonds for choices; a window for what is on screen. One screen
	tall whatever the proof's length: rows shrink, then merge.
-->
<script lang="ts">
	import { allRows, ancestors, type ProofModel, type Row, type Strand } from '#lib/derive/index.js';

	interface Props {
		model: ProofModel;
		/** First and last rows on screen. */
		window: [string, string] | null;
		selected: string | null;
		onJump: (id: string) => void;
		/** With the threads lens on: the threads over every row, drawn in a column of their own. */
		weave?: { strands: Strand[]; lanes: number } | null;
		/** Threads lit (hovered, selected, pinned). */
		lit?: ReadonlySet<string>;
		onFact?: (id: string | null, hover: boolean) => void;
		/** Rows lit from a tactic's card ("in this proof"): marked at the strip's left edge. */
		marked?: ReadonlySet<string>;
	}

	let {
		model,
		window: onScreen,
		selected,
		onJump,
		weave = null,
		lit = new Set<string>(),
		onFact,
		marked = new Set<string>()
	}: Props = $props();

	/** Threads at 2 px a lane. */
	const LANE = 2;
	const cols = $derived(weave && weave.lanes ? weave.lanes * LANE + 4 : 0);

	let height = $state(0);
	let width = $state(0);
	let hover = $state<{ y: number; label: string } | null>(null);

	const rows = $derived(allRows(model));
	const index = $derived(new Map(rows.map((r, i) => [r.id, i])));
	const rowH = $derived(rows.length ? Math.min(7, height / rows.length) : 0);
	const STEP = 3;

	const TINT: Record<string, string> = {
		take: 'var(--tint-take)',
		suppose: 'var(--tint-suppose)',
		choose: 'var(--tint-choose)',
		claim: 'var(--tint-claim)',
		known: 'var(--tint-known)',
		define: 'var(--tint-choose)',
		use: 'var(--tint-known)',
		rewrite: 'var(--tint-rewrite)',
		chain: 'var(--tint-rewrite)',
		split: 'var(--tint-split)',
		machine: 'url(#hatch)',
		restate: 'var(--tint-restate)',
		contradiction: 'var(--tint-suppose)',
		sorry: 'var(--tint-sorry)',
		unknown: 'var(--tint-restate)',
		header: 'var(--surface)',
		side: 'url(#hatch)'
	};

	function tint(r: Row): string {
		if (r.role !== 'step') return TINT[r.role];
		return TINT[r.move ?? 'unknown'];
	}

	/** Blocks of the strip: one per row, or merged runs of alike rows when rows are thinner than 2 px. */
	const blocks = $derived.by(() => {
		const out: { y: number; h: number; x: number; fill: string; header: boolean }[] = [];
		const gap = rowH >= 3 ? 1 : 0;
		rows.forEach((r, i) => {
			const x = cols + Math.min(r.depth * STEP, Math.max(0, width - cols - 8));
			const fill = tint(r);
			const y = i * rowH;
			const last = out[out.length - 1];
			if (rowH < 2 && last && last.x === x && last.fill === fill) {
				last.h = y + rowH - last.y;
				return;
			}
			out.push({ y, h: Math.max(rowH - gap, 0.6), x, fill, header: r.role !== 'step' });
		});
		return out;
	});

	const diamonds = $derived(
		rows
			.map((r, i) => ({ r, i }))
			.filter(({ r }) => r.flags.some((f) => f !== 'claim'))
			.map(({ r, i }) => ({
				y: i * rowH + rowH / 2,
				x: cols + Math.min(r.depth * STEP, Math.max(0, width - cols - 8))
			}))
	);

	const frame = $derived.by(() => {
		if (!onScreen) return null;
		const a = index.get(onScreen[0]);
		const b = index.get(onScreen[1]);
		if (a === undefined || b === undefined) return null;
		const last = lastInside(b);
		return { y: a * rowH, h: (last - a + 1) * rowH };
	});

	/** A folded block on screen stands for all the rows inside it. */
	function lastInside(i: number): number {
		const r = rows[i];
		let j = i;
		while (j + 1 < rows.length && rows[j + 1].depth > r.depth) j++;
		return j;
	}

	const sel = $derived(selected !== null ? index.get(selected) : undefined);

	const ty = (i: number) => (i < 0 ? 1 : i * rowH + rowH / 2);
	const tx = (lane: number) => cols - 3 - lane * LANE;

	/** The thread under the pointer, in the threads column. */
	function strandAt(e: PointerEvent): Strand | null {
		if (!weave || !cols) return null;
		const box = (e.currentTarget as SVGElement).getBoundingClientRect();
		const x = e.clientX - box.left;
		const y = e.clientY - box.top;
		if (x > cols) return null;
		let best: Strand | null = null;
		let d = Infinity;
		for (const s of weave.strands) {
			if (y < ty(s.from) - 3 || y > ty(s.to) + 3) continue;
			const dx = Math.abs(tx(s.lane) - x);
			if (dx < d) {
				d = dx;
				best = s;
			}
		}
		return d <= 3 ? best : null;
	}

	function at(e: PointerEvent): Row | null {
		const box = (e.currentTarget as SVGElement).getBoundingClientRect();
		const i = Math.floor((e.clientY - box.top) / rowH);
		return rows[Math.max(0, Math.min(rows.length - 1, i))] ?? null;
	}

	/** The block a row belongs to: itself if it is a block, else the block around it. */
	function blockOf(r: Row): Row {
		if (r.children.length || r.role !== 'step') return r;
		const up = ancestors(model, r);
		return up[up.length - 1] ?? r;
	}

	function nameOf(r: Row): string {
		const b = blockOf(r);
		const label = b.label?.text ?? b.phrase.map((s) => (s.k === 'expr' ? s.f.text : s.s)).join(' ');
		return `${b.caseTag ? b.caseTag + '  ' : ''}${label}`.replace(/\s+/g, ' ');
	}
</script>

<div class="strip" bind:clientHeight={height} bind:clientWidth={width}>
	{#if rows.length && height}
		<svg
			{width}
			height={rows.length * rowH}
			role="slider"
			tabindex="0"
			aria-label="The whole proof, from far away"
			aria-orientation="vertical"
			aria-valuemin={1}
			aria-valuemax={rows.length}
			aria-valuenow={(sel ?? 0) + 1}
			aria-valuetext={rows[sel ?? 0] ? nameOf(rows[sel ?? 0]) : ''}
			onkeydown={(e) => {
				const i = sel ?? -1;
				const to =
					e.key === 'ArrowDown'
						? i + 1
						: e.key === 'ArrowUp'
							? i - 1
							: e.key === 'Home'
								? 0
								: e.key === 'End'
									? rows.length - 1
									: null;
				if (to === null) return;
				e.preventDefault();
				const r = rows[Math.max(0, Math.min(rows.length - 1, to))];
				if (r) onJump(r.id);
			}}
			onpointermove={(e) => {
				const box = (e.currentTarget as SVGElement).getBoundingClientRect();
				const s = strandAt(e);
				if (s) {
					hover = { y: e.clientY - box.top, label: s.thread.vars[0].name };
					onFact?.(s.thread.id, true);
					return;
				}
				onFact?.(null, true);
				const r = at(e);
				hover = r ? { y: e.clientY - box.top, label: nameOf(r) } : null;
			}}
			onpointerleave={() => {
				hover = null;
				onFact?.(null, true);
			}}
			onclick={(e) => {
				const s = strandAt(e as unknown as PointerEvent);
				if (s) {
					onFact?.(s.thread.id, false);
					return;
				}
				const r = at(e as unknown as PointerEvent);
				if (r) onJump(r.id);
			}}
		>
			<defs>
				<pattern
					id="hatch"
					width="4"
					height="4"
					patternUnits="userSpaceOnUse"
					patternTransform="rotate(-45)"
				>
					<rect width="4" height="4" fill="var(--hatch-bg)" />
					<line x1="0" y1="0" x2="0" y2="4" stroke="var(--hatch-line)" stroke-width="1.2" />
				</pattern>
			</defs>
			{#if weave && cols}
				{#each weave.strands as s (s.thread.id)}
					{@const x = tx(s.lane)}
					{@const on = lit.has(s.thread.id)}
					{#if s.unused}
						<circle
							cx={x}
							cy={ty(s.from)}
							r="1.1"
							fill="none"
							stroke="var(--ink-2)"
							stroke-width="0.7"
						/>
					{:else}
						<line
							x1={x}
							y1={ty(s.from)}
							x2={x}
							y2={ty(s.to)}
							stroke={on ? 'var(--gold-line)' : 'var(--thread-rest)'}
							stroke-width={on ? 1.6 : 0.8}
							opacity={on ? 1 : lit.size ? 0.3 : 0.6}
						/>
					{/if}
				{/each}
			{/if}
			{#each blocks as b, i (i)}
				<rect
					x={b.x}
					y={b.y}
					width={Math.max(width - b.x, 2)}
					height={b.h}
					fill={b.fill}
					stroke={b.header ? 'var(--hairline-strong)' : 'none'}
					stroke-width="0.75"
					rx={rowH >= 4 ? 1 : 0}
				/>
			{/each}
			{#each diamonds as d, i (i)}
				<rect
					x={d.x + 1}
					y={d.y - 2.5}
					width="5"
					height="5"
					fill="var(--gold)"
					stroke="var(--gold-ink)"
					stroke-width="0.8"
					transform={`rotate(45 ${d.x + 3.5} ${d.y})`}
				/>
			{/each}
			{#each rows as r, i (r.id)}
				{#if marked.has(r.id)}
					<rect
						class="marked"
						x={cols}
						y={i * rowH}
						width={Math.max(width - cols, 2)}
						height={Math.max(rowH, 2)}
					/>
				{/if}
			{/each}
			{#if sel !== undefined}
				<rect x={cols} y={sel * rowH} width="2" height={Math.max(rowH, 2)} fill="var(--ink)" />
			{/if}
			{#if frame}
				<rect
					class="frame"
					x={cols + 0.5}
					y={frame.y + 0.5}
					width={Math.max(width - cols - 1, 0)}
					height={Math.max(frame.h - 1, 2)}
					rx="2"
				/>
			{/if}
		</svg>
	{/if}
	{#if hover}
		<div class="tip" style:top={`${hover.y}px`}>{hover.label}</div>
	{/if}
</div>

<style>
	.strip {
		position: relative;
		height: 100%;
		width: 100%;
	}
	svg {
		display: block;
		cursor: pointer;
	}
	.frame {
		fill: color-mix(in srgb, var(--ink) 5%, transparent);
		stroke: var(--ink-2);
		stroke-width: 1;
		transition:
			y 200ms ease,
			height 200ms ease;
	}
	.marked {
		fill: none;
		stroke: var(--violet);
		stroke-width: 1.4;
	}
	.tip {
		position: absolute;
		right: calc(100% + 0.5rem);
		transform: translateY(-50%);
		max-width: 22rem;
		width: max-content;
		padding: 0.25rem 0.55rem;
		background: var(--ink);
		color: var(--surface);
		border-radius: 4px;
		font-family: var(--math);
		font-size: 0.85rem;
		line-height: 1.3;
		pointer-events: none;
		white-space: normal;
		z-index: 5;
	}
</style>
