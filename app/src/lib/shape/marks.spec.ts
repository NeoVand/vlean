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
import { changeOf, changesOf, marksOf, thinned, TOO_MUCH, WHOLE } from './marks';
import { movesOf, type Moves } from './moves';
import type { Say } from '#lib/reading/sentences.js';

const text = (s: Say) => s.map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');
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

describe('at "Steps" a step that changes only a piece of the statement is drawn by its word alone', () => {
	const pages = [...PAGES, 'gallery/sensitivity', 'gallery/schroeder-bernstein'];
	const each = (
		fn: (all: Moves, thin: Moves, terms: (t: string) => Term[] | undefined) => void
	) => {
		for (const page of pages) {
			const data = load(page);
			const index = subtermIndex(data);
			const terms = (t: string) => index.get(t);
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				const all = movesOf(m, { checks: false });
				fn(all, thinned(all, terms), terms);
			}
		}
	};

	it('no goal box after a marked or unchanged step stays, unless it is the head of a part or a claim, or one of a split', () => {
		let dropped = 0;
		each((all, thin, terms) => {
			const kept = new Set(thin.rows.flatMap((r) => r.left.map((b) => b.id)));
			const under = new Map<string, number>();
			for (const r of all.rows)
				for (const b of r.left) if (b.from) under.set(b.from, (under.get(b.from) ?? 0) + 1);
			const left = new Map(all.rows.flatMap((r) => r.left.map((b) => [b.id, b] as const)));
			for (const c of changesOf(all, terms)) {
				const b = left.get(c.below);
				if (!b) continue; // a fact rewritten in place: on the left, always drawn
				const thin = b.kind === 'goal' && (c.change.k === 'marked' || c.change.k === 'same');
				const closed = all.rows.some((r) =>
					r.left.some((x) => x.kind === 'done' && x.from === b.id)
				);
				// (a statement drawn in other words than the one above: "a + b is even", opened)
				const drawn = (x: Say) =>
					x.flatMap((p) => (p.t === 'text' && /\p{L}/u.test(p.s) ? [p.s.trim()] : [])).join('|');
				const above = all.rows.flatMap((r) => r.left).find((x) => x.id === c.above);
				const head =
					!!b.label ||
					b.title.length > 0 ||
					under.get(c.above) !== 1 ||
					closed ||
					(!!above && drawn(above.say) !== drawn(b.say));
				expect(kept.has(b.id), b.id).toBe(!(thin && !head));
				if (thin && !head) dropped++;
			}
			// every row stays, with its step's word; only boxes go
			expect(thin.rows.map((r) => r.word)).toEqual(all.rows.map((r) => r.word));
			// every line goes from a box that is drawn
			for (const r of thin.rows)
				for (const b of r.left) if (b.from) expect(kept.has(b.from)).toBe(true);
		});
		expect(dropped).toBeGreaterThan(0);
	});

	it('the statement a closing step proves is drawn right above "Nothing left": Euclid’s `not_bddAbove_setOfPred_prime`, after `intro n`', () => {
		const data = load('gallery/infinitely-many-primes');
		const index = subtermIndex(data);
		const m = buildFile(data).find((x) => x.decl.name === 'Nat.not_bddAbove_setOfPred_prime')!;
		const thin = thinned(movesOf(m, { checks: false }), (t) => index.get(t));
		const left = thin.rows.flatMap((r) => r.left);
		const done = left.find((b) => b.kind === 'done')!;
		const above = left.find((b) => b.id === done.from)!;
		expect(text(above.say)).toBe('∃ y ∈ {p | Prime p}, n < y');
		// and it marks what changed since the box drawn above it
		expect(
			marksOf(thin, (t) => index.get(t))
				.get(above.id)
				?.some((s) => s.tag === 'came')
		).toBe(true);
	});

	it('a step that opens a statement drawn with a word for a definition is drawn with what it opened to: `use k + m` after "a + b is even"', () => {
		const data = load('learn/why-lean');
		const index = subtermIndex(data);
		const terms = (t: string) => index.get(t);
		const m = buildFile(data).find((x) => x.decl.name === 'Learn.even_add_even')!;
		const all = movesOf(m, { checks: false });
		const at = all.rows.find((r) => r.row?.lean === 'use k + m')!;
		const b = at.left[0];
		const above = all.rows.flatMap((r) => r.left).find((x) => x.id === b.from)!;
		expect(text(above.say)).toBe('a + b is even');
		expect(text(b.say)).toBe('a + b = k + m + (k + m)');
		// on Lean's pieces the step changes a piece (`a + b` stays, the equation came round it) …
		expect(changesOf(all, terms).find((c) => c.below === b.id)?.change.k).toBe('marked');
		// … but the page drew "is even" in words: what the step opened it to is drawn
		const thin = thinned(all, terms);
		expect(thin.rows.find((r) => r.at === at.at)!.left.map((x) => text(x.say))).toEqual([
			'a + b = k + m + (k + m)'
		]);
	});

	it('a box the same as the one above is not drawn either (none on the site today: made so here)', () => {
		const data = load('gallery/bertrand');
		const index = subtermIndex(data);
		const terms = (t: string) => index.get(t);
		const m = buildFile(data).find((x) => x.decl.name === 'Bertrand.real_main_inequality')!;
		const all = movesOf(m, { checks: false });
		const boxes = new Map(all.rows.flatMap((r) => r.left.map((b) => [b.id, b] as const)));
		// a goal box with one box under it, and that box a plain goal: the same statement twice
		const a = [...boxes.values()].find((b) => {
			const under = [...boxes.values()].filter((x) => x.from === b.id);
			return (
				b.kind === 'goal' &&
				under.length === 1 &&
				under[0].kind === 'goal' &&
				!under[0].label &&
				!under[0].title.length
			);
		})!;
		const b = [...boxes.values()].find((x) => x.from === a.id)!;
		b.say = a.say;
		expect(changesOf(all, terms).find((c) => c.below === b.id)?.change.k).toBe('same');
		const thin = thinned(all, terms);
		expect(thin.rows.some((r) => r.left.some((x) => x.id === b.id))).toBe(false);
	});

	it('the marks of a change added up over steps not drawn are held to the share: too much, and the box has none', () => {
		let held = 0;
		each((_all, thin, terms) => {
			const marks = marksOf(thin, terms);
			for (const c of changesOf(thin, terms))
				if (c.change.k === 'too much') {
					expect(marks.get(c.below)?.some((s) => s.tag === 'came') ?? false).toBe(false);
					held++;
				}
		});
		expect(held).toBeGreaterThan(0);
	});
});
