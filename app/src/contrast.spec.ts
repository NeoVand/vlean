/**
 * Contrast, pinned. The tokens are read from `app.css` and resolved in both
 * themes; every pair below says which token is drawn on which ground, and
 * the bar it must reach:
 *
 *   body text 7 to 1; any other text 4.5 to 1; a mark that carries meaning
 *   (a thread, a move's mark, the choice diamond, the stage's outlines, a
 *   fill's edge) 3 to 1. Textures and area fills are not text and have no
 *   bar, except the tower's "other", whose floor in dark is 3 to 1.
 *
 * The list is the record of which token is used for what: a token used in a
 * new way gets a pair here.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Theme = 'light' | 'dark';
type Rgba = [number, number, number, number];

const css = readFileSync(resolve(import.meta.dirname, 'app.css'), 'utf8');
const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const decls = new Map(
	[...root.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()])
);

/** Split at top-level commas. */
function args(s: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let cur = '';
	for (const ch of s) {
		if (ch === '(') depth++;
		if (ch === ')') depth--;
		if (ch === ',' && depth === 0) {
			out.push(cur.trim());
			cur = '';
		} else cur += ch;
	}
	out.push(cur.trim());
	return out;
}

function colour(value: string, theme: Theme): Rgba {
	const v = value.trim();
	const hex = /^#([0-9a-f]{6})$/i.exec(v);
	if (hex) {
		const n = parseInt(hex[1], 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
	}
	if (v === 'transparent') return [0, 0, 0, 0];
	const ref = /^var\((--[\w-]+)\)$/.exec(v);
	if (ref) return token(ref[1], theme);
	const ld = /^light-dark\(([\s\S]*)\)$/.exec(v);
	if (ld) {
		const [l, d] = args(ld[1]);
		return colour(theme === 'light' ? l : d, theme);
	}
	const mix = /^color-mix\(in srgb,([\s\S]*)\)$/.exec(v);
	if (mix) {
		const [a, b] = args(mix[1]);
		const pa = /^(.*?)\s+([\d.]+)%$/.exec(a);
		const ca = colour(pa ? pa[1] : a, theme);
		const cb = colour(b, theme);
		const p = pa ? Number(pa[2]) / 100 : 0.5;
		// premultiplied, as CSS mixes
		const alpha = ca[3] * p + cb[3] * (1 - p);
		const ch = (i: number) => (alpha ? (ca[i] * ca[3] * p + cb[i] * cb[3] * (1 - p)) / alpha : 0);
		return [ch(0), ch(1), ch(2), alpha];
	}
	throw new Error(`cannot resolve ${v}`);
}
function token(name: string, theme: Theme): Rgba {
	const v = decls.get(name);
	if (!v) throw new Error(`no token ${name}`);
	return colour(v, theme);
}

/** A ground: a token, or a translucent token laid over another (`select-bg on paper`). */
function ground(spec: string, theme: Theme): Rgba {
	const [top, under] = spec.split(' on ');
	const t = token(`--${top}`, theme);
	if (!under) return t;
	const u = ground(under, theme);
	return [0, 1, 2].map((i) => t[i] * t[3] + u[i] * (1 - t[3])).concat(1) as Rgba;
}

function luminance([r, g, b]: Rgba): number {
	const lin = (c: number) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export function ratio(a: Rgba, b: Rgba): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

const BODY = 7;
const TEXT = 4.5;
const MARK = 3;

/** [token, grounds, bar, what it is used for, themes (both when absent)] */
const PAIRS: [string, string[], number, string, Theme[]?][] = [
	['ink', ['paper', 'surface'], BODY, 'body text'],
	['ink', ['select-bg on paper', 'gold-bg', 'code-bg'], BODY, 'text of a selected or lit row'],
	[
		'ink-2',
		['paper', 'surface', 'code-bg', 'gold-bg', 'select-bg on paper'],
		TEXT,
		'secondary text'
	],
	[
		'ink-3',
		['paper', 'surface', 'cast-bg', 'code-bg', 'gold-bg', 'select-bg on paper'],
		TEXT,
		'small labels: kinds, counts, tactic names'
	],
	['ink-4', ['paper', 'surface'], TEXT, 'the palest words: a fact the step does not concern'],
	['gold-ink', ['paper', 'surface', 'gold-bg'], TEXT, 'text in gold: the claim, a lit tag'],
	['coral-ink', ['paper', 'coral-bg'], TEXT, 'text in coral'],
	['violet', ['paper', 'surface'], TEXT, 'violet words: "3 rewrites", what a rule replaced'],
	['violet-ink', ['paper', 'violet-bg'], TEXT, 'a rule in a chain, on its tint'],
	['green-ink', ['paper', 'green-bg'], TEXT, 'text in green'],
	['teal', ['paper', 'surface', 'teal-bg'], TEXT, 'a lemma or fact chip, a thread link'],
	['case-ink', ['case-bg'], TEXT, 'a case tag'],
	['read-hover', ['paper'], TEXT, 'a link pointed at on the welcome page'],
	...[
		'navy',
		'oxblood',
		'brown',
		'slate',
		'taupe',
		'indigo',
		'tan',
		'mulberry',
		'spare-1',
		'spare-2',
		'spare-3',
		'spare-4'
	].map(
		(c) =>
			['cloth-text', [`cloth-${c}`], TEXT, `a book's title on its cloth (${c})`] as [
				string,
				string[],
				number,
				string
			]
	),

	[
		'gold-line',
		['paper', 'surface', 'gold-bg'],
		MARK,
		'gold outlines: the claim dashed, a lit thread'
	],
	[
		'gold-ink',
		['paper', 'surface'],
		MARK,
		'the edge of a gold fill: the choice diamond, a chosen step'
	],
	[
		'amber-line',
		['paper', 'surface'],
		MARK,
		'the mark of a split, an inaccessible name'"'"'s underline'
	],
	['thread-rest', ['paper'], MARK, 'a thread at rest'],
	['teal', ['paper'], MARK, 'a thread pointed at'],
	['coral', ['paper', 'surface'], MARK, 'the marks of suppose and contradiction'],
	['green', ['paper', 'surface'], MARK, 'a closing tick'],
	['violet', ['paper'], MARK, "a rewrite's mark and arrows"],
	['grey', ['paper', 'surface'], MARK, "automation's mark"],
	['ink-2', ['paper'], MARK, 'stage outlines, a dead thread'],
	['area-other', ['paper'], MARK, 'the tower\'s "other": quieter than an area, but seen', ['dark']]
];

describe('contrast', () => {
	for (const theme of ['light', 'dark'] as Theme[])
		for (const [tok, grounds, bar, what, only] of PAIRS) {
			if (only && !only.includes(theme)) continue;
			for (const g of grounds)
				it(`${theme}: ${tok} on ${g} reaches ${bar} (${what})`, () => {
					const r = ratio(token(`--${tok}`, theme), ground(g, theme));
					expect(Math.round(r * 100) / 100).toBeGreaterThanOrEqual(bar);
				});
		}

	it('reads every token it names', () => {
		for (const [tok, grounds] of PAIRS)
			for (const name of [tok, ...grounds.flatMap((g) => g.split(' on '))])
				expect(decls.has(`--${name}`), name).toBe(true);
	});
});
