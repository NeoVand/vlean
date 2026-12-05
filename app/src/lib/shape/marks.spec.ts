/**
 * A step drawn on the formula: the smallest pieces that differ between a box and the
 * box it came from, on Lean's pieces. Counted over the three pages of the trial.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type Term } from '#lib/derive/index.js';
import { subtermIndex } from '#lib/side/pieces.js';
import { layout, pieceTree } from '#lib/derive/pieces.js';
import { mathHtml } from '#lib/ui/mathml.js';
import { termsOf } from '#lib/ui/termsof.js';
import { changeOf, changesOf, marksOf, TOO_MUCH, WHOLE } from './marks';
import { movesOf } from './moves';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const load = (file: string) =>
	asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));

const PAGES = ['gallery/infinitely-many-primes', 'gallery/sqrt-two-irrational', 'gallery/bertrand'];

describe('the change between a box and the one above it', () => {
	it('marks the smallest pieces that differ, on the pieces and not the text', () => {
		// `a + b ≤ c` to `a + d ≤ c`: only `b` and `d`
		const t = (text: string, terms: Term[]) => ({ text, terms });
		const c = changeOf(
			t('a + b ≤ c', [
				{ s: 0, e: 5, k: 'sub', head: 'HAdd.hAdd' },
				{ s: 0, e: 1, k: 'fvar' },
				{ s: 4, e: 5, k: 'fvar' },
				{ s: 8, e: 9, k: 'fvar' }
			]),
			t('a + d ≤ c', [
				{ s: 0, e: 5, k: 'sub', head: 'HAdd.hAdd' },
				{ s: 0, e: 1, k: 'fvar' },
				{ s: 4, e: 5, k: 'fvar' },
				{ s: 8, e: 9, k: 'fvar' }
			])
		);
		expect(c).toEqual({ k: 'marked', going: [{ p: 2, keep: [] }], came: [{ p: 2, keep: [] }] });
	});

	it('marks nothing when the relation itself changed, or too much changed', () => {
		const terms: Term[] = [
			{ s: 0, e: 1, k: 'fvar' },
			{ s: 4, e: 5, k: 'fvar' }
		];
		// the relation changed and both sides stayed: the formula's frame is the change, the sides kept
		expect(changeOf({ text: 'a ≤ b', terms }, { text: 'a < b', terms })).toEqual({
			k: 'marked',
			going: [{ p: WHOLE, keep: [0, 1] }],
			came: [{ p: WHOLE, keep: [0, 1] }]
		});
		// the relation changed and a side too: the top
		expect(changeOf({ text: 'a ≤ b', terms }, { text: 'a < c', terms }).k).toBe('too much');
		// `x` to `y` in `x = 1`: more than TOO_MUCH of the formula is the change? 1 of 3, no
		const one = changeOf({ text: 'x = 1', terms }, { text: 'y = 1', terms });
		expect(one.k).toBe('marked');
		expect(TOO_MUCH).toBe(0.6);
	});

	it('sees a wrapper: the cast round an old piece came, the old piece did not', () => {
		const above = {
			text: 'n ≤ m',
			terms: [
				{ s: 0, e: 1, k: 'fvar' },
				{ s: 4, e: 5, k: 'fvar' }
			] as Term[]
		};
		const below = {
			text: '↑n ≤ m',
			terms: [
				{ s: 0, e: 2, k: 'sub', head: 'Nat.cast' },
				{ s: 1, e: 2, k: 'fvar' },
				{ s: 5, e: 6, k: 'fvar' }
			] as Term[]
		};
		expect(changeOf(above, below)).toEqual({ k: 'marked', going: [], came: [{ p: 0, keep: [1] }] });
	});

	it('counts the boxes over the three pages', { timeout: 60_000 }, () => {
		const counts: Record<string, Record<string, unknown>> = {};
		for (const page of PAGES) {
			const data = load(page);
			const index = subtermIndex(data);
			const c: Record<string, unknown> & Record<'marked' | 'too much' | 'cannot' | 'same', number> =
				{ marked: 0, 'too much': 0, cannot: 0, same: 0 };
			const why: Record<string, number> = {};
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				let moves;
				try {
					moves = movesOf(m);
				} catch {
					continue;
				}
				for (const x of changesOf(moves, (t) => index.get(t))) {
					c[x.change.k]++;
					if (x.change.k === 'too much' || x.change.k === 'cannot')
						why[x.change.why] = (why[x.change.why] ?? 0) + 1;
				}
				c.why = why;
			}
			counts[page] = c;
		}
		console.log(JSON.stringify(counts, null, 1));
		const all = Object.values(counts).reduce((s, c) => s + (c.marked as number), 0);
		expect(all).toBeGreaterThan(0);
	});
});

describe('a mark takes no room', () => {
	it('draws every marked formula of the three pages as it is drawn unmarked, but for the marks; never from inside a word', () => {
		const strip = (html: string) =>
			html
				.replace(/<mrow class="tint"[^>]*>/gu, '<mrow>')
				.replace(/ data-how="[^"]*"/gu, '')
				.replace(/ class="pc tint"/gu, ' class="pc"')
				// a run of marked siblings is one row: what it holds is as it was
				.replace(/<\/?mrow>/gu, '');
		let seen = 0;
		for (const page of PAGES) {
			const data = load(page);
			const index = subtermIndex(data);
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				let moves;
				try {
					moves = movesOf(m);
				} catch {
					continue;
				}
				const marks = marksOf(moves, (t) => index.get(t));
				for (const r of moves.rows)
					for (const b of [...r.known, ...r.left]) {
						const spans = marks.get(b.id);
						if (!spans || b.kind === 'done') continue;
						const p = b.say.find((x) => x.t === 'math');
						if (p?.t !== 'math') continue;
						const terms = p.f.terms ?? termsOf(p.f.text, (t) => index.get(t))!;
						// a mark never begins or ends inside a word
						const cps = Array.from(p.f.text);
						const word = (c: string | undefined) => !!c && /[\p{L}\p{N}_'.]/u.test(c);
						for (const sp of spans)
							for (const at of [sp.s, sp.e])
								expect(word(cps[at - 1]) && word(cps[at]), `${p.f.text} at ${at}`).toBe(false);
						const plain = layout(pieceTree(p.f.text, terms));
						const marked = layout(pieceTree(p.f.text, terms, spans));
						if (!plain || !marked) continue;
						expect(strip(mathHtml(marked)), p.f.text).toBe(strip(mathHtml(plain)));
						seen++;
					}
			}
		}
		expect(seen).toBeGreaterThan(10);
	});
});
