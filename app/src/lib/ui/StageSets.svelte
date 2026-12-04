<!--
	Part 3 of the stage: sets and maps. Each type is a rounded rectangle of one
	fixed size, side by side in order of first appearance; a set and its
	complement cut the shape in two with a plain line (one set alone: the cut,
	its side labelled); a second set sits inside a part, apart, or overlaps
	dashed with its relation not known; later sets are chips under the shape.
	Elements are dots in the part a membership puts them in; when none does,
	hollow and still inside the shape: where nothing divides it, or on the cut
	(which part is not known). A function is an arrow between its shapes (between
	regions when an image is drawn), above the row left to right and below it
	right to left; its ends say injective (a hook at the tail) and surjective
	(a double head), each a handle on its fact. The claim is dashed gold.
	Nothing here suggests a size.
-->
<script lang="ts">
	import type { SetsPicture, SetArrow, SetRegion, Source } from '#lib/derive/stage/index.js';
	import { WORDS, shorten, type Formula as FormulaT } from '#lib/derive/index.js';
	import { FOOT, setsGeometry } from '#lib/derive/stage/setsGeometry.js';
	import { tick } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import Formula from './Formula.svelte';
	import { emWidth } from './hang.svelte';
	import { getReader } from './context';
	import { lens } from './lens.svelte.js';

	interface Props {
		sets: SetsPicture;
		glow: ReadonlySet<string> | null;
		onglow: (ids: string[] | null) => void;
		/** Under a line: lower shapes, so that both fit the band. */
		compact?: boolean;
	}

	let { sets, glow, onglow, compact = false }: Props = $props();

	const box = getReader();
	const reader = $derived(box.current);
	const uid = $props.id();

	/** The widest a shape gets, and the gap the arrows run through. */
	const W_MAX = 250;
	const W_MIN = 112;
	/** A shape's height: its own, or more when its tallest region's labels need it. */
	let tallest = $state(0);
	const H = $derived(Math.max(compact ? 64 : 112, tallest));
	/** The caption under a shape: one line, or more when its words need them. */
	let footH = $state(FOOT);
	const LANE = 22;
	const LONG = 18;

	let room = $state(720);
	const n = $derived(sets.shapes.length);
	/** The gap the arrows run through: narrower on a phone. */
	const GAP = $derived(Math.max(48, Math.min(96, room * 0.14)));
	// two pixels short of the room: the strokes and rounding do not tip it into a scroll
	const roomW = $derived((room - 2 - (n - 1) * GAP) / n);
	/**
	 * The width a shape needs for its regions' labels on one line each (measured
	 * once drawn): a region is as wide as its label needs, up to the stage's
	 * width; only then is the label shortened or broken (defect 49).
	 */
	let need = $state(0);
	const W = $derived(Math.max(W_MIN, Math.min(roomW, Math.max(Math.min(W_MAX, roomW), need))));
	const aboveArrows = $derived(sets.arrows.filter((a) => a.above));
	const belowArrows = $derived(sets.arrows.filter((a) => !a.above));
	const top = $derived(aboveArrows.length * LANE + (aboveArrows.length ? 10 : 4));
	const geo = $derived(setsGeometry(sets, { W, H, top, gap: GAP, foot: footH }));
	const footY = $derived(geo.footY);
	const belowTop = $derived(geo.belowTop);
	const height = $derived(belowTop + belowArrows.length * LANE + (belowArrows.length ? 8 : 0));
	const width = $derived(n * W + (n - 1) * GAP);
	const x0 = (shape: string) => geo.x0(shape);
	/** A region's box inside its shape (px, relative to the picture). */
	const regionBox = (shape: string, region: string | undefined) => geo.regionBox(shape, region);
	const secondBox = (shape: string) => geo.secondBox(shape);

	const cps = (s: string) => Array.from(s);
	/**
	 * The shortening rule: at most the first and last `keep` characters around an
	 * ellipsis, cut only where a piece of the formula starts or ends (Lean's
	 * tagged pieces) or at a space, never inside a symbol (`''`, `⁻¹`).
	 */
	const cut = (f: FormulaT, keep = 8) => shorten(f, keep);
	/**
	 * Labels measured too wide for their region, as drawn (the typeset face is
	 * wider than the plain): shortened by the rule, keeping fewer characters
	 * each time, the full text on pointing.
	 */
	const keepOf = new SvelteMap<string, number>();
	/** Measured for this width and this face: another starts from the full labels. */
	const fitAt = $derived(`${Math.round(W)}|${lens.typeset ? 't' : 'p'}`);
	/** Shortened no further than this; past it the label is set whole, broken over lines (0). */
	const MIN_KEEP = 4;

	/**
	 * Measures what is drawn: a label that runs past its region is shortened;
	 * a shape grows to its tallest region's labels. Again when the picture,
	 * its width or the face changes, and once the fonts are in.
	 */
	function fit(node: HTMLElement) {
		void sets;
		void W;
		void lens.typeset;
		let live = true;
		const run = () => {
			if (!live) return;
			let tall = 0;
			let changed = false;
			let wants = 0;
			for (const reg of node.querySelectorAll<HTMLElement>('.region')) {
				const box = reg.getBoundingClientRect();
				const cs = getComputedStyle(reg);
				const right = box.right - parseFloat(cs.paddingRight);
				for (const nm of reg.querySelectorAll<HTMLElement>('[data-fit]')) {
					if (nm.getBoundingClientRect().right <= right + 0.5) continue;
					const k = nm.dataset.fit!;
					const text = nm.dataset.text ?? '';
					const now = keepOf.get(k) ?? Math.ceil(cps(text).length / 2);
					const next = Math.min(now - 1, Math.floor((cps(text).length - 3) / 2));
					if (now === 0) continue;
					keepOf.set(k, next >= MIN_KEEP ? next : 0);
					changed = true;
				}
				if (reg.classList.contains('half') || reg.classList.contains('whole')) {
					const names = reg.querySelector<HTMLElement>('.names');
					if (names) {
						// each label on its own line, whole: its text, the label's box, the region's inset
						const ns = getComputedStyle(names);
						const size = parseFloat(ns.fontSize);
						const box =
							parseFloat(ns.paddingLeft) +
							parseFloat(ns.paddingRight) +
							parseFloat(ns.borderLeftWidth) +
							parseFloat(ns.borderRightWidth);
						let text = 0;
						for (const nm of names.querySelectorAll<HTMLElement>('[data-fit]'))
							text = Math.max(text, emWidth((nm.dataset.text ?? '') + ' = ') * size);
						const one = text + box + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2;
						wants = Math.max(wants, reg.classList.contains('half') ? 2 * one : one);
					}
					// the labels, the region's inset above and below, and a row for the dots under them
					if (names) tall = Math.max(tall, names.offsetHeight + 16 + 30);
				}
			}
			if (tall !== tallest) tallest = tall;
			if (Math.ceil(wants) !== need) need = Math.ceil(wants);
			let foot = FOOT;
			for (const f of node.querySelectorAll<HTMLElement>('.foot'))
				foot = Math.max(foot, f.offsetHeight + 2);
			if (foot !== footH) footH = foot;
			// shortened: measured again once drawn (each label only shortens, so this ends)
			if (changed) void tick().then(run);
		};
		void tick().then(run);
		void document.fonts?.ready.then(() => tick()).then(run);
		return () => {
			live = false;
		};
	}

	function factLit(id: string | null): boolean {
		if (!id) return false;
		if (glow?.has(id) || reader.pointed?.ref === id) return true;
		const t = reader.threads.byFVar.get(id);
		return !!t && reader.lit.has(t.id);
	}
	const lit = (ss: Source[], fvar?: string) =>
		(!!fvar && (reader.pointed?.ref === fvar || !!glow?.has(fvar))) ||
		ss.some((s) => factLit(s.fvarId));
	const ids = (ss: Source[]) => ss.flatMap((s) => (s.fvarId ? [s.fvarId] : []));
	const said = (s: Source) => (s.claim ? `${WORDS.toShow}: ${s.text}` : `${s.name} : ${s.text}`);

	function enter(ss: Source[], fvar?: string, name?: string) {
		const own = ss.filter((s) => s.fvarId && !s.claim);
		if (own.length === 1) reader.pointVar({ ref: own[0].fvarId!, name: own[0].name });
		else if (!own.length && fvar) reader.pointVar({ ref: fvar, name: name ?? '' });
		else onglow(ids(ss));
	}
	function leave() {
		reader.pointVar(null);
		onglow(null);
	}
	function choose(ss: Source[], e: Event) {
		if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		const id = ss.find((s) => s.fvarId)?.fvarId;
		const t = id ? reader.threads.byFVar.get(id) : undefined;
		if (t) reader.selectFact(t.id);
	}
	const regionSaid = (r: SetRegion) =>
		[r.labels.map((l) => l.text).join(' = '), ...r.sources.map(said)].join('; ');

	/** Dots of a shape: their place (px). */
	const dotsAt = $derived(geo.dotsAt);

	/**
	 * Arrows on one side of the row: one lane each, the shortest nearest the
	 * shapes; arrows leaving or reaching the same edge are spread apart; each
	 * label sits on its own lane where no outer arrow's leg crosses it.
	 */
	function lay(list: SetArrow[], above: boolean) {
		// a whole shape cut in two: its leg at a quarter of the width, on the side
		// of the other end, so that it does not continue the dividing line (defect 31)
		const centre = (e: SetArrow['from'], other: SetArrow['from']) => {
			const b = regionBox(e.shape, e.region);
			const cut = !e.region && !!sets.shapes.find((s) => s.key === e.shape)?.parts.length;
			if (!cut) return b.x + b.w / 2;
			return b.x + (x0(other.shape) > x0(e.shape) ? (3 * b.w) / 4 : b.w / 4);
		};
		const order = list
			.map((a) => ({ a, span: Math.abs(centre(a.to, a.from) - centre(a.from, a.to)) }))
			.sort((p, q) => p.span - q.span);
		// legs on one edge, spread: key is the region's edge
		const edge = (e: SetArrow['from']) => `${e.shape}\u0000${e.region ?? ''}`;
		// plain maps: built and read inside this call only
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const legs = new Map<string, number>();
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const count = new Map<string, number>();
		for (const { a } of order)
			for (const e of [a.from, a.to]) count.set(edge(e), (count.get(edge(e)) ?? 0) + 1);
		const leg = (e: SetArrow['from'], other: SetArrow['from']) => {
			const k = edge(e);
			const i = legs.get(k) ?? 0;
			legs.set(k, i + 1);
			const n = count.get(k) ?? 1;
			return centre(e, other) + (i - (n - 1) / 2) * 12;
		};
		const out = order.map(({ a }, i) => {
			const from = regionBox(a.from.shape, a.from.region);
			const to = regionBox(a.to.shape, a.to.region);
			const lane = above ? top - 10 - i * LANE : belowTop + 8 + i * LANE;
			const sy = above ? from.y : from.y + from.h;
			const ty = above ? to.y : to.y + to.h;
			const sx = leg(a.from, a.to);
			const tx = leg(a.to, a.from);
			const r = 6;
			const dir = tx > sx ? 1 : -1;
			const up = above ? -1 : 1;
			const d = [
				`M${sx} ${sy}`,
				`V${lane - up * r}`,
				`Q${sx} ${lane} ${sx + dir * r} ${lane}`,
				`H${tx - dir * r}`,
				`Q${tx} ${lane} ${tx} ${lane - up * r}`,
				`V${ty + (above ? -2 : 2)}`
			].join(' ');
			return { a, p: { d, sx, sy, tx, ty, lane, mid: (sx + tx) / 2 } };
		});
		// a label clear of the legs of the arrows on outer lanes
		out.forEach((o, i) => {
			const crossing = out.slice(i + 1).flatMap((q) => [q.p.sx, q.p.tx]);
			const lo = Math.min(o.p.sx, o.p.tx) + 14;
			const hi = Math.max(o.p.sx, o.p.tx) - 14;
			if (hi <= lo) return;
			let best = o.p.mid;
			let room = -1;
			for (let k = 0; k <= 16; k++) {
				const x = lo + ((hi - lo) * k) / 16;
				const clear = Math.min(Infinity, ...crossing.map((c) => Math.abs(c - x)));
				const score = Math.min(clear, 40) - Math.abs(x - o.p.mid) / 100;
				if (score > room) {
					room = score;
					best = x;
				}
			}
			o.p.mid = best;
		});
		return out;
	}
	const placed = $derived([...lay(aboveArrows, true), ...lay(belowArrows, false)]);
	const arrowLit = (a: SetArrow) =>
		lit(a.sources, a.fvar) ||
		(!!a.injective && factLit(a.injective.fvarId)) ||
		(!!a.surjective && factLit(a.surjective.fvarId));
</script>

{#snippet label(f: FormulaT, fitKey?: string)}
	{@const keep = fitKey ? keepOf.get(fitKey) : undefined}
	<!-- too wide even shortened (0): the whole label, broken by its term tree (breaks.ts) -->
	{#if keep !== 0 && (keep !== undefined || cps(f.text).length > LONG)}<span
			class="cut"
			data-lean-root
			data-lean={f.text}
			title={f.text}
		>
			{cut(f, keep)}
		</span>{:else}<Formula {f} />{/if}
{/snippet}

{#snippet region(r: SetRegion, b: { x: number; y: number; w: number; h: number }, cls: string)}
	<span
		class={[
			'region',
			cls,
			r.claim && 'claim',
			r.added && 'added',
			lit(r.sources, r.fvar) && 'lit',
			!r.touched && 'pale'
		]}
		style:left="{b.x}px"
		style:top="{b.y}px"
		style:width="{b.w}px"
		style:height="{b.h}px"
		role="button"
		tabindex="0"
		aria-label={regionSaid(r)}
		data-texture
		data-region={r.labels.map((l) => l.text).join(' = ')}
		onpointerenter={() => enter(r.sources, r.fvar, r.labels[0]?.text)}
		onpointerleave={leave}
		onfocus={() => enter(r.sources, r.fvar, r.labels[0]?.text)}
		onblur={leave}
		onclick={(e) => choose(r.sources, e)}
		onkeydown={(e) => choose(r.sources, e)}
	>
		<span data-box="formula" class={['names', !cls.startsWith('half') && 'inline']}>
			{#each r.labels.slice(0, 3) as l, i (i)}<span
					class={[
						'name',
						keepOf.get(`${fitAt}/${cls}/${r.labels[0]?.text}/${i}`) === 0 && 'broken'
					]}
					data-fit="{fitAt}/{cls}/{r.labels[0]?.text}/{i}"
					data-text={l.formula.text}
				>
					{#if i}<span class="eq">=</span>{/if}{@render label(
						l.formula,
						`${fitAt}/${cls}/${r.labels[0]?.text}/${i}`
					)}
				</span>{/each}
			{#if r.labels.length > 3}<span class="name"><span class="eq">= …</span></span>{/if}
		</span>
	</span>
{/snippet}

<div class="sets" bind:clientWidth={room}>
	<div class="picture" style:width="{width}px" style:height="{height}px" {@attach fit}>
		<svg class="strokes" {width} {height} aria-hidden="true">
			<defs>
				<marker
					id="{uid}-head"
					viewBox="0 0 10 10"
					refX="9"
					refY="5"
					markerWidth="9"
					markerHeight="9"
					orient="auto-start-reverse"
				>
					<path d="M1 1.5 9 5 1 8.5" fill="none" stroke="currentColor" stroke-width="1.4" />
				</marker>
				<marker
					id="{uid}-head2"
					viewBox="0 0 16 10"
					refX="15"
					refY="5"
					markerWidth="14"
					markerHeight="9"
					orient="auto-start-reverse"
				>
					<path
						d="M1 1.5 9 5 1 8.5M7 1.5 15 5 7 8.5"
						fill="none"
						stroke="currentColor"
						stroke-width="1.4"
					/>
				</marker>
				<marker
					id="{uid}-hook"
					viewBox="0 0 10 10"
					refX="5"
					refY="9"
					markerWidth="10"
					markerHeight="10"
					orient="auto"
				>
					<path
						d="M5 9 A3.2 3.2 0 0 1 5 2.6"
						fill="none"
						stroke="currentColor"
						stroke-width="1.4"
					/>
				</marker>
			</defs>
			{#each sets.shapes as s (s.key)}
				{@const left = x0(s.key)}
				<rect class="shape" x={left + 0.5} y={top + 0.5} width={W - 1} height={H - 1} rx="14" />
				{#if s.parts.length}
					<line
						class="cut-line"
						x1={left + W / 2}
						x2={left + W / 2}
						y1={top + 1}
						y2={top + H - 1}
					/>
				{/if}
			{/each}
			{#each placed as { a, p } (a.key)}
				<path
					class={['arrow', arrowLit(a) && 'lit', !a.touched && 'pale', a.added && 'added']}
					d={p.d}
					marker-end="url(#{uid}-{a.surjective ? 'head2' : 'head'})"
					marker-start={a.injective ? `url(#${uid}-hook)` : undefined}
				/>
			{/each}
			{#each sets.maps as m, i (i)}
				{@const f = dotsAt.get(m.from)}
				{@const t = dotsAt.get(m.to)}
				{#if f && t}
					<path
						class="map"
						d="M{f.x + 5} {f.y} C{f.x + 60} {f.y - 40} {t.x - 60} {t.y - 40} {t.x - 5} {t.y}"
						marker-end="url(#{uid}-head)"
					/>
				{/if}
			{/each}
			{#each sets.claimJoins as j, i (i)}
				{@const a = dotsAt.get(j.a)}
				{@const b = dotsAt.get(j.b)}
				{#if a && b}
					<path
						class="join"
						d="M{a.x} {a.y + 6} Q{(a.x + b.x) / 2} {Math.max(a.y, b.y) + 22} {b.x} {b.y + 6}"
					/>
				{/if}
			{/each}
		</svg>

		{#each sets.shapes as s (s.key)}
			{@const left = x0(s.key)}
			{#if s.parts[0]}
				{@render region(s.parts[0], regionBox(s.key, 'part0'), 'half half0')}
			{/if}
			{#if s.parts[1]}
				{@render region(s.parts[1], regionBox(s.key, 'part1'), 'half half1')}
			{/if}
			{#if s.second}
				{@render region(s.second.region, secondBox(s.key), `second ${s.second.relation}`)}
			{/if}
			<span class="foot" style:left="{left}px" style:top="{footY}px" style:width="{W}px">
				<span class="type" data-mask>{s.label}</span>
				{#if s.second?.relation === 'unknown'}<span class="note" data-mask>
						{#if s.parts[0]?.labels[0]}{`${s.parts[0].labels[0].text} ${WORDS.and} `}{/if}{s.second
							.region.labels[0]?.text}: {WORDS.relationNotKnown}
					</span>{/if}
				{#each s.chips as c (c.key)}
					<span
						data-box="tag"
						class={['chip', lit(c.sources, c.fvar) && 'lit']}
						role="button"
						tabindex="0"
						aria-label={regionSaid(c)}
						onpointerenter={() => enter(c.sources, c.fvar, c.labels[0]?.text)}
						onpointerleave={leave}
						onfocus={() => enter(c.sources, c.fvar, c.labels[0]?.text)}
						onblur={leave}
						onclick={(e) => choose(c.sources, e)}
						onkeydown={(e) => choose(c.sources, e)}
					>
						{c.labels.map((l) => cut(l)).join(' = ')}
					</span>
				{/each}
			</span>
			{#each s.dots as d (d.key)}
				{@const at = dotsAt.get(d.key)}
				{#if at}
					<span
						class={[
							'dot',
							at.left && 'left',
							d.hollow && 'hollow',
							d.claim && 'claim',
							d.added && 'added',
							lit(d.sources, d.fvar) && 'lit',
							!d.touched && 'pale'
						]}
						style:left="{at.x}px"
						style:top="{at.y}px"
						role="button"
						tabindex="0"
						data-dot={d.labels.map((l) => l.text).join(' = ')}
						aria-label={[d.labels.map((l) => l.text).join(' = '), ...d.sources.map(said)].join(
							'; '
						)}
						onpointerenter={() => enter(d.sources, d.fvar, d.labels[0]?.text)}
						onpointerleave={leave}
						onfocus={() => enter(d.sources, d.fvar, d.labels[0]?.text)}
						onblur={leave}
						onclick={(e) => choose(d.sources, e)}
						onkeydown={(e) => choose(d.sources, e)}
					>
						<span class="disc"></span>
						<span class="dot-name">
							{#each d.labels.slice(0, 2) as l, i (i)}{#if i}<span class="eq">
										=
									</span>{/if}{@render label(l.formula)}{/each}
						</span>
						{#if d.tags}
							<!-- memberships that cannot be drawn together: said, not placed -->
							{#each d.memberships as m, i (i)}<span class="mtag" data-box="tag">
									{m.text}
								</span>{/each}
						{/if}
					</span>
				{/if}
			{/each}
		{/each}

		{#each placed as { a, p } (a.key)}
			<span
				data-mask
				class={['fn', arrowLit(a) && 'lit', !a.touched && 'pale']}
				style:left="{p.mid}px"
				style:top="{p.lane}px"
				role="button"
				tabindex="0"
				data-arrow={a.name}
				aria-label={[a.name, ...a.sources.map(said)].join('; ')}
				onpointerenter={() => enter(a.sources, a.fvar, a.name)}
				onpointerleave={leave}
				onfocus={() => enter(a.sources, a.fvar, a.name)}
				onblur={leave}
				onclick={(e) => choose(a.sources, e)}
				onkeydown={(e) => choose(a.sources, e)}
			>
				<Formula
					f={{
						text: a.name,
						terms: a.fvar ? [{ s: 0, e: cps(a.name).length, k: 'fvar', ref: a.fvar }] : undefined
					}}
				/>
			</span>
			{#each [a.injective && { s: a.injective, x: p.sx, y: p.sy }, a.surjective && { s: a.surjective, x: p.tx, y: p.ty }] as end, i (i)}
				{#if end}
					<span
						class={['end', factLit(end.s.fvarId) && 'lit']}
						style:left="{end.x}px"
						style:top="{end.y + (a.above ? -9 : 9)}px"
						role="button"
						tabindex="0"
						aria-label={said(end.s)}
						title={said(end.s)}
						onpointerenter={() => enter([end.s])}
						onpointerleave={leave}
						onfocus={() => enter([end.s])}
						onblur={leave}
						onclick={(e) => choose([end.s], e)}
						onkeydown={(e) => choose([end.s], e)}
					></span>
				{/if}
			{/each}
		{/each}
	</div>
</div>

<style>
	.sets {
		width: 100%;
		overflow-x: auto;
		font-family: var(--math);
		color: var(--ink);
	}
	.picture {
		position: relative;
	}
	.strokes {
		position: absolute;
		inset: 0;
		overflow: visible;
		pointer-events: none;
		color: var(--ink);
	}
	.shape {
		fill: var(--surface);
		stroke: var(--ink-2);
		stroke-width: 1.2;
	}
	.cut-line {
		stroke: var(--ink-2);
		stroke-width: 1;
	}
	.arrow {
		fill: none;
		stroke: var(--ink);
		stroke-width: 1.3;
		stroke-linejoin: round;
	}
	.arrow.lit {
		stroke: var(--gold-ink);
		stroke-width: 2;
	}
	.arrow.pale {
		opacity: 0.45;
	}
	.map {
		fill: none;
		stroke: var(--ink-2);
		stroke-width: 1;
	}
	.join {
		fill: none;
		stroke: var(--gold-line);
		stroke-width: 1.6;
		stroke-dasharray: 4 3;
	}
	.region {
		position: absolute;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
		box-sizing: border-box;
		cursor: pointer;
		border-radius: 12px;
		transition: background 150ms ease;
	}
	/* a label sits inside its region: 8 px from the shape's border and from the
	   dividing line, clear of the rounded corner (design/polish.md, defect 27) */
	.region.half,
	.region.whole {
		padding: var(--s-8);
	}
	.region.half0 {
		border-radius: 13px 0 0 13px;
	}
	.region.half1 {
		border-radius: 0 13px 13px 0;
	}
	.region.second {
		background: var(--surface);
		border: 1.2px solid var(--ink-2);
		border-radius: 10px;
		padding: 0.25rem 0.4rem;
	}
	.region.second.unknown {
		background: color-mix(in srgb, var(--surface) 70%, transparent);
		border-style: dashed;
	}
	.region.claim {
		outline: 1.6px dashed var(--gold-line);
		outline-offset: -4px;
	}
	.region.lit {
		background: var(--gold-bg);
	}
	.region.added .names {
		border-color: var(--gold-line);
	}
	.region.pale .names {
		opacity: 0.5;
	}
	.names {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		align-self: flex-start;
		font-size: 1.05rem;
		line-height: 1.35rem;
		white-space: nowrap;
		border: var(--line) solid transparent;
	}
	.names.inline {
		flex-direction: row;
		gap: 0.25rem;
		font-size: 0.95rem;
		line-height: 1.2rem;
	}
	.eq {
		color: var(--ink-2);
		margin-right: 0.25rem;
	}
	.note {
		white-space: normal;
		font-family: var(--sans);
		font-size: 0.72rem;
		font-style: italic;
		color: var(--ink-3);
	}
	.cut {
		cursor: help;
	}
	/* too wide even shortened: the whole label, broken over lines; its shape grows */
	/* broken where its term tree allows, the shallowest first (breaks.ts), never inside a name */
	.name.broken {
		max-width: 100%;
		white-space: normal;
	}
	/* the caption keeps to its shape's width: its words wrap, and what hangs under it moves down */
	.foot {
		position: absolute;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 0.4rem;
		min-height: 22px;
		font-size: 1rem;
		white-space: nowrap;
	}
	.type {
		color: var(--ink-2);
		font-style: italic;
	}
	/* an arrow that runs under the shape passes behind the foot's words, not through them */
	.foot > * {
		position: relative;
		background: var(--surface);
		box-shadow: 0 0 0 2px var(--surface);
	}
	.chip {
		border-color: var(--hairline-strong);
		cursor: pointer;
	}
	.chip.lit {
		background: var(--gold-bg);
	}
	.dot {
		position: absolute;
		display: flex;
		align-items: center;
		gap: 0.25rem;
		transform: translate(-5px, -50%);
		cursor: pointer;
		white-space: nowrap;
		font-size: 1rem;
	}
	.dot.left {
		flex-direction: row-reverse;
		transform: translate(calc(-100% + 5px), -50%);
	}
	.disc {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--ink);
		flex: none;
	}
	.dot.hollow .disc {
		background: var(--surface);
		border: 1.4px solid var(--ink);
		box-sizing: border-box;
	}
	.dot.claim .disc {
		background: transparent;
		border: 1.6px dashed var(--gold-line);
	}
	.dot.added .disc {
		outline: 1.5px solid var(--gold-line);
		outline-offset: 1.5px;
	}
	.dot.lit .disc {
		box-shadow: 0 0 0 3px var(--gold-bg);
	}
	.dot.lit .dot-name {
		background: var(--gold-bg);
	}
	.dot.pale {
		opacity: 0.5;
	}
	.dot-name {
		display: inline-flex;
		white-space: nowrap;
		gap: 0.2rem;
		padding: 0 0.15rem;
		border-radius: 3px;
	}
	.mtag {
		border-color: var(--hairline-strong);
	}
	.fn {
		position: absolute;
		transform: translate(-50%, -50%);
		padding: 0 0.3rem;
		font-size: 1.05rem;
		background: var(--surface);
		border-radius: 4px;
		cursor: pointer;
	}
	.fn.lit {
		background: var(--gold-bg);
	}
	/* paler by its ink, not by opacity: the label stays opaque over the lines it sits on */
	.fn.pale {
		color: var(--ink-3);
	}
	.end {
		position: absolute;
		width: 16px;
		height: 16px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		cursor: pointer;
	}
	.end:hover,
	.end.lit {
		background: color-mix(in srgb, var(--gold-bg) 80%, transparent);
	}
	[role='button']:focus-visible {
		outline: 2px solid var(--teal);
		outline-offset: 1px;
	}
</style>
