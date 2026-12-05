/**
 * Rule 8 of "How a formula breaks" (design/polish.md): a line that continues a
 * formula is indented one step (1 em) for each level of the term tree it is
 * under, at most three.
 *
 * A unit that breaks starts a line of its own, either where its parent's
 * further lines start or, when it opens its parent, where its parent starts.
 * Its own further lines start at its depth (capped), so its hanging indent is
 * that depth less where it starts. Two cases are carried side by side: the
 * formula in a sentence (`[0]`, its further lines start at the sentence's
 * edge) and the formula as a block (`[1]`, the formula's own further lines
 * one step in).
 */
export interface Hang {
	/** The unit's depth in the break structure. */
	depth: number;
	/** Where the formula's own further lines start (0 or 1 step). */
	base: [number, number];
	/** Where the unit starts, in steps from the formula's edge. */
	left: [number, number];
	/** Where its further lines start. */
	cont: [number, number];
	/** The sign that leads its further pieces (`+` in `a + b + c`), if any. */
	sign?: string | null;
}

export const MAX_STEPS = 3;

/**
 * The formula's own lines. A `h :` formula hangs its statement from where the
 * statement starts (rule 9), so its steps count from there. A formula whose
 * slack (below) is under a step takes none: its first part would be squeezed.
 */
export function rootHang(headed: boolean, slack = Infinity): Hang {
	const base: [number, number] = headed || Math.floor(slack - 0.15) < 1 ? [0, 0] : [0, 1];
	return { depth: 0, base, left: [0, 0], cont: base };
}

/**
 * A unit inside `parent`: its hanging indent, and where its own lines start.
 *
 * `slack` (in em) is how much wider the unit is than its widest piece that
 * cannot break: the browser counts the indent into the narrowest width a box
 * can take, so a larger indent would widen a short unit that never breaks.
 */
export function hangOf(
	parent: Hang,
	opens: boolean,
	slack = Infinity,
	sign: string | null = null,
	opener = Infinity,
	led = false
): { hang: [number, number]; at: Hang } {
	// a chain of one sign printed without brackets is one level (rule 8 counts levels on the
	// printed form; defect 64): nested to the left (`a + b + c`), the inner sum opens the
	// outer one; nested to the right (`A ∧ B ∧ C`), the inner one is the outer's last piece,
	// `led` by the same sign. Either continues where the outer one does
	const chain = (opens || led) && !!sign && sign === parent.sign;
	const depth = chain ? parent.depth : parent.depth + 1;
	const left = [0, 1].map((r) => (opens ? parent.left[r] : parent.cont[r])) as [number, number];
	// `opener`: the width (in em) of the unit that opens this one. It gives this unit's hang
	// back on the first line by a negative margin, and a box's narrowest width counts no
	// item as narrower than nothing: an opener narrower than the hang would leave the hang's
	// rest as a gap after it. So the hang is at most the opener's width (in part of a step),
	// less a pixel or two of slack (0.1 em): measured widths ignore kerning and rounding.
	const cont = [0, 1].map((r) =>
		Math.max(
			left[r],
			Math.min(
				depth + parent.base[r],
				MAX_STEPS,
				left[r] + Math.floor(slack - 0.15),
				left[r] + Math.max(0, Math.floor((opener - 0.1) * 4) / 4)
			)
		)
	) as [number, number];
	return {
		hang: [cont[0] - left[0], cont[1] - left[1]],
		at: { depth, base: parent.base, left, cont, sign }
	};
}

/**
 * How much wider (in em) a unit's text is than its widest part that goes
 * whole onto a line: a word, or a unit inside it. A hanging indent no larger
 * leaves every part room on a line of the unit's own width.
 */
export function slackOf(text: string, parts: string[]): number {
	return emWidth(text) - Math.max(0, ...parts.map(emWidth));
}

let ctx: CanvasRenderingContext2D | null | undefined;
/** A family's name as the face list and a FontFace give it, without its quotes. */
const unquote = (s: string) => s.trim().replace(/^(['"])(.*)\1$/u, '$2');
/** A character's width in em, as the canvas draws it now. */
function measure(ch: string): number {
	// a no-break space is drawn as wide as a space; the canvas may take it from another face
	return ctx ? ctx.measureText(ch === '\u00a0' ? ' ' : ch).width / 100 : 0.45;
}
/** Characters' widths read so far (not state: `fonts.gen` is what is watched). */
const widths: Record<string, number> = Object.create(null) as Record<string, number>;
/**
 * Bumped each time a face finishes loading (the mathematical signs' face comes in
 * only once a sign is drawn): widths read before are another face's, and are read again.
 */
const fonts = $state({ gen: 0 });

/** A face's `unicode-range` as code point ranges (`U+0-10FFFF` when it has none). */
function rangesOf(range: string): [number, number][] {
	return range.split(',').map((part) => {
		const [lo, hi = lo] = part.trim().replace(/^U\+/iu, '').split('-');
		return [parseInt(lo.replaceAll('?', '0'), 16), parseInt(hi.replaceAll('?', 'F'), 16)];
	});
}

/** A text's width in the formula face, in em (each character measured once per face; estimated where nothing is drawn). */
export function emWidth(text: string): number {
	if (typeof document === 'undefined') return Array.from(text).length * 0.45;
	if (ctx === undefined) {
		ctx = document.createElement('canvas').getContext('2d');
		const face = getComputedStyle(document.documentElement).getPropertyValue('--math').trim();
		if (ctx) ctx.font = `100px ${face || 'serif'}`;
		const families = face.split(',').map(unquote);
		// a face that came in changes the widths of its own characters only, and only if it is
		// one the widths are read in (the formula face's families, upright, regular): those
		// read before are read again, and formulas are drawn again only if one of them changed.
		// (Any other face coming in, the sans of the page's words or an italic, changes none:
		// drawn again for it, a long page's formulas were all set twice.)
		document.fonts?.addEventListener('loadingdone', (e) => {
			let changed = false;
			for (const face of e.fontfaces) {
				if (!families.includes(unquote(face.family))) continue;
				if (face.style !== 'normal' || !['normal', '400'].includes(face.weight)) continue;
				const ranges = rangesOf(face.unicodeRange);
				for (const ch of Object.keys(widths)) {
					const cp = ch.codePointAt(0) ?? 0;
					if (!ranges.some(([lo, hi]) => cp >= lo && cp <= hi)) continue;
					const c = measure(ch);
					if (Math.abs(c - widths[ch]) > 1e-4) changed = true;
					widths[ch] = c;
				}
			}
			if (changed) fonts.gen++;
		});
	}
	if (!ctx) return Array.from(text).length * 0.45;
	// read in a formula's drawing, this makes it draw again when a face comes in
	void fonts.gen;
	// the sum of its characters' widths, each measured once: a move draws texts not seen
	// before, and measures nothing (defect 68). The face's kerning is ignored; the hangs
	// that use these widths leave a little slack
	let w = 0;
	for (const ch of text) {
		let c = widths[ch];
		if (c === undefined) {
			c = measure(ch);
			widths[ch] = c;
		}
		w += c;
	}
	return w;
}
