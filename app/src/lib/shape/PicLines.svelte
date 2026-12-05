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

	type Line = { d: string; kind: 'join' | 'use' | 'rail' | 'cross' };
	/** Where a fact's track turns off to a step before its last: a dot; and, far below the fact, its name. */
	type Dot = { x: number; y: number; name: string };
	let lines: Line[] = $state([]);
	let dots: Dot[] = $state([]);
	let size = $state({ w: 0, h: 0 });

	/** Use lines' tracks, between the known lane and the step: this far apart. */
	const TRACK = 7;
	/** The corner of a line that turns. */
	const R = 5;

	function measure() {
		const g = sheet.getBoundingClientRect();
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to one measuring
		const boxes = new Map<string, DOMRect>();
		for (const el of sheet.querySelectorAll<HTMLElement>(
			'[data-pid], [data-pstep], [data-pwait], [data-pwords]'
		)) {
			const r = el.getBoundingClientRect();
			if (!r.width && !r.height) continue;
			const key =
				el.dataset.pid ??
				el.dataset.pstep ??
				(el.dataset.pwords ? `words:${el.dataset.pwords}` : `wait:${el.dataset.pwait}`);
			boxes.set(key, new DOMRect(r.left - g.left, r.top - g.top, r.width, r.height));
		}
		const out: Line[] = [];
		const dotsOut: Dot[] = [];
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
			// a claim proved inside crosses: from its "Nothing left" to the fact it became, level,
			// broken where the step's words stand
			for (const r of moves.rows)
				for (const k of r.known) {
					if (!k.proved) continue;
					const d = at(k.proved);
					const c = at(k.id);
					if (!d || !c) continue;
					const y = Math.max(d.top + 6, Math.min(d.bottom - 6, c.top + c.height / 2));
					const w = boxes.get(`words:${decl}|${r.at}`);
					const icon = at(String(r.at));
					const from = icon ? Math.min(icon.left, w?.left ?? icon.left) - 4 : null;
					const to = w ? w.right + 4 : null;
					const broken = from !== null && to !== null && w && y > w.top - 2 && y < w.bottom + 2;
					out.push({
						d: broken
							? `M ${c.right} ${y} H ${from} M ${to} ${y} H ${d.left}`
							: `M ${c.right} ${y} H ${d.left}`,
						kind: 'cross'
					});
				}
			// uses: one track for each fact, from its box down to its last use, a stub to each step
			// that uses it, with a dot where the stub leaves the track. The tracks stand between the
			// known lane and the steps: a newer fact nearer the steps, a track taken again once its
			// fact's last use is past
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to one measuring
			const usesOf = new Map<string, DOMRect[]>();
			for (const r of moves.rows) {
				const st = at(String(r.at));
				if (!st) continue;
				for (const u of r.uses) usesOf.set(u, [...(usesOf.get(u) ?? []), st]);
			}
			const nameOf = new Map(
				moves.rows.flatMap((r) => r.known.map((k) => [k.id, k.name] as const))
			);
			const facts = [...usesOf]
				.flatMap(([id, steps]) => {
					const a = at(id);
					return a ? [{ id, a, steps: steps.sort((p, q) => p.top - q.top) }] : [];
				})
				.sort((p, q) => p.a.top - q.a.top);
			if (!facts.length) continue;
			const lane = Math.max(...facts.map((f) => f.a.right));
			const steps = Math.min(...facts.flatMap((f) => f.steps.map((x) => x.left)));
			const busy: number[] = [];
			const placed = facts.map((f) => {
				const y1 = f.a.top + f.a.height / 2;
				const last = f.steps[f.steps.length - 1];
				const y2 = Math.max(y1, last.top + last.height / 2);
				let k = 0;
				while (busy[k] !== undefined && busy[k] > y1 - 3) k++;
				busy[k] = y2;
				return { ...f, y1, y2, k };
			});
			const room = Math.max(4, steps - 3 - lane - 8);
			const track = Math.min(TRACK, room / Math.max(1, busy.length));
			for (const f of placed) {
				const x = lane + 6 + f.k * track;
				const ends = f.steps.map((st) => ({ y: st.top + st.height / 2, x2: st.left - 3 }));
				const last = ends[ends.length - 1];
				out.push({
					d:
						Math.abs(last.y - f.y1) < 1
							? `M ${f.a.right} ${f.y1} H ${last.x2}`
							: turn(f.a.right, f.y1, x, last.y, last.x2),
					kind: 'use'
				});
				for (const e of ends.slice(0, -1)) {
					if (Math.abs(e.y - f.y1) < 1) continue;
					out.push({ d: `M ${x} ${e.y} H ${e.x2}`, kind: 'use' });
				}
				// a dot where a stub leaves the track; the fact's name too when the fact is far above
				for (const e of ends) {
					if (Math.abs(e.y - f.y1) < 1) continue;
					const far = e.y - f.y1 > innerHeight * 0.8;
					if (e !== last || far)
						dotsOut.push({ x, y: e.y, name: far ? (nameOf.get(f.id) ?? '') : '' });
				}
			}
		}
		lines = out;
		dots = dotsOut;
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
		{#if l.kind === 'cross'}<path d={l.d} class="halo" />{/if}
		<path d={l.d} class={l.kind} />
	{/each}
	{#each dots as t, i (i)}
		<circle cx={t.x} cy={t.y} r="2.5" class="dot" />
		{#if t.name}<text x={t.x + 5} y={t.y - 4} class="chip">{t.name}</text>{/if}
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
	.cross {
		stroke: var(--gold-line);
	}
	.halo {
		stroke: var(--paper);
		stroke-width: 6;
		stroke-linecap: butt;
	}
	.dot {
		fill: var(--violet);
	}
	.chip {
		font-family: var(--mono);
		font-size: 10px;
		fill: var(--violet);
		paint-order: stroke;
		stroke: var(--paper);
		stroke-width: 3px;
	}
	.rail {
		stroke: var(--ink-3);
		stroke-dasharray: 2 3;
	}
</style>
