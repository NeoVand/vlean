/**
 * The six kinds of box and their geometry: the one table that `app.css`, the
 * pinning test (`src/routes/boxes.e2e.ts`) and the design note
 * (`design/polish.md`, "Six kinds of box") agree on. A test reads that note's
 * table and fails when the numbers here differ from it.
 *
 * Every number is px. `null`: the kind does not fix it (a formula box takes the
 * size of its place; a panel and a row hold what they hold).
 */

export type Face = 'serif' | 'mono' | 'sans';

export interface Geometry {
	/** The face of its text, when the kind fixes it. */
	face: Face | null;
	/** Type size. */
	size: number | null;
	/** Outer height of a one-line box. */
	height: number | null;
	/** Padding above and below, and at the sides. */
	padY: number | null;
	padX: number;
	radius: number;
}

export const KINDS = {
	chip: { face: 'mono', size: 12, height: 20, padY: null, padX: 6, radius: 4 },
	tag: { face: 'serif', size: 14, height: 22, padY: null, padX: 6, radius: 4 },
	formula: { face: null, size: null, height: null, padY: 6, padX: 10, radius: 6 },
	'control-small': { face: 'sans', size: null, height: 24, padY: null, padX: 8, radius: 4 },
	control: { face: 'sans', size: null, height: 30, padY: null, padX: 12, radius: 6 },
	panel: { face: null, size: null, height: null, padY: 16, padX: 16, radius: 8 },
	row: { face: null, size: null, height: null, padY: 4, padX: 8, radius: 6 }
} satisfies Record<string, Geometry>;

export type Kind = keyof typeof KINDS;

/** The space scale: no other distance is written anywhere. */
export const SPACE = [2, 4, 6, 8, 12, 16, 24, 32, 48];

/**
 * A highlight inside a formula is not a box: radius 2, 1 px past the glyphs on
 * every side (padding the margin takes back, so the glyphs do not move); adjacent
 * ones are joined into one shape (`data-join`).
 */
export const HIGHLIGHT = { radius: 2, reach: 1 };

/** Inside a panel: text inside anything with a mark or a border starts this far in; notes end this far before the right edge. */
export const PANEL_INSET = 10;

/** Tolerances the test allows. */
export const TOLERANCE = {
	/** px, for paddings, radii, heights and edges. */
	geometry: 0.5,
	/** px, the capitals' centre against the box's. */
	capitals: 0.6,
	/** px, the least room between text and the border of its box. */
	room: 2
};

/** The kind a `data-box` (and `data-size`) names. */
export function kindOf(box: string | null, size: string | null): Kind | null {
	if (!box) return null;
	if (box === 'control') return size === 'small' ? 'control-small' : 'control';
	return box in KINDS ? (box as Kind) : null;
}
