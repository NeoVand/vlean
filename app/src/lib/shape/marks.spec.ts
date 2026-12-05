/**
 * A step drawn on the formula: the smallest pieces that differ between a box and the
 * box it came from, on Lean's pieces. Counted over the three pages of the trial.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type Term } from '#lib/derive/index.js';
import { subtermIndex } from '#lib/side/pieces.js';
import { changeOf, changesOf, TOO_MUCH } from './marks';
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
		expect(c).toEqual({ k: 'marked', going: [2], came: [2] });
	});

	it('marks nothing when the relation itself changed, or too much changed', () => {
		const terms: Term[] = [
			{ s: 0, e: 1, k: 'fvar' },
			{ s: 4, e: 5, k: 'fvar' }
		];
		expect(changeOf({ text: 'a ≤ b', terms }, { text: 'a < b', terms }).k).toBe('too much');
		// `x` to `y` in `x = 1`: more than TOO_MUCH of the formula is the change? 1 of 3, no
		const one = changeOf({ text: 'x = 1', terms }, { text: 'y = 1', terms });
		expect(one.k).toBe('marked');
		expect(TOO_MUCH).toBe(0.6);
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
