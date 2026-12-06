/**
 * How a proof moves (briefShape.md): the two lanes read from the model and
 * Lean's data, on the six proofs the trial is judged on.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import type { Say } from '#lib/reading/sentences.js';
import { readFile, readLead, readLeadKind } from '#lib/reading/read.js';
import type { Row } from '#lib/derive/index.js';
import { subtermIndex } from '#lib/side/pieces.js';
import { thinned } from './marks';
import { hasChain, hasInduction, isHypothesis, movesOf, movesWorth, repeats } from './moves';
import { columnOf } from './column';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const model = (file: string, name: string) => {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
	const m = buildFile(data).find((x) => x.decl.name === name);
	if (!m) throw new Error(`no ${name}`);
	return m;
};
const moves = (file: string, name: string) => movesOf(model(file, name));
const text = (s: Say) =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? `\`${p.s}\`` : p.s)).join('');

describe('how a proof moves', () => {
	it('le_three_steps: all backward, one thread on the right down to nothing left', () => {
		const m = moves('learn/known-and-left-to-prove', 'Learn.le_three_steps');
		expect(m.cols).toBe(1);
		expect(m.rows.map((r) => r.word)).toEqual([null, 'Take', 'By', 'By', 'Conclusion']);
		// the step column: the reading's lead, with the lemma when it fits
		expect(m.rows.map((r) => text(r.step))).toEqual([
			'',
			'Take',
			'By `Nat.le_add_right_of_le`',
			'By `Nat.le_trans`',
			'Conclusion'
		]);
		expect(
			m.rows.map((r) => r.left.map((b) => (b.kind === 'done' ? 'done' : text(b.say))))
		).toEqual([
			['∀ (a b c : ℕ), a ≤ b → b ≤ c → a ≤ c + 1'],
			['a ≤ c + 1'],
			['a ≤ c'],
			['b ≤ c'],
			['done']
		]);
		// each box joined to the one above
		const right = m.rows.flatMap((r) => r.left);
		right.slice(1).forEach((b, i) => expect(b.from).toBe(right[i].id));
		// the objects and facts at the row that makes them (`intro a b c hab hbc`), each line
		// to the step that names it
		expect(m.rows[1].known.map((k) => [k.kind, k.name])).toEqual([
			['object', 'a'],
			['object', 'b'],
			['object', 'c'],
			['fact', 'hab'],
			['fact', 'hbc']
		]);
		expect(m.rows[3].uses).toEqual([m.rows[1].known[3].id]);
		expect(m.rows[4].uses).toEqual([m.rows[1].known[4].id]);
		expect(m.gaps).toEqual([]);
	});

	it('Euclid: forward; the claim np starts on the right and crosses to the left where it closes', () => {
		const m = moves('gallery/infinitely-many-primes', 'Nat.exists_infinite_primes');
		expect(m.rows[1].known[0]).toMatchObject({ kind: 'object' });
		const claim = m.rows[4].left[0];
		expect(claim).toMatchObject({ kind: 'claim', col: 1, label: 'Claim', code: '' });
		expect(text(claim.say)).toBe('`np`: n ≤ p');
		// a fact or a claim: the kind's word alone, the name is on the box
		expect(m.rows.map((r) => text(r.step))).toEqual([
			'',
			'Define',
			'Fact',
			'Fact',
			'Claim',
			'Suppose',
			'Fact',
			'Fact',
			'Contradiction',
			'Choose'
		]);
		// after `fun h`, left to prove inside the claim is False
		expect(text(m.rows[5].left[0].say)).toBe('False');
		const closed = m.rows[8].left[0];
		expect(closed).toMatchObject({ kind: 'done', col: 1 });
		const np = m.rows[8].known.find((k) => k.name === 'np')!;
		expect(np.proved).toBe(closed.id);
		// the main thread is untouched by all of it, and ends at the conclusion
		expect(m.rows[9].left[0]).toMatchObject({ kind: 'done', col: 0, from: m.rows[0].left[0].id });
		expect(m.rows[9].uses).toContain(np.id);
		expect(m.gaps).toEqual([]);
	});

	it('Cantor: suppose, take from, contradiction', () => {
		const m = moves('gallery/cantor', 'Function.cantor_surjective');
		expect(m.rows.map((r) => r.left.map((b) => b.kind))).toEqual([
			['goal'],
			['goal'],
			[],
			['done']
		]);
		expect(text(m.rows[1].left[0].say)).toBe('False');
		// `obtain`'s witness, as Lean added it at that row, and its fact
		expect(m.rows[2].known.map((k) => [k.kind, k.name, text(k.say)])).toEqual([
			['object', 'a', ': α'],
			['fact', 'ha', ': f a = {a | ¬a ∈ f a}']
		]);
	});

	it('√2: a split into two directions, side by side, each named', () => {
		const m = moves('gallery/sqrt-two-irrational', 'irrational_sqrt_ratCast_iff_of_nonneg');
		const split = m.rows.find((r) => r.word === 'Cases')!;
		expect(split.left.map((b) => [b.col, text(b.title)])).toEqual([
			[0, 'First direction, left to right.'],
			[1, 'Second direction, right to left.']
		]);
		expect(m.rows.flatMap((r) => r.left).filter((b) => b.kind === 'done')).toHaveLength(2);
		// hq rewritten in place by `rintro ⟨q', rfl⟩`: a new box joined to the first
		const hq = m.rows.flatMap((r) => r.known).filter((k) => k.name === 'hq');
		expect(hq[1].from).toBe(hq[0].id);
	});

	it('a part Lean names only by a tag (`h₁.refine_1`) has no title: never the tag', () => {
		const m = moves('gallery/bertrand', 'centralBinom_le_of_no_bertrand_prime');
		const parts = m.rows.flatMap((r) => r.left).filter((b) => b.kind === 'goal');
		expect(parts.length).toBeGreaterThan(2);
		expect(parts.filter((b) => b.code || b.label)).toEqual([]);
		// a step Lean checks by itself: its lead, and the tactic it runs
		expect(text(m.rows.find((r) => r.kind === 'checks')!.step)).toBe('Lean simplifies (`dsimp`)');
	});

	it('a fact brought in again with the same statement is the same fact', () => {
		const m = moves('gallery/imo-1988-q6', 'Imo1988Q6.constant_descent_vieta_jumping');
		const boxes = m.rows.flatMap((r) => r.known);
		for (const k of boxes)
			if (k.from) {
				const prev = boxes.find((b) => b.id === k.from)!;
				expect(text(k.say)).not.toBe(text(prev.say));
			}
	});

	it('the start: facts in the order the statement gives them', () => {
		const m = moves('learn/why-lean', 'Learn.even_add_even');
		expect(m.rows[0].known.map((k) => k.name)).toEqual(['ha', 'hb']);
	});

	it('no picture for a proof with a calculation in it: no form for a chain yet', () => {
		for (const name of ['Learn.lt_by_calc', 'Learn.eq_by_calc', 'Learn.lt_add_one_chain']) {
			const m = model('learn/rewriting-and-calculating', name);
			expect(hasChain(m), name).toBe(true);
			// what it drew: the block's claim once per step, one under another
			expect(repeats(movesOf(m)), name).toBe(true);
			expect(movesWorth(m), name).toBe(false);
		}
		// a shelf proof with a calculation that had a picture before
		const fermat = model('gallery/fermat-little', 'FiniteField.pow_card_sub_one_eq_one');
		expect(hasChain(fermat)).toBe(true);
		expect(movesWorth(fermat)).toBe(false);
		// none of the trial proofs has one
		expect(hasChain(model('gallery/infinitely-many-primes', 'Nat.exists_infinite_primes'))).toBe(
			false
		);
	});

	it('no picture where it would draw the same box twice, one under the other', () => {
		// no calculation, no induction: the same box twice, one under the other in the same column
		const m = model('books/mil/sets-and-functions-sets', 'example@75');
		expect(hasChain(m) || hasInduction(m)).toBe(false);
		expect(repeats(movesOf(m))).toBe(true);
		expect(movesWorth(m)).toBe(false);
		// (four squares drew two "Nothing left" one under the other while an induction's cases
		// had no form: they are its two cases now, side by side)
		expect(repeats(moves('gallery/four-squares', 'Nat.sum_four_squares'))).toBe(false);
		for (const [file, name] of [
			['learn/known-and-left-to-prove', 'Learn.le_three_steps'],
			['gallery/infinitely-many-primes', 'Nat.exists_infinite_primes'],
			['gallery/sqrt-two-irrational', 'irrational_sqrt_ratCast_iff_of_nonneg'],
			['learn/why-lean', 'Learn.even_add_even']
		])
			expect(repeats(moves(file, name)), name).toBe(false);
	});

	it('an induction: its cases side by side, in the reading’s words; the hypothesis labelled; nothing left only where a case closes', () => {
		const data = asLeanFile(
			JSON.parse(readFileSync(resolve(DATA, 'learn/induction.json'), 'utf8'))
		);
		const ms = buildFile(data);
		readFile(data, ms, { file: 'learn-induction', foldHeader: true });
		const m = movesOf(ms.find((x) => x.decl.name === 'Learn.lt_two_pow')!);
		const ind = m.rows[1];
		expect(ind.kind).toBe('induction');
		// no "nothing left" at the induction: its two cases, side by side, from the goal above
		expect(ind.left.map((b) => b.kind)).toEqual(['goal', 'goal']);
		expect(ind.left.map((b) => b.col)).toEqual([0, 1]);
		expect(ind.left.map((b) => text(b.title))).toEqual(['Case 0.', 'Step from k to k + 1.']);
		expect(ind.left.map((b) => text(b.say))).toEqual(['0 < 2 ^ 0', 'k + 1 < 2 ^ (k + 1)']);
		expect(ind.left.every((b) => b.from === m.rows[0].left[0].id)).toBe(true);
		// the hypothesis, known from the induction on, and labelled
		expect(ind.known).toMatchObject([{ name: 'ih', hypothesis: true, proved: null }]);
		// nothing left where each case closes, in its own column
		const done = m.rows.flatMap((r) => r.left.filter((b) => b.kind === 'done').map((b) => b.col));
		expect(done).toEqual([0, 1]);
		expect(m.gaps).toEqual([]);
	});

	it('an induction hypothesis is the statement proved, for another value', () => {
		expect(isHypothesis('k < 2 ^ k', 'n < 2 ^ n')).toBe(true);
		expect(
			isHypothesis('map g (map f as) = map (g ∘ f) as', 'map g (map f as) = map (g ∘ f) as')
		).toBe(true);
		expect(isHypothesis('(∀ n ∈ s, Nat.Prime n) → p ∣ ∏ n ∈ s, n → p ∈ s', 'p ∈ s')).toBe(true);
		expect(isHypothesis('∀ m < n, 2 ≤ m → ∃ p, p ∣ m', '2 ≤ n → ∃ p, p ∣ n')).toBe(true);
		expect(isHypothesis('a ∉ s', 'p ∈ s')).toBe(false);
		expect(isHypothesis('k < 2 ^ n', 'n < 2 ^ n')).toBe(false);
	});

	it('drawn only where it is worth it', () => {
		// the start and two steps restate the reading: no picture
		for (const name of ['Learn.le_add_one_every', 'Learn.sq_le_sq_of_le'])
			expect(movesWorth(model('learn/known-and-left-to-prove', name))).toBe(false);
		expect(movesWorth(model('learn/why-lean', 'Learn.even_add_even'))).toBe(true);
		// a proof by induction: its form is drawn on the trial page, not yet on the reading's
		// (the sixteen such proofs are looked at before the gate is lifted)
		expect(hasInduction(model('learn/induction', 'Learn.lt_two_pow'))).toBe(true);
		expect(movesWorth(model('learn/induction', 'Learn.lt_two_pow'))).toBe(false);
		expect(movesWorth(model('learn/known-and-left-to-prove', 'Learn.le_three_steps'))).toBe(true);
		expect(movesWorth(model('gallery/infinitely-many-primes', 'Nat.exists_infinite_primes'))).toBe(
			true
		);
		expect(
			movesWorth(model('gallery/sqrt-two-irrational', 'irrational_sqrt_ratCast_iff_of_nonneg'))
		).toBe(true);
		expect(movesWorth(model('gallery/cantor', 'Function.cantor_surjective'))).toBe(true);
		// on a narrow page, at most two columns on the right
		const euclid = model('gallery/infinitely-many-primes', 'Nat.exists_infinite_primes');
		expect(movesWorth(euclid, { width: 390 })).toBe(true);
		expect(movesOf(euclid).cols).toBe(2);
		expect(movesWorth(euclid, { width: 1400 })).toBe(true);
		expect(movesWorth(model('gallery/bertrand', 'centralBinom_le_of_no_bertrand_prime'))).toBe(
			false
		);
		expect(
			movesWorth(model('gallery/imo-1988-q6', 'Imo1988Q6.constant_descent_vieta_jumping'))
		).toBe(false);
	});

	it('Bertrand and the IMO problem: every goal and fact found', () => {
		const b = moves('gallery/bertrand', 'centralBinom_le_of_no_bertrand_prime');
		expect(b.rows).toHaveLength(27);
		expect(b.gaps).toEqual([]);
		const imo = moves('gallery/imo-1988-q6', 'Imo1988Q6.constant_descent_vieta_jumping');
		expect(imo.rows.length).toBeGreaterThan(70);
		expect(imo.gaps).toEqual([]);
	});
});

describe('a fact Lean gives no name', () => {
	/** Every file of the site's data: the shelf, the tutorial, the books, the benchmarks. */
	const files = (dir: string): string[] =>
		readdirSync(resolve(DATA, dir), { withFileTypes: true }).flatMap((e) =>
			e.isDirectory()
				? files(`${dir}${e.name}/`)
				: e.name.endsWith('.json') && e.name !== 'index.json'
					? [`${dir}${e.name.slice(0, -5)}`]
					: []
		);
	it('no card of any picture is named by a name Lean made up (`h✝`): it says it has none', () => {
		const bad: string[] = [];
		let cards = 0;
		for (const file of files('')) {
			const raw = JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')) as {
				declarations?: unknown;
			};
			if (!raw.declarations) continue;
			for (const m of buildFile(asLeanFile(raw))) {
				let pic;
				try {
					pic = movesOf(m);
				} catch {
					continue;
				}
				for (const r of pic.rows)
					for (const b of [...r.left, ...r.known]) {
						cards++;
						// its name, and every name in its words (a statement may hold an object Lean
						// named, `n✝ + 1`: the formula marks it so, with its card)
						const says = 'name' in b ? [b.say] : [b.title, b.say];
						const names = [
							'name' in b ? b.name : b.code,
							...says.flat().flatMap((p) => (p.t === 'code' ? [p.s] : []))
						];
						if (names.some((n) => /[✝†]/u.test(n)))
							bad.push(`${file} ${m.decl.name}: ${names.join(' ')} ${says.map(text).join(' ')}`);
					}
			}
		}
		expect(cards).toBeGreaterThan(1000);
		expect(bad).toEqual([]);
		// (it walks every proof of every data file and claims nothing of speed: its time-out is
		// its work's, not the 5 s default, which a loaded machine passes)
	}, 60_000);

	it('a step’s words are whole: never "By" alone, a comma at the end, "The step", or a fact in the tactic’s brackets', () => {
		const bad: string[] = [];
		let steps = 0;
		for (const file of files('')) {
			const raw = JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')) as {
				declarations?: unknown;
			};
			if (!raw.declarations) continue;
			for (const m of buildFile(asLeanFile(raw))) {
				let pic;
				try {
					pic = movesOf(m);
				} catch {
					continue;
				}
				for (const r of pic.rows.slice(1)) {
					steps++;
					const t = text(r.step);
					const tactic = /^[a-z_][\w'?!]*/u.exec(r.row?.lean.trim() ?? '')?.[0];
					const bracket = /\(`([^`]*)`\)$/u.exec(t)?.[1];
					if (
						t === 'By' ||
						/[,;:]$/u.test(t) ||
						/^The step/u.test(t) ||
						(bracket !== undefined && bracket !== tactic)
					)
						bad.push(`${file} ${m.decl.name}: "${t}" for ${r.row?.lean.split('\n')[0]}`);
				}
			}
		}
		expect(steps).toBeGreaterThan(1000);
		expect(bad).toEqual([]);
	}, 60_000);

	it('a part is titled by the reading’s words for it, or not at all: never Lean’s tag, never a bare "Part."', () => {
		const bad: string[] = [];
		let parts = 0;
		let worded = 0;
		for (const file of files('')) {
			const raw = JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')) as {
				declarations?: unknown;
			};
			if (!raw.declarations) continue;
			const data = asLeanFile(raw);
			const ms = buildFile(data);
			readFile(data, ms, { file, foldHeader: true });
			for (const m of ms) {
				let pic;
				try {
					pic = movesOf(m);
				} catch {
					continue;
				}
				for (const r of pic.rows) {
					// a split's parts: the goals of one row that come from the same box
					const groups = new Map<string, typeof r.left>();
					for (const b of r.left)
						if (b.kind === 'goal' && b.from) groups.set(b.from, [...(groups.get(b.from) ?? []), b]);
					for (const ps of groups.values()) {
						if (ps.length < 2) continue;
						for (const b of ps) {
							parts++;
							if (b.title.length) worded++;
							const t = `${b.label} ${b.code} ${text(b.title)}`.trim();
							if (b.code || b.label || /^Part\.?$/u.test(t) || /^In each of/u.test(t))
								bad.push(`${file} ${m.decl.name}: ${t}`);
						}
					}
				}
			}
		}
		expect(parts).toBeGreaterThan(100);
		expect(worded).toBeGreaterThan(50);
		expect(bad).toEqual([]);
	}, 60_000);

	it('the reading’s words for the parts of a split: IMO 1988, line 102', () => {
		const data = asLeanFile(
			JSON.parse(readFileSync(resolve(DATA, 'gallery/imo-1988-q6.json'), 'utf8'))
		);
		const ms = buildFile(data);
		readFile(data, ms, { file: 'imo-1988-q6' });
		const m = ms.find((x) => x.decl.name === 'Imo1988Q6.constant_descent_vieta_jumping')!;
		const row = movesOf(m).rows.find((r) => r.row?.range?.[0] === 102)!;
		expect(row.left.filter((b) => b.kind === 'goal').map((b) => text(b.title))).toEqual([
			'First case.',
			'Second case.',
			'Third case.',
			'',
			''
		]);
	}, 60_000);
});

describe('a term proof threads by Lean’s own tree', () => {
	const files = (dir: string): string[] =>
		readdirSync(resolve(DATA, dir), { withFileTypes: true }).flatMap((e) =>
			e.isDirectory()
				? files(`${dir}${e.name}/`)
				: e.name.endsWith('.json') && e.name !== 'index.json'
					? [`${dir}${e.name.slice(0, -5)}`]
					: []
		);
	/**
	 * A term row's box (what is left after a `fun`, or "Nothing left") joins the box of the
	 * nearest term above it in Lean's record that drew one, or the box its thread began with:
	 * never a box of a row that is no ancestor of it in Lean's tree (another arm of a `match`).
	 */
	const check = (m: ReturnType<typeof buildFile>[number], bad: string[]) => {
		const terms = new Map(m.data.termSteps.map((t) => [t.id, t]));
		const pic = movesOf(m);
		const rowOfBox = new Map(pic.rows.flatMap((r) => r.left.map((b) => [b.id, r] as const)));
		const kindOf = new Map(pic.rows.flatMap((r) => r.left.map((b) => [b.id, b.kind] as const)));
		let n = 0;
		for (const r of pic.rows) {
			if (r.row?.origin !== 'term' || r.row.stepId === undefined) continue;
			const above = new Set<number>();
			for (
				let p = terms.get(r.row.stepId)?.parentId ?? null;
				p !== null;
				p = terms.get(p)?.parentId ?? null
			)
				above.add(p);
			for (const b of r.left) {
				if (b.kind !== 'goal' && b.kind !== 'done') continue;
				if (!b.from) continue;
				n++;
				const at = rowOfBox.get(b.from);
				const begins = kindOf.get(b.from) === 'claim' || at?.at === -1;
				const own = at?.row?.stepId;
				if (!begins && !(own !== undefined && (above.has(own) || at === r)))
					bad.push(
						`${m.decl.name} line ${r.row.range?.[0]}: ${b.id} from ${b.from} (line ${at?.row?.range?.[0]})`
					);
			}
		}
		return n;
	};
	it('Sensitivity’s `e`, line 185 (`| Nat.succ _ => fun x => …`)', () => {
		const m = model('gallery/sensitivity', 'Sensitivity.e');
		const bad: string[] = [];
		expect(check(m, bad)).toBeGreaterThan(0);
		expect(bad).toEqual([]);
	});
	it('every term proof of the site', () => {
		const bad: string[] = [];
		let n = 0;
		for (const file of files('')) {
			const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
			for (const m of buildFile(data)) n += check(m, bad);
		}
		expect(n).toBeGreaterThan(50);
		expect(bad).toEqual([]);
	}, 60_000);
});

describe('a small check inside a term is no row of its own (`checks: false`)', () => {
	const files = (dir: string): string[] =>
		readdirSync(resolve(DATA, dir), { withFileTypes: true }).flatMap((e) =>
			e.isDirectory()
				? files(`${dir}${e.name}/`)
				: e.name.endsWith('.json') && e.name !== 'index.json'
					? [`${dir}${e.name.slice(0, -5)}`]
					: []
		);
	it('Bertrand, line 98: `refine div_nonneg (log_nonneg (by norm_num1)) (by norm_num1)`', () => {
		const m = model('gallery/bertrand', 'Bertrand.real_main_inequality');
		const all = movesOf(m);
		const some = movesOf(m, { checks: false });
		const at98 = (p: typeof all) => p.rows.filter((r) => r.row?.range?.[0] === 98);
		// with every check: the `refine` and its two `norm_num1`
		expect(at98(all).length).toBe(3);
		// without: the `refine` alone, which says it holds two checks
		expect(at98(some).map((r) => [r.row?.kind, r.checks])).toEqual([
			['Lean.Parser.Tactic.refine', 2]
		]);
		expect(at98(some)[0].left.map((b) => b.kind)).toEqual(['done']);
		expect(['t282', 't287'].filter((id) => some.folded.has(id))).toEqual(['t282', 't287']);
		expect(some.gaps).toEqual(all.gaps);
	});
	it('the site: each check folds into a row the picture has, and no gap is new', () => {
		let folded = 0;
		let held = 0;
		let steps = 0;
		const bad: string[] = [];
		for (const file of files('gallery/')) {
			const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				const all = movesOf(m);
				const some = movesOf(m, { checks: false });
				if (some.gaps.length !== all.gaps.length) bad.push(`${m.decl.name}: gaps`);
				const rows = new Set(some.rows.map((r) => r.row?.id));
				for (const id of some.folded) if (rows.has(id)) bad.push(`${m.decl.name}: ${id} drawn`);
				folded += all.rows.length - some.rows.length;
				const c = some.rows.filter((r) => r.checks);
				steps += c.length;
				held += c.reduce((n, r) => n + (r.checks ?? 0), 0);
			}
		}
		expect(bad).toEqual([]);
		// 39 rows go: 36 checks counted at 25 steps (the other three are rows inside a check)
		expect([folded, held, steps]).toEqual([39, 36, 25]);
	}, 60_000);
});

describe('a box no line touches is quiet', () => {
	it('Bertrand, line 101: x1 and x2 are quiet, h1 … h4 are used', () => {
		const m = moves('gallery/bertrand', 'Bertrand.real_main_inequality');
		const r = m.rows.find((x) => x.row?.range?.[0] === 101)!;
		expect(r.known.map((k) => [k.name, !!k.quiet])).toEqual([
			['x1', true],
			['x2', true],
			['h1', false],
			['h2', false],
			['h0', false],
			['h3', false],
			['h4', false]
		]);
	});
	it('no box with a line is quiet, on the whole site', () => {
		const bad: string[] = [];
		for (const f of readdirSync(resolve(DATA, 'gallery')).filter(
			(x) => x.endsWith('.json') && x !== 'index.json'
		)) {
			const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, 'gallery', f), 'utf8')));
			for (const md of buildFile(data)) {
				if (md.decl.isProof !== true) continue;
				const p = movesOf(md);
				const used = new Set(p.rows.flatMap((r) => r.uses));
				for (const r of p.rows)
					for (const k of r.known)
						if (k.quiet && (used.has(k.id) || k.proved || k.from))
							bad.push(`${md.decl.name}: ${k.name}`);
			}
		}
		expect(bad).toEqual([]);
	}, 60_000);
});

describe('what a step supposes, and what a link of a calculation proves', () => {
	it('Bertrand 100 to 103: `suffices` leaves the ∃ to prove, supposes it inside the claim, and proves nothing at the claim’s end', () => {
		const m = moves('gallery/bertrand', 'Bertrand.real_main_inequality');
		const line = (n: number) => m.rows.filter((r) => r.row?.range?.[0] === n);
		const exists = '∃ x1 x2, 0.5 < x1 ∧ x1 < x2 ∧ x2 ≤ x ∧ 0 ≤ f x1 ∧ f x2 ≤ 0';
		const [suff] = line(100);
		// what is left after it: the ∃; beside it, the claim it opens, with no name
		expect(suff.left.map((b) => [b.kind, text(b.say)])).toEqual([
			['goal', exists],
			['claim', 'f x ≤ 0']
		]);
		// inside the claim the ∃ is known, supposed: not proved
		const k = suff.known.find((b) => b.lean?.type === exists)!;
		expect(k.supposed).toBe(true);
		expect(k.proved).toBeNull();
		// at the claim's end nothing becomes known
		expect(line(102).flatMap((r) => r.known)).toEqual([]);
		expect(m.rows.flatMap((r) => r.known).filter((b) => b.lean?.type === exists)).toEqual([k]);
		// from line 103 the ∃ is what is worked on
		const goal = suff.left[0];
		expect(line(103)[0].left.every((b) => b.from === goal.id)).toBe(true);
	});

	it('MIL’s my_lemma4: each link of the `calc` is a claim of its own relation, not of the whole chain', () => {
		const m = moves('books/mil/logic-implication-and-universal-quantifier', 'C03S01.my_lemma4');
		const calc = m.rows.find((r) => r.row?.lean.startsWith('calc'))!;
		expect(calc.left.filter((b) => b.kind === 'claim').map((b) => text(b.say))).toEqual([
			'|x * y| = |x| * |y|',
			'|x| * |y| ≤ |x| * ε',
			'|x| * ε < 1 * ε',
			'1 * ε = ε'
		]);
	});

	it('Schröder–Bernstein: the variable of `fun s t hst ↦ by …`, folded into its step, is not drawn', () => {
		const m = movesOf(
			model('gallery/schroeder-bernstein', 'Function.Embedding.schroeder_bernstein_of_rel'),
			{
				checks: false
			}
		);
		expect(m.rows.flatMap((r) => r.known).some((b) => b.lean?.name === 'hst')).toBe(false);
	});
});

describe('a fact rewritten in place is replaced', () => {
	const files = (dir: string): string[] =>
		readdirSync(resolve(DATA, dir), { withFileTypes: true }).flatMap((e) =>
			e.isDirectory()
				? files(`${dir}${e.name}/`)
				: e.name.endsWith('.json') && e.name !== 'index.json'
					? [`${dir}${e.name.slice(0, -5)}`]
					: []
		);
	it('every box another replaces says so, and no other', () => {
		let seen = 0;
		for (const file of files('gallery/')) {
			const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
			for (const m of buildFile(data)) {
				if (m.decl.isProof !== true) continue;
				const known = movesOf(m).rows.flatMap((r) => r.known);
				const from = new Set(known.flatMap((k) => (k.from ? [k.from] : [])));
				for (const k of known) expect(!!k.replaced, k.id).toBe(from.has(k.id));
				seen += from.size;
			}
		}
		expect(seen).toBeGreaterThan(0);
	});
});

describe('an object a step takes is known from that step', () => {
	it('`intro n` in Euclid’s `not_bddAbove_setOfPred_prime`: n : ℕ stands at its row', () => {
		const m = moves('gallery/infinitely-many-primes', 'Nat.not_bddAbove_setOfPred_prime');
		const r = m.rows.find((x) => x.row?.lean === 'intro n')!;
		expect(r.known.map((k) => [k.kind, k.name, text(k.say)])).toEqual([['object', 'n', ': ℕ']]);
	});
	it('a definition’s sentence stands for its object: `let p := minFac (n ! + 1)` has no second box', () => {
		const m = moves('gallery/infinitely-many-primes', 'Nat.exists_infinite_primes');
		const r = m.rows.find((x) => x.row?.lean.startsWith('let p'))!;
		expect(r.known).toHaveLength(1);
		expect(r.known[0].lean).toBeUndefined();
	});
});

describe('a part of a split stands beside the Lean that takes it up', () => {
	const place = (m: ReturnType<typeof movesOf>) => {
		const c = columnOf(m);
		return m.rows.map((r) => ({
			line: r.row?.range?.[0],
			boxes: (c.place.get(r.at) ?? []).map((b) => (b.kind === 'done' ? 'done' : text(b.say))),
			waiting: c.waiting.get(r.at) ?? 0
		}));
	};
	it('MIL: `apply le_trans` waits two parts; each stands at its bullet, as Lean has it there', () => {
		const rows = place(moves('books/mil/basics-using-theorems-and-lemmas', 'example@22'));
		const split = rows.find((r) => r.line === 23)!;
		// the part no row works on (the middle value, `?b : ℝ`) stays where it was made
		expect(split.waiting).toBe(2);
		expect(rows.find((r) => r.line === 24)!.boxes[0]).toBe('x ≤ ?b');
		// by line 25 `apply h₀` has filled ?b with y: Lean's later record of the goal
		expect(rows.find((r) => r.line === 25)!.boxes[0]).toBe('y ≤ z');
	});
	it('Bertrand 97 to 99: the split keeps its word, and each part is on its bullet’s row', () => {
		const data = asLeanFile(
			JSON.parse(readFileSync(resolve(DATA, 'gallery/bertrand.json'), 'utf8'))
		);
		const m = buildFile(data).find((x) => x.decl.name === 'Bertrand.real_main_inequality')!;
		const rows = place(movesOf(m, { checks: false }));
		expect(rows.find((r) => r.line === 97)!.waiting).toBe(2);
		expect(rows.find((r) => r.line === 98)!.boxes).toEqual(['0 ≤ log 4 / 3', 'done']);
		expect(rows.find((r) => r.line === 99)!.boxes[0]).toMatch(/^ConvexOn ℝ \(Set.Ioi 0.5\)/u);
	});
});

describe('a part’s box is titled as the reading leads the part', () => {
	const files = (dir: string): string[] =>
		readdirSync(resolve(DATA, dir), { withFileTypes: true }).flatMap((e) =>
			e.isDirectory()
				? files(`${dir}${e.name}/`)
				: e.name.endsWith('.json') && e.name !== 'index.json'
					? [`${dir}${e.name.slice(0, -5)}`]
					: []
		);
	it('over every data file, at "Steps": the title of every part a Lean line takes up is the reading’s lead for that part, word for word', () => {
		const bad: string[] = [];
		let parts = 0;
		for (const file of files('')) {
			const raw = JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')) as {
				declarations?: unknown;
			};
			if (!raw.declarations) continue;
			const data = asLeanFile(raw);
			const ms = buildFile(data);
			readFile(data, ms, { file, foldHeader: true });
			const index = subtermIndex(data);
			for (const m of ms) {
				if (m.decl.isProof !== true) continue;
				const mv = thinned(movesOf(m, { checks: false }), (t) => index.get(t));
				const c = columnOf(mv);
				const up = (x: Row) => (x.parentId ? m.byId.get(x.parentId) : undefined);
				for (const r of mv.rows) {
					// a split's parts: two or more goals from one box, drawn away from the split's row
					const from = new Map<string, number>();
					for (const b of r.left)
						if (b.kind === 'goal' && b.from) from.set(b.from, (from.get(b.from) ?? 0) + 1);
					for (const b of r.left) {
						if (b.kind !== 'goal' || !b.from || from.get(b.from)! < 2) continue;
						const t = mv.rows.find((x) => x.at !== r.at && c.place.get(x.at)?.includes(b));
						if (!t?.row || !r.row) continue;
						parts++;
						// the reading's lead for the part: the outermost row it leads as a part, from the
						// line that takes it up out to (not into) the rows around the split
						const over = new Set<string>();
						for (let y: Row | undefined = r.row; y; y = up(y)) over.add(y.id);
						let lead: Say = [];
						for (let y: Row | undefined = t.row; y && !over.has(y.id); y = up(y)) {
							const k = readLeadKind(y);
							if (k === 'part' || k === 'side') lead = readLead(y) ?? [];
						}
						if (text(b.title).trim() !== text(lead).trim())
							bad.push(
								`${file} ${m.decl.name} ${t.row.range?.[0]}: "${text(b.title)}", read "${text(lead)}"`
							);
					}
				}
			}
		}
		expect(parts).toBeGreaterThan(400);
		expect(bad).toEqual([]);
		// (every proof of every data file, read and drawn: a time-out for that work, not for speed)
	}, 120_000);
	it('Bertrand 97 to 99: the parts of a counted part are numbered under it, in the picture as in the sentences', () => {
		const data = asLeanFile(
			JSON.parse(readFileSync(resolve(DATA, 'gallery/bertrand.json'), 'utf8'))
		);
		const ms = buildFile(data);
		readFile(data, ms, { file: 'gallery/bertrand', foldHeader: true });
		const m = ms.find((x) => x.decl.name === 'Bertrand.real_main_inequality')!;
		const mv = movesOf(m, { checks: false });
		const c = columnOf(mv);
		const at = (line: number) =>
			mv.rows
				.filter((r) => r.row?.range?.[0] === line)
				.flatMap((r) => c.place.get(r.at) ?? [])
				.flatMap((b) => (b.kind === 'goal' && b.title.length ? [text(b.title)] : []));
		expect(at(98)).toEqual(['Part 2.1.']);
		expect(at(99)).toEqual(['Part 2.2.']);
	});
	it('a claim Lean opens with `have h : …` and no proof after it: its part says "The proof of `h`."', () => {
		const data = asLeanFile(
			JSON.parse(
				readFileSync(resolve(DATA, 'books/mil/basics-using-theorems-and-lemmas.json'), 'utf8')
			)
		);
		const ms = buildFile(data);
		readFile(data, ms, { file: 'books/mil/basics-using-theorems-and-lemmas', foldHeader: true });
		const m = ms.find((x) => x.decl.name === 'example@105')!;
		const mv = movesOf(m, { checks: false });
		const c = columnOf(mv);
		const row = mv.rows.find((r) => r.row?.range?.[0] === 107)!;
		expect(text(c.place.get(row.at)![0].title)).toBe('The proof of `h`.');
	});
});
