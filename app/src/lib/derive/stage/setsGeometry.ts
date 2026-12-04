/**
 * Where the set picture's regions and dots go, in px relative to the picture.
 * Pure, so that the tests can check every dot against the facts that place it.
 *
 * A shape is a rounded box cut in two halves; the second region sits inside a
 * half, apart in the right half, or (relation not known) straddles the cut.
 * Dots go where their memberships say; a dot no membership places is hollow,
 * on the cut where that says nothing, or on its own lane under the shape's
 * caption. Nothing sits on a caption.
 */
import type { SetsPicture, SetShape } from './sets';

export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface DotAt {
	x: number;
	y: number;
	/** The name is drawn on the left of the disc. */
	left?: boolean;
}

export interface SetsFrame {
	/** Width and height of a shape. */
	W: number;
	H: number;
	/** The shapes' top edge. */
	top: number;
	/** The gap between shapes. */
	gap: number;
	/** The caption's height, when its words need more than one line. */
	foot?: number;
}

/** The caption under a shape (its type, the relation note, chips). */
export const FOOT = 24;
/** The lane under the caption for dots no membership places, and their tags. */
export const DOT_LANE = 22;

export function setsGeometry(sets: SetsPicture, f: SetsFrame) {
	const { W, H, top, gap } = f;
	const foot = Math.max(FOOT, f.foot ?? FOOT);
	const index = new Map(sets.shapes.map((s, i) => [s.key, i]));
	const x0 = (shape: string) => (index.get(shape) ?? 0) * (W + gap);
	const footY = top + H + 6;
	const byKey = new Map(sets.shapes.map((s) => [s.key, s]));

	function secondBox(shape: string): Box {
		const s = byKey.get(shape)!;
		const left = x0(shape);
		const sec = s.second!;
		if (sec.relation === 'inside') {
			const px = left + (sec.part ?? 0) * (W / 2);
			return { x: px + 8, y: top + H * 0.5, w: W / 2 - 16, h: H * 0.5 - 8 };
		}
		// apart: in the right half, leaving its foot for elements of that half outside it
		if (sec.relation === 'apart')
			return { x: left + W / 2 + 8, y: top + 10, w: W / 2 - 16, h: H - 40 };
		// relation not known: straddles the cut, dashed
		return { x: left + W * 0.27, y: top + H * 0.34, w: W * 0.46, h: H * 0.6 };
	}

	function regionBox(shape: string, region: string | undefined): Box {
		const s = byKey.get(shape)!;
		const left = x0(shape);
		if (region === 'part0') return { x: left, y: top, w: W / 2, h: H };
		if (region === 'part1') return { x: left + W / 2, y: top, w: W / 2, h: H };
		if (region === 'second' && s.second) return secondBox(shape);
		return { x: left, y: top, w: W, h: H };
	}

	/** Dots in the lane under the caption: their width, to set the next one after it. */
	const laneWidth = (s: SetShape, key: string) => {
		const d = s.dots.find((x) => x.key === key)!;
		const name = d.labels
			.slice(0, 2)
			.map((l) => Array.from(l.text).length)
			.reduce((a, b) => a + b + 3, 0);
		const tags = d.tags
			? d.memberships.reduce((a, m) => a + Array.from(m.text).length * 7.5 + 22, 0)
			: 0;
		return 24 + name * 9 + tags;
	};

	const dotsAt = new Map<string, DotAt>();
	let lane = false;
	for (const s of sets.shapes) {
		const left = x0(s.key);
		const mid = left + W / 2;
		const unknown = s.second?.relation === 'unknown';
		const groups = new Map<string, string[]>();
		for (const d of s.dots) {
			let g: string;
			if (d.where.k === 'half') g = `half${d.where.half}`;
			else if (d.where.k === 'both') g = `both${d.where.half}`;
			else if (d.where.k === 'margin' && !s.parts.length && !s.second) g = 'whole';
			else if (d.where.k === 'margin' && (d.tags || unknown || !s.parts.length)) g = 'lane';
			else if (d.where.k === 'margin' || d.where.k === 'outside') g = 'cut';
			else g = d.where.k;
			groups.set(g, [...(groups.get(g) ?? []), d.key]);
		}
		let laneX = left + 6;
		for (const [g, keys] of groups) {
			keys.forEach((k, i) => {
				if (g === 'whole') {
					// an undivided shape: the element is inside it, where nothing divides it
					const step = W / (keys.length + 1);
					dotsAt.set(k, { x: left + step * (i + 1) - 10, y: top + H / 2 + 6 - (i % 2) * 18 });
				} else if (g === 'lane') {
					// under the caption, on a lane of its own
					lane = true;
					dotsAt.set(k, { x: laneX, y: footY + foot + DOT_LANE / 2 });
					laneX += laneWidth(s, k);
				} else if (g === 'cut') {
					// on the cut, inside the shape and outside the second region: which half is not known
					const y =
						unknown && s.second
							? top + 12 + i * 16
							: s.second?.relation === 'apart'
								? top + H - 14 - i * 16
								: top + H - 16 - i * 18;
					dotsAt.set(k, { x: mid, y });
				} else if (g === 'second') {
					const b = secondBox(s.key);
					if (unknown) {
						// in the region, on the cut: which half is not known
						dotsAt.set(k, { x: mid, y: b.y + b.h - 13 - i * 18 });
					} else {
						const step = b.w / (keys.length + 1);
						dotsAt.set(k, { x: b.x + step * (i + 1) - 6, y: b.y + b.h - 13 });
					}
				} else if (g.startsWith('both')) {
					// in the region and in a half: the part they share
					const half = Number(g.slice(4));
					const b = secondBox(s.key);
					const x = half === 0 ? (b.x + mid) / 2 : (mid + b.x + b.w) / 2;
					dotsAt.set(k, { x, y: b.y + b.h - 13 - i * 18, left: half === 0 });
				} else {
					const half = Number(g.slice(4));
					const b = regionBox(s.key, half ? 'part1' : 'part0');
					if (unknown) {
						// beside the overlapping region: in the part's outer strip, one under another
						const x = half === 0 ? b.x + 12 : b.x + b.w - 12;
						dotsAt.set(k, { x, y: b.y + 30 + i * 20, left: half === 1 });
					} else if (s.second?.relation === 'inside' && (s.second.part ?? 0) === half) {
						// the second region fills the half's lower part: above it
						const step = b.w / (keys.length + 1);
						dotsAt.set(k, { x: b.x + step * (i + 1) - 10, y: b.y + 18 + (i % 2) * 16 });
					} else if (s.second?.relation === 'apart' && half === 1) {
						// under the region that is apart
						const step = b.w / (keys.length + 1);
						dotsAt.set(k, { x: b.x + step * (i + 1) - 10, y: b.y + b.h - 14 });
					} else {
						const step = b.w / (keys.length + 1);
						dotsAt.set(k, { x: b.x + step * (i + 1) - 10, y: b.y + b.h - 18 - (i % 2) * 18 });
					}
				}
			});
		}
	}
	/** The bottom of what hangs under the shapes: caption, and the dot lane when used. */
	const belowTop = footY + foot + (lane ? DOT_LANE : 0);
	return { x0, footY, belowTop, regionBox, secondBox, dotsAt };
}
