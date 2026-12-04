<!--
	The file's strip: the file's page in miniature, one screen tall. One block
	per declaration, as tall as its lines of Lean (with a floor so a one-liner
	stays visible); results in the page's paper, the cast tinted; the results'
	threads in a column of their own, at 2 px a lane; a window for what is on
	screen.
-->
<script lang="ts">
	import type { StrandBase } from '#lib/derive/index.js';

	interface Block {
		name: string;
		label: string;
		lines: number;
		/** result: a theorem; cast: a definition, structure, instance; other: an example. */
		role: 'result' | 'cast' | 'other';
	}

	interface Props {
		blocks: Block[];
		strands: StrandBase[];
		lanes: number;
		lit: ReadonlySet<string>;
		/** Declarations a cast member's mentions light. */
		glow?: ReadonlySet<number>;
		window: [number, number] | null;
		onJump: (i: number) => void;
		onFact: (id: string | null, hover: boolean) => void;
	}

	let { blocks, strands, lanes, lit, glow, window: onScreen, onJump, onFact }: Props = $props();

	const LANE = 2;
	const cols = $derived(lanes ? lanes * LANE + 4 : 0);

	let height = $state(0);
	let width = $state(0);
	let hover = $state<{ y: number; label: string } | null>(null);
	let focusAt = $state(0);

	/** Tops and heights: proportional to lines, with a floor of 2 px (or less, if the file is long). */
	const geo = $derived.by(() => {
		const n = blocks.length;
		if (!n || !height) return { y: [] as number[], h: [] as number[] };
		const floor = Math.min(2, height / n / 2);
		const lines = blocks.reduce((a, b) => a + b.lines, 0) || 1;
		const k = Math.max(0, height - n * floor - (n - 1) * 0.5) / lines;
		const y: number[] = [];
		const h: number[] = [];
		let cur = 0;
		for (const b of blocks) {
			y.push(cur);
			const hh = floor + b.lines * k;
			h.push(hh);
			cur += hh + 0.5;
		}
		return { y, h };
	});
	const mid = (i: number) => (geo.y[i] ?? 0) + (geo.h[i] ?? 0) / 2;
	const tx = (lane: number) => cols - 3 - lane * LANE;

	/** By kind, with the list's own tints: results in the threads' teal, the cast's grey-green, the rest paper. */
	const FILL = { result: 'var(--teal-bg)', cast: 'var(--cast-bg)', other: 'var(--paper-2)' };

	function indexAt(y: number): number {
		for (let i = 0; i < blocks.length; i++) if (y < geo.y[i] + geo.h[i] + 0.5) return i;
		return blocks.length - 1;
	}

	function strandAt(x: number, y: number): StrandBase | null {
		if (x > cols) return null;
		let best: StrandBase | null = null;
		let d = Infinity;
		for (const s of strands) {
			if (y < mid(s.from) - 3 || y > mid(s.to) + 3) continue;
			const dx = Math.abs(tx(s.lane) - x);
			if (dx < d) {
				d = dx;
				best = s;
			}
		}
		return d <= 3 ? best : null;
	}

	const frame = $derived.by(() => {
		if (!onScreen) return null;
		const [a, b] = onScreen;
		if (geo.y[a] === undefined || geo.y[b] === undefined) return null;
		return { y: geo.y[a], h: geo.y[b] + geo.h[b] - geo.y[a] };
	});

	const short = (name: string) => name.split('.').pop() ?? name;
</script>

<div class="strip" bind:clientHeight={height} bind:clientWidth={width}>
	{#if blocks.length && height}
		<svg
			{width}
			{height}
			role="slider"
			tabindex="0"
			aria-label="The whole file, from far away"
			aria-orientation="vertical"
			aria-valuemin={1}
			aria-valuemax={blocks.length}
			aria-valuenow={focusAt + 1}
			aria-valuetext={blocks[focusAt]?.label ?? ''}
			onkeydown={(e) => {
				const to =
					e.key === 'ArrowDown'
						? focusAt + 1
						: e.key === 'ArrowUp'
							? focusAt - 1
							: e.key === 'Home'
								? 0
								: e.key === 'End'
									? blocks.length - 1
									: null;
				if (to === null) return;
				e.preventDefault();
				focusAt = Math.max(0, Math.min(blocks.length - 1, to));
				onJump(focusAt);
			}}
			onpointermove={(e) => {
				const box = e.currentTarget.getBoundingClientRect();
				const x = e.clientX - box.left;
				const y = e.clientY - box.top;
				const s = strandAt(x, y);
				if (s) {
					hover = { y, label: short(s.thread.id) };
					onFact(s.thread.id, true);
					return;
				}
				onFact(null, true);
				const i = indexAt(y);
				hover = blocks[i] ? { y, label: blocks[i].label } : null;
			}}
			onpointerleave={() => {
				hover = null;
				onFact(null, true);
			}}
			onclick={(e) => {
				const box = e.currentTarget.getBoundingClientRect();
				const x = e.clientX - box.left;
				const y = e.clientY - box.top;
				const s = strandAt(x, y);
				if (s) {
					onFact(s.thread.id, false);
					return;
				}
				focusAt = indexAt(y);
				onJump(focusAt);
			}}
		>
			{#each strands as s (s.thread.id)}
				{@const x = tx(s.lane)}
				{@const on = lit.has(s.thread.id)}
				<line
					x1={x}
					y1={mid(s.from)}
					x2={x}
					y2={mid(s.to)}
					stroke={on ? 'var(--gold-line)' : 'var(--thread-rest)'}
					stroke-width={on ? 1.6 : 0.8}
					opacity={on ? 1 : lit.size ? 0.3 : 0.7}
				/>
				<circle
					cx={x}
					cy={mid(s.from)}
					r="1.2"
					fill={on ? 'var(--gold-line)' : 'var(--thread-rest)'}
				/>
			{/each}
			{#each blocks as b, i (b.name)}
				<rect
					x={cols}
					y={geo.y[i]}
					width={Math.max(width - cols, 2)}
					height={Math.max(geo.h[i], 0.6)}
					fill={glow?.has(i) ? 'var(--gold-bg)' : FILL[b.role]}
					stroke={b.role === 'result' ? 'var(--result-edge)' : 'none'}
					stroke-width="0.6"
					rx={geo.h[i] >= 4 ? 1 : 0}
				/>
			{/each}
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
		font-family: var(--serif);
		font-size: 0.85rem;
		line-height: 1.3;
		pointer-events: none;
		z-index: 5;
	}
	@media (prefers-reduced-motion: reduce) {
		.frame {
			transition: none;
		}
	}
</style>
