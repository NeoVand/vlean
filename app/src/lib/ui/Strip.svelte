<!--
	The strip: the whole proof as the page seen from far away. One thin block
	per row, everything unfolded, indented by nesting and tinted like its row's
	mark; gold diamonds for choices; a window for what is on screen. One screen
	tall whatever the proof's length: rows shrink, then merge.
-->
<script lang="ts">
	import { allRows, ancestors, type ProofModel, type Row } from '#lib/derive/index.js';

	interface Props {
		model: ProofModel;
		/** First and last rows on screen. */
		window: [string, string] | null;
		selected: string | null;
		onJump: (id: string) => void;
	}

	let { model, window: onScreen, selected, onJump }: Props = $props();

	let height = $state(0);
	let width = $state(0);
	let hover = $state<{ y: number; row: Row } | null>(null);

	const rows = $derived(allRows(model));
	const index = $derived(new Map(rows.map((r, i) => [r.id, i])));
	const rowH = $derived(rows.length ? Math.min(7, height / rows.length) : 0);
	const STEP = 3;

	const TINT: Record<string, string> = {
		take: '#c9d3d1',
		suppose: '#f2c5b9',
		choose: '#f1d38c',
		claim: '#d5dcda',
		known: '#c4e0db',
		define: '#f1d38c',
		use: '#c4e0db',
		rewrite: '#d7d0f3',
		split: '#f1cfa8',
		machine: 'url(#hatch)',
		restate: '#e6dfd0',
		contradiction: '#f2c5b9',
		unknown: '#e6dfd0',
		header: '#fffdf8',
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
			const x = Math.min(r.depth * STEP, Math.max(0, width - 8));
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
			.map(({ r, i }) => ({ y: i * rowH + rowH / 2, x: Math.min(r.depth * STEP, width - 8) }))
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
				const r = at(e);
				const box = (e.currentTarget as SVGElement).getBoundingClientRect();
				hover = r ? { y: e.clientY - box.top, row: r } : null;
			}}
			onpointerleave={() => (hover = null)}
			onclick={(e) => {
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
					<rect width="4" height="4" fill="#f1efe9" />
					<line x1="0" y1="0" x2="0" y2="4" stroke="#b9bdba" stroke-width="1.2" />
				</pattern>
			</defs>
			{#each blocks as b, i (i)}
				<rect
					x={b.x}
					y={b.y}
					width={Math.max(width - b.x, 2)}
					height={b.h}
					fill={b.fill}
					stroke={b.header ? '#d8cfbc' : 'none'}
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
					transform={`rotate(45 ${d.x + 3.5} ${d.y})`}
				/>
			{/each}
			{#if sel !== undefined}
				<rect x="0" y={sel * rowH} width="2" height={Math.max(rowH, 2)} fill="var(--ink)" />
			{/if}
			{#if frame}
				<rect
					class="frame"
					x="0.5"
					y={frame.y + 0.5}
					width={width - 1}
					height={Math.max(frame.h - 1, 2)}
					rx="2"
				/>
			{/if}
		</svg>
	{/if}
	{#if hover}
		<div class="tip" style:top={`${hover.y}px`}>{nameOf(hover.row)}</div>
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
		fill: rgb(20 49 47 / 0.05);
		stroke: var(--ink-2);
		stroke-width: 1;
		transition:
			y 200ms ease,
			height 200ms ease;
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
