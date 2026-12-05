<!--
	The lines of the picture beside the Lean (the view "Lean and picture", a trial), over
	the whole sheet: from a fact to each step that uses it, across the rows between; a
	thread of what is left to prove, down the right lane; a fact rewritten in place,
	down the left of the known lane; a waiting part's rail, down the right edge of the
	right lane to where it takes its place. Measured from the rows' boxes (PicRow.svelte)
	whenever the sheet changes size.
-->
<script lang="ts">
	import { watch } from '#lib/ui/settle.js';
	import type { Column } from './column';
	import type { Moves } from './moves';

	let {
		sheet,
		pictures
	}: {
		sheet: HTMLElement;
		pictures: { decl: string; moves: Moves; column: Column }[];
	} = $props();

	type Line = { d: string; kind: 'join' | 'use' | 'rail' };
	let lines: Line[] = $state([]);
	let size = $state({ w: 0, h: 0 });

	/** Use lines' tracks, between the known lane and the step: this far apart. */
	const TRACK = 5;
	/** The corner of a line that turns. */
	const R = 5;

	function measure() {
		const g = sheet.getBoundingClientRect();
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to one measuring
		const boxes = new Map<string, DOMRect>();
		for (const el of sheet.querySelectorAll<HTMLElement>(
			'[data-pid], [data-pstep], [data-pwait]'
		)) {
			const r = el.getBoundingClientRect();
			if (!r.width && !r.height) continue;
			const key = el.dataset.pid ?? el.dataset.pstep ?? `wait:${el.dataset.pwait}`;
			boxes.set(key, new DOMRect(r.left - g.left, r.top - g.top, r.width, r.height));
		}
		const out: Line[] = [];
		const turn = (x1: number, y1: number, x: number, y2: number, x2: number) => {
			const r = Math.min(R, Math.abs(y2 - y1) / 2, Math.abs(x - x1), Math.abs(x2 - x) || R);
			const s1 = Math.sign(x - x1) || 1;
			const s2 = Math.sign(x2 - x) || 1;
			const v = Math.sign(y2 - y1) || 1;
			return (
				`M ${x1} ${y1} H ${x - s1 * r} Q ${x} ${y1} ${x} ${y1 + v * r} ` +
				`V ${y2 - v * r} Q ${x} ${y2} ${x + s2 * r} ${y2} H ${x2}`
			);
		};
		for (const { decl, moves, column } of pictures) {
			const at = (id: string) => boxes.get(`${decl}|${id}`);
			const railed = new Set(column.rails.map((r) => r.to));
			// threads of what is left to prove, and facts rewritten in place
			for (const r of moves.rows) {
				for (const b of r.left) {
					if (!b.from || railed.has(b.id)) continue;
					const a = at(b.from);
					const c = at(b.id);
					if (!a || !c || c.top < a.bottom) continue;
					const x = a.left + 12;
					out.push({ d: `M ${x} ${a.bottom} V ${c.top}`, kind: 'join' });
				}
				for (const k of r.known) {
					if (!k.from) continue;
					const a = at(k.from);
					const c = at(k.id);
					if (!a || !c || c.top < a.bottom) continue;
					const x = Math.min(a.left, c.left) - 8;
					out.push({
						d: turn(a.left, a.top + a.height / 2, x, c.top + c.height / 2, c.left),
						kind: 'join'
					});
				}
			}
			// a waiting part's rail
			// (the rails of one split side by side, the first part's nearest the boxes)
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to one measuring
			const nth = new Map<number, number>();
			for (const rail of column.rails) {
				const k = nth.get(rail.from) ?? 0;
				nth.set(rail.from, k + 1);
				const w = boxes.get(`wait:${decl}|${rail.from}`);
				const c = at(rail.to);
				if (!w || !c) continue;
				const x = w.right - 2 - (column.waiting.get(rail.from)! - 1 - k) * 5;
				out.push({
					d: turn(x, w.bottom + 2, x, c.top + 10, c.right),
					kind: 'rail'
				});
			}
			// uses: from the fact's box to the step's icon, each on a track of its own
			const uses: { a: DOMRect; s: DOMRect }[] = [];
			for (const r of moves.rows) {
				const s = at(String(r.at));
				if (!s) continue;
				for (const u of r.uses) {
					const a = at(u);
					if (a) uses.push({ a, s });
				}
			}
			uses.sort((p, q) => p.a.top - q.a.top);
			const busy: number[] = [];
			for (const { a, s } of uses) {
				const y1 = a.top + a.height / 2;
				const y2 = s.top + s.height / 2;
				let k = 0;
				while (busy[k] !== undefined && busy[k] > Math.min(y1, y2) - 2) k++;
				busy[k] = Math.max(y1, y2);
				const x1 = a.right;
				const x2 = s.left - 3;
				const tx = Math.min(x2 - 4, x1 + 6 + k * TRACK);
				out.push({
					d: Math.abs(y2 - y1) < 1 ? `M ${x1} ${y1} H ${x2}` : turn(x1, y1, tx, y2, x2),
					kind: 'use'
				});
			}
		}
		lines = out;
		size = { w: g.width, h: g.height };
	}

	$effect(() => {
		void pictures;
		const unwatch = watch(sheet, measure);
		const fonts = () => measure();
		document.fonts?.addEventListener('loadingdone', fonts);
		return () => {
			unwatch();
			document.fonts?.removeEventListener('loadingdone', fonts);
		};
	});
</script>

<svg class="pic-lines" width={size.w} height={size.h} aria-hidden="true">
	{#each lines as l, i (i)}
		<path d={l.d} class={l.kind} />
	{/each}
</svg>

<style>
	.pic-lines {
		position: absolute;
		inset: 0;
		pointer-events: none;
		overflow: visible;
	}
	/* a phone: the lanes one under the other, beside nothing; no lines yet (a trial) */
	@media (max-width: 899px) {
		.pic-lines {
			display: none;
		}
	}
	path {
		fill: none;
		stroke-width: 1.25;
		stroke-linecap: round;
	}
	.join {
		stroke: var(--hairline-strong);
	}
	.use {
		stroke: var(--violet);
		opacity: 0.6;
	}
	.rail {
		stroke: var(--ink-3);
		stroke-dasharray: 2 3;
	}
</style>
