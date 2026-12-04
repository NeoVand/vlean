/**
 * What a declaration stands on, drawn as a tower: one band per layer, as wide
 * as the number of things on it, split by library area. Everything here is
 * read from the extractor's `tower` record; nothing is estimated.
 *
 * A thing sits one layer above the highest thing it refers to; layer 0 (the
 * foot) holds things that refer to nothing; the declaration is alone at the top.
 */
import type { Tower } from './schema';

/** The part of a tower record a drawing needs. */
export interface TowerData {
	total: number;
	layers: number;
	axioms: string[];
	areas?: [string, number][];
	profile?: { areas: string[]; rows: number[][] };
}

/** A declaration's two towers, as far as a drawing needs them. */
export interface TowerPair {
	all: TowerData;
	statement: { total: number; inAll?: { rows: number[][] } };
}

/** Pick out the drawing's fields from a declaration's tower record (null when it cannot be drawn). */
export function towerPair(
	t: { all: Tower; statement: Tower } | undefined | null
): TowerPair | null {
	if (!t?.all?.profile?.rows?.length) return null;
	const { total, layers, axioms, areas, profile } = t.all;
	const inAll = t.statement?.inAll;
	return {
		all: { total, layers, axioms: axioms ?? [], areas, profile },
		statement: {
			total: t.statement?.total ?? 0,
			...(inAll && fitsInside(inAll.rows, profile.rows) ? { inAll } : {})
		}
	};
}

/** The statement's part is drawn only when it is a cell-by-cell part of the full tower. */
function fitsInside(part: number[][], whole: number[][]): boolean {
	return (
		part.length === whole.length &&
		part.every(
			(r, i) => r.length === whole[i].length && r.every((n, j) => n >= 0 && n <= whole[i][j])
		)
	);
}

/**
 * Area colours. One per library area, the same on every page, chosen to sit
 * with the app's paper and ink and to stay apart from its gold (the statement's
 * part). Where the shelf's cloth names the same area, the same colour. The
 * values are tokens in `app.css`, each with a light and a dark value.
 */
export const AREA_COLOURS: Record<string, string> = {
	'Lean core': 'var(--area-core)',
	'Mathlib.Algebra': 'var(--area-algebra)',
	'Mathlib.Order': 'var(--area-order)',
	'Mathlib.Data': 'var(--area-data)',
	'Mathlib.Topology': 'var(--area-topology)',
	'Mathlib.Analysis': 'var(--area-analysis)',
	'Mathlib.Basic': 'var(--area-basic)',
	'Mathlib.Logic': 'var(--area-logic)',
	'Mathlib.NumberTheory': 'var(--area-number-theory)',
	'Mathlib.SetTheory': 'var(--area-set-theory)',
	'Mathlib.MeasureTheory': 'var(--area-measure-theory)',
	'this file': 'var(--area-this-file)'
};
export const OTHER_COLOUR = 'var(--area-other)';
export const OTHER = 'other';
/** The declaration's own file: always named, it holds the top of the tower. */
export const THIS_FILE = 'this file';

/** How many areas a legend names before the rest are "other". */
export const LEGEND_SIZE = 6;

/** `Mathlib.Algebra` → `Algebra`; other names as the data gives them. */
export function areaLabel(area: string): string {
	return area.startsWith('Mathlib.') ? area.slice('Mathlib.'.length) : area;
}

export function colourOf(area: string): string {
	return AREA_COLOURS[area] ?? OTHER_COLOUR;
}

/** Totals per area of a tower, from its profile (the `areas` list when there is one). */
export function areaTotals(t: TowerData): [string, number][] {
	if (t.areas?.length) return t.areas;
	const p = t.profile;
	if (!p) return [];
	return p.areas.map(
		(a, j) => [a, p.rows.reduce((s, r) => s + (r[j] ?? 0), 0)] as [string, number]
	);
}

/**
 * The areas a view names and colours: the largest few that have a colour, by
 * total, and the declaration's own file; everything else is drawn as "other".
 */
export function namedAreas(totals: [string, number][], size = LEGEND_SIZE): string[] {
	const sorted = [...totals].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
	const out = sorted
		.filter(([a]) => a in AREA_COLOURS && a !== THIS_FILE)
		.slice(0, size)
		.map(([a]) => a);
	if (sorted.some(([a]) => a === THIS_FILE)) out.push(THIS_FILE);
	return out;
}

/** The legend of a view: its named areas, then "other" when anything else is drawn. */
export function legendOf(
	totals: [string, number][],
	named: string[]
): { area: string; label: string; colour: string }[] {
	const out = named.map((a) => ({ area: a, label: areaLabel(a), colour: colourOf(a) }));
	if (totals.some(([a, n]) => n > 0 && !named.includes(a)))
		out.push({ area: OTHER, label: OTHER, colour: OTHER_COLOUR });
	return out;
}

/** Sum totals over many towers (the skyline's shared legend). */
export function sumTotals(list: [string, number][][]): [string, number][] {
	const m = new Map<string, number>();
	for (const t of list) for (const [a, n] of t) m.set(a, (m.get(a) ?? 0) + n);
	return [...m];
}

/** One band's pieces, in a fixed area order (named areas first, "other" last). */
export interface Piece {
	area: string;
	n: number;
	colour: string;
}

export interface Layer {
	total: number;
	pieces: Piece[];
	/** The statement's things on this layer (0 when not known). */
	gold: number;
}

export interface Shape {
	layers: Layer[];
	/** Things on the widest layer. */
	widest: number;
	/** Whether the statement's part is known. */
	hasGold: boolean;
}

/** The bands of a tower, coloured for a view that names `named`. */
export function shapeOf(pair: TowerPair, named: string[]): Shape {
	const p = pair.all.profile ?? { areas: [], rows: [] };
	const order = named.filter((a) => p.areas.includes(a));
	const gold = pair.statement.inAll?.rows;
	const layers = p.rows.map((row, i) => {
		const by = new Map<string, number>();
		let other = 0;
		row.forEach((n, j) => {
			if (!n) return;
			const a = p.areas[j];
			if (named.includes(a)) by.set(a, (by.get(a) ?? 0) + n);
			else other += n;
		});
		const pieces: Piece[] = order
			.filter((a) => by.get(a))
			.map((a) => ({ area: a, n: by.get(a)!, colour: colourOf(a) }));
		if (other) pieces.push({ area: OTHER, n: other, colour: OTHER_COLOUR });
		return {
			total: row.reduce((s, n) => s + n, 0),
			pieces,
			gold: gold ? gold[i].reduce((s, n) => s + n, 0) : 0
		};
	});
	return {
		layers,
		widest: layers.reduce((m, l) => Math.max(m, l.total), 0),
		hasGold: !!gold
	};
}

export interface Scale {
	/** Pixels per thing, across. */
	thing: number;
	/** Pixels per layer, up. */
	layer: number;
}

/**
 * One scale for one tower: the widest layer fits `width` (but a thing is never
 * wider than `maxThing`), and the layer height stays between `minLayer` and
 * `maxLayer`, filling `height` when it can. With `whole`, a layer is a whole
 * number of pixels, so that bands meet without seams.
 */
export function fitTower(
	shape: { widest: number; layers: { length: number } },
	width: number,
	height: number,
	{ minLayer = 2, maxLayer = 12, maxThing = Infinity, whole = false } = {}
): Scale {
	const n = Math.max(1, shape.layers.length);
	const layer = Math.min(maxLayer, Math.max(minLayer, height / n));
	return {
		thing: shape.widest > 0 ? Math.min(maxThing, width / shape.widest) : 0,
		layer: whole ? Math.max(Math.ceil(minLayer), Math.floor(layer)) : layer
	};
}

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
	fill: string;
	layer: number;
	gold?: boolean;
}

/**
 * The rectangles of a tower standing on `ground`, centred on `cx`. A band is
 * as wide as its things; a non-empty band is never narrower than 1 px (then it
 * takes the colour of its largest piece). The statement's part is drawn
 * centred inside its band.
 */
export function rectsOf(shape: Shape, scale: Scale, cx: number, ground: number): Rect[] {
	const out: Rect[] = [];
	shape.layers.forEach((l, i) => {
		if (!l.total) return;
		const y = ground - (i + 1) * scale.layer;
		const h = scale.layer;
		const w = l.total * scale.thing;
		if (w < 1) {
			const big = l.pieces.reduce((a, b) => (b.n > a.n ? b : a));
			out.push({ x: cx - 0.5, y, w: 1, h, fill: big.colour, layer: i });
		} else {
			let x = cx - w / 2;
			for (const p of l.pieces) {
				const pw = p.n * scale.thing;
				out.push({ x, y, w: pw, h, fill: p.colour, layer: i });
				x += pw;
			}
		}
		if (l.gold > 0) {
			const gw = Math.min(Math.max(w, 1), Math.max(1, l.gold * scale.thing));
			out.push({ x: cx - gw / 2, y, w: gw, h, fill: 'var(--gold)', layer: i, gold: true });
		}
	});
	return out;
}

/** What one layer holds, for the reading under the tower. */
export interface Reading {
	/** 1-based, from the foot. */
	index: number;
	of: number;
	total: number;
	/** Counts by area, largest first; past `cap` areas the rest are summed. */
	areas: [string, number][];
	rest: number;
	gold: number | null;
}

export function readLayer(pair: TowerPair, i: number, cap = 5): Reading {
	const p = pair.all.profile ?? { areas: [], rows: [] };
	const row = p.rows[i] ?? [];
	const by = p.areas
		.map((a, j) => [a, row[j] ?? 0] as [string, number])
		.filter(([, n]) => n > 0)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
	const gold = pair.statement.inAll?.rows[i];
	return {
		index: i + 1,
		of: p.rows.length,
		total: row.reduce((s, n) => s + n, 0),
		areas: by.slice(0, cap),
		rest: by.slice(cap).reduce((s, [, n]) => s + n, 0),
		gold: gold ? gold.reduce((s, n) => s + n, 0) : null
	};
}

/** Theorems are said and proved; everything else has a type stated and a value defined. */
export function isTheoremKind(kind: string): boolean {
	return kind === 'theorem' || kind === 'lemma';
}

/** The skyline: many towers at one scale on one ground. */
export interface SkylineColumn {
	/** Left edge and width of the tower's column. */
	x: number;
	w: number;
	cx: number;
}

export interface SkylineLayout {
	scale: Scale;
	columns: SkylineColumn[];
	width: number;
	/** Height of the tallest tower. */
	height: number;
}

/**
 * Lay towers out in a row at one scale: the same pixels per layer and per
 * thing for every tower. Each column is as wide as its widest layer, but at
 * least `minCol` (room for its total and a target to point at); the scale is
 * the largest that fits `width`, and the layer height fills `height`.
 */
export function skylineLayout(
	towers: { widest: number; layers: number }[],
	width: number,
	height: number,
	{ minCol = 40, gap = 8, maxLayer = 12 } = {}
): SkylineLayout {
	const n = towers.length;
	const room = width - gap * Math.max(0, n - 1);
	const cols = (pc: number) => towers.map((t) => Math.max(minCol, t.widest * pc));
	const fits = (pc: number) => cols(pc).reduce((s, w) => s + w, 0) <= room;
	let lo = 0;
	let hi = 1;
	while (fits(hi) && hi < 1e4) hi *= 2;
	for (let k = 0; k < 50; k++) {
		const mid = (lo + hi) / 2;
		if (fits(mid)) lo = mid;
		else hi = mid;
	}
	const tallest = towers.reduce((m, t) => Math.max(m, t.layers), 1);
	const scale = { thing: lo, layer: Math.min(maxLayer, height / tallest) };
	const ws = cols(lo);
	const columns: SkylineColumn[] = [];
	let x = 0;
	for (const w of ws) {
		columns.push({ x, w, cx: x + w / 2 });
		x += w + gap;
	}
	return { scale, columns, width: Math.max(0, x - gap), height: tallest * scale.layer };
}
