/**
 * Phase J acceptance cases, on the derivations: `calc` as a block of rows,
 * term-mode proofs read as proofs (no rows for objects, "Obtain", a lemma
 * applied to a lemma read from the inside out), Lean's own words on a step,
 * and labels shortened at piece boundaries. The expected texts are Lean's, as
 * the data prints them.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Chain } from './chain';
import { allRows } from './folding';
import {
	asLeanFile,
	buildFile,
	firstParagraph,
	initialOpen,
	shorten,
	tacticWords,
	tacticsByMove,
	type ProofModel,
	type Row
} from './index';

const DATA = resolve(import.meta.dirname, '../../../static/data');

function model(file: string, test: (m: ProofModel) => boolean): ProofModel | null {
	const path = resolve(DATA, `${file}.json`);
	if (!existsSync(path)) return null;
	const data = asLeanFile(JSON.parse(readFileSync(path, 'utf8')));
	return buildFile(data).find(test) ?? null;
}
const named = (file: string, name: string) => model(file, (m) => m.decl.name === name);
const at = (file: string, line: number) =>
	model(file, (m) => m.decl.range[0] <= line && m.decl.range[3] >= line);
/** The calc block starting on a line. */
const calcAt = (m: ProofModel, line: number) =>
	allRows(m).find((r) => r.calc && r.range?.[0] === line) as Row;
const signs = (r: Row) => r.children.map((c) => c.link?.sign?.text ?? null);
const lineTexts = (c: Chain) => c.lines.map((l) => l.f.text);

describe('calc: a block of rows in the chain’s alignment', () => {
	const gauss = named('gallery/gauss-sum', 'Finset.sum_range_id_mul_two');
	it.skipIf(!gauss)('Gauss: four links, the first expression alone, rewrites with chains', () => {
		const m = gauss!;
		expect(m.rows).toHaveLength(1);
		const c = m.rows[0];
		expect(c.move).toBe('chain');
		expect(c.calc?.links).toBe(4);
		expect(c.calc?.proves.text).toBe('(∑ i ∈ range n, i) * 2 = n * (n - 1)');
		// proves and expected print the same: no "accepted by Lean as"
		expect(c.calc?.expected).toBeUndefined();
		expect(c.phrase.map((s) => (s.k === 'expr' ? s.f.text : s.s))).toEqual([
			'Chain',
			'(∑ i ∈ range n, i) * 2 = n * (n - 1)',
			'4\u00a0links' // was '4 links': a count keeps its noun (defect 78)
		]);
		expect(signs(c)).toEqual(['=', '=', '=', '=']);
		const [l1, l2, l3, l4] = c.children;
		expect(l1.link?.lhs?.text).toBe('(∑ i ∈ range n, i) * 2');
		expect(l1.link?.rhs.text).toBe('∑ i ∈ range n, i + ∑ i ∈ range n, (n - 1 - i)');
		expect(l4.link?.rhs.text).toBe('n * (n - 1)');
		// the first and last are rewrites with chains
		expect([l1.move, l1.rewrites, l1.chains?.[0].source]).toEqual(['rewrite', 2, 'rw']);
		expect([l4.move, l4.rewrites, l4.chains?.[0].source]).toEqual(['rewrite', 3, 'rw']);
		// the third: a lemma under a function, read from the inside out; no rows for the function
		expect(l3.children).toHaveLength(0);
		expect(l3.chains?.[0].source).toBe('nested');
		// a whole-proof calc is open when the page opens; its links' blocks are not
		expect(initialOpen(m).has(c.id)).toBe(true);
		// a link covers the step as written; its Lean is the relation and the justification
		expect(l2.lean).toBe('_ = ∑ i ∈ range n, (i + (n - 1 - i)) := sum_add_distrib.symm');
		// selecting a link: what it has to show is its relation, typed
		expect(l2.target?.text).toBe(
			'∑ i ∈ range n, i + ∑ i ∈ range n, (n - 1 - i) = ∑ i ∈ range n, (i + (n - 1 - i))'
		);
		expect(l2.target?.terms?.length).toBeGreaterThan(0);
	});

	it.skipIf(!gauss)('Gauss, third link: sum_congr over rfl and a function', () => {
		const l3 = gauss!.rows[0].children[2];
		const c = l3.chains![0];
		const last = c.lines[c.lines.length - 1];
		expect(last.f.text).toBe('∑ i ∈ range n, (i + (n - 1 - i)) = ∑ x ∈ range n, (n - 1)');
		expect(last.via?.lemma?.full).toBe('Finset.sum_congr');
		const [rfl, fun] = last.sub!;
		expect(lineTexts(rfl)).toEqual(['range n = range n']);
		expect(rfl.lines[0].from?.lemma?.full).toBe('rfl');
		// the function's own chain, under the binders the anatomy gives
		const body = fun.lines[0].sub![0];
		expect(body.binders).toEqual({
			objects: ['x✝'],
			props: [{ name: 'hi', prop: 'x✝ ∈ range n' }]
		});
		expect(lineTexts(body)).toEqual(['x✝ < n', 'x✝ ≤ n - 1', 'x✝ + (n - 1 - x✝) = n - 1']);
		// a node Lean's text does not name is a first line, from its printed term
		expect(body.lines[0].from).toMatchObject({ text: 'mem_range.mp hi', code: true });
		// round 5 data: `expected` is beta-reduced before it is compared with `prop`; it now
		// equals it, so there is no "accepted by Lean as" line (it read
		// `∀ x ∈ range n, (fun i => i + (n - 1 - i)) x = (fun x => n - 1) x` before)
		expect(lineTexts(fun)).toEqual(['∀ x ∈ range n, x + (n - 1 - x) = n - 1']);
		expect(fun.reasons).toEqual([]);
		expect(l3.from?.map((x) => x.text)).toEqual(['∀ x ∈ range n, x + (n - 1 - x) = n - 1']);
	});

	const sens = at('gallery/sensitivity', 428);
	it.skipIf(!sens)('Sensitivity line 428: 11 links, = and ≤ mixed, a side set aside', () => {
		const c = calcAt(sens!, 427);
		expect(c.calc?.links).toBe(11);
		expect(signs(c)).toEqual(['=', '=', '=', '=', '≤', '=', '=', '≤', '=', '=', '≤']);
		expect(Math.max(...c.children.map((l) => Array.from(l.link!.relation.text).length))).toBe(146);
		// the fifth link's right side is recorded from its bound variable (`p`); the pieces give it
		expect(c.children[4].link?.rhs.text).toBe(
			'∑ p ∈ (coeffs y).support, |(coeffs y) p * (ε q) ((f m.succ) (e p))|'
		);
		// the last justification is five tactics: one block that unfolds, folded at first
		const last = c.children[10];
		expect(last.role).toBe('header');
		expect(last.children).toHaveLength(5);
		expect(initialOpen(sens!).has(last.id)).toBe(false);
	});

	const imo = at('gallery/imo-1988-q6', 244);
	it.skipIf(!imo)('IMO 1988 line 244: > then ≥', () => {
		expect(signs(calcAt(imo!, 243))).toEqual(['>', '≥']);
	});

	const vit = at('gallery/vitali', 421);
	it.skipIf(!vit)('Vitali line 421: six links, one by `by`', () => {
		const c = calcAt(vit!, 420);
		expect(c.children).toHaveLength(6);
		expect(c.children.filter((l) => l.origin === 'tactic').map((l) => l.tag)).toEqual(['gcongr']);
	});

	const wilson = at('gallery/wilson', 65);
	it.skipIf(!wilson)(
		'Wilson line 65: a term calc under `refine`, one link left to the rows after',
		() => {
			const c = calcAt(wilson!, 63);
			expect(c.tag).toBe('refine');
			expect(c.calc?.proves.text).toBe('↑(p - 1)! = -1');
			expect(c.children.map((l) => l.tag)).toEqual(['rw', '?_', 'simp_rw']);
			expect(c.children[1].phrase).toEqual([{ k: 'word', s: 'enough to show the goal below' }]);
		}
	);
});

describe('term-mode proofs read as proofs', () => {
	const cantor = named('gallery/cantor', 'Function.cantor_surjective');
	it.skipIf(!cantor)('Cantor: Suppose, Obtain, then the chain from the inside out', () => {
		const m = cantor!;
		const rows = allRows(m);
		// no rows for the objects inside expressions
		expect(rows.some((r) => /^\{a \| a ∉ f a\}$|^\(a ∈ ·\)$/.test(r.lean.trim()))).toBe(false);
		expect(rows.map((r) => r.move)).toEqual(['suppose', 'take', 'contradiction']);
		const [sup, obt, last] = rows;
		expect(sup.phrase.map((s) => (s.k === 'expr' ? s.f.text : s.s))).toEqual([
			'Suppose',
			'hf : Surjective f'
		]);
		expect(obt.phrase.map((s) => (s.k === 'expr' ? s.f.text : s.s))).toEqual([
			'Obtain',
			'a : α',
			'from',
			'hf {a | a ∉ f a}',
			'which proves',
			'∃ a, f a = {a | ¬a ∈ f a}'
		]);
		expect(obt.lines.map((l) => `${l.name} : ${l.type.text}`)).toEqual([
			'ha : f a = {a | ¬a ∈ f a}'
		]);
		expect(last.lemmas).toBe(3);
		const c = last.chains![0];
		expect(lineTexts(c)).toEqual([
			'f a = {a | ¬a ∈ f a}',
			'(a ∈ f a) = (a ∈ {a | ¬a ∈ f a})',
			'(a ∈ f a) = ¬a ∈ f a',
			'a ∈ f a ↔ ¬a ∈ f a',
			'False'
		]);
		expect(c.lines[0].from?.fact?.name).toBe('ha');
		expect(c.reasons.map((r) => [r.accepted ? 'accepted' : r.lemma?.full, r.args])).toEqual([
			['congrArg', ['fun x => a ∈ x']],
			['accepted', undefined],
			['Iff.of_eq', []],
			['iff_not_self', []]
		]);
		// folded: the outermost lemma alone, from what is fed to it; the rest behind "3 lemmas"
		expect(last.phrase.map((s) => (s.k === 'word' ? s.s : ''))).toEqual(['Contradiction']);
		expect(last.facts.map((c) => c.full)).toEqual(['iff_not_self']);
		expect(last.from?.map((x) => x.text)).toEqual(['a ∈ f a ↔ ¬a ∈ f a']);
		expect(last.using).toEqual([]);
		// the Obtain row names `hf` once: in the term it takes apart
		expect(obt.using).toEqual([]);
	});

	const euclid = named('Euclid', 'Nat.vlean_exists_infinite_primes');
	it.skipIf(!euclid)('Euclid: ne_of_gt <| succ_lt_succ <| factorial_pos _', () => {
		const f1 = allRows(euclid!).find((r) => r.lean.startsWith('have f1'))!;
		expect(f1.lemmas).toBe(3);
		const c = f1.chains![0];
		expect(lineTexts(c)).toEqual(['0 < n !', 'succ 0 < n !.succ', '1 < n ! + 1', 'n ! + 1 ≠ 1']);
		expect(c.lines[0].from).toMatchObject({ text: 'factorial_pos', args: ['n'] });
		expect(c.reasons[1].accepted).toBe(true);
		// folded: "by ne_of_gt from 1 < n ! + 1", in the form the lemma accepted
		expect(f1.facts.map((c) => c.full)).toEqual(['ne_of_gt']);
		expect(f1.from?.map((x) => x.text)).toEqual(['1 < n ! + 1']);
		// "from" lists what built proofs prove; a hypothesis fed directly is in "using" only
		const h1 = allRows(euclid!).find((r) => r.lean.startsWith('have h₁'))!;
		expect(h1.facts.map((c) => c.full)).toEqual(['Nat.dvd_factorial']);
		expect(h1.from?.map((x) => x.text)).toEqual(['0 < p']);
		expect(h1.using).toEqual(['h']);
	});

	it('a proof handed to simpa reads as a fact: √2', () => {
		const m = named('gallery/sqrt-two-irrational', 'irrational_sqrt_two');
		if (!m) return;
		const [r] = allRows(m);
		// the lemma is a chip, its field suffix kept; "from" is what the term proves
		expect(r.facts.map((c) => [c.full, c.suffix?.text, c.suffix?.full])).toEqual([
			['Nat.prime_two', '.irrational_sqrt', 'Nat.Prime.irrational_sqrt']
		]);
		expect(r.from?.map((x) => x.text)).toEqual(['Irrational √↑2']);
	});
});

describe('Lean’s own words on a step', () => {
	const fermat = named('gallery/fermat-little', 'ZMod.pow_card_sub_one_eq_one');
	it.skipIf(!fermat)('a variant shows the documentation of what it is a variant of', () => {
		const data = fermat!.data;
		const w = tacticWords(data, 'Lean.Parser.Tactic.rwaAt')!;
		expect(w.variantOf).toBe('rwa');
		expect(w.doc).toBe(data.tactics?.['Lean.Parser.Tactic.rwa']?.doc);
		// a kind outside the tactic category has no card
		expect(tacticWords(data, 'Lean.Parser.Tactic.tacticSeq')).toBeNull();
		expect(tacticWords(data, 'Lean.Parser.Term.app')).toBeNull();
		expect(tacticsByMove(fermat!).get('rewrite')).toEqual([{ name: 'rwa', count: 1 }]);
	});

	it('the first paragraph of a doc, a code fence kept whole', () => {
		expect(firstParagraph('One line.\nStill one.\n\nTwo.')).toEqual([
			'One line.\nStill one.',
			'Two.'
		]);
		const doc = 'Lead:\n```lean\nobtain ⟨x, hx⟩ : ∃ x, p x\n\nexact h\n```\n\nMore.';
		expect(firstParagraph(doc)).toEqual([
			'Lead:\n```lean\nobtain ⟨x, hx⟩ : ∃ x, p x\n\nexact h\n```',
			'More.'
		]);
	});
});

describe('a shortened label is cut at a boundary', () => {
	it('never inside a symbol of several characters', () => {
		// the I-c case: `(…' s)` had cut the image's `''`
		expect(shorten({ text: "(Prod.fst '' (s ∪ t) ∩ f ⁻¹' s)" }, 8)).toBe("…f ⁻¹' s)");
		expect(shorten({ text: "Set.image g '' (f '' s) ∪ t" }, 6)).toBe('…s) ∪ t');
	});
	it('at the edges of Lean’s pieces', () => {
		const text = 'abcdefghij + klmnopqrst + uvwxyz';
		expect(shorten({ text, terms: [{ s: 0, e: 10, k: 'fvar' }] }, 11)).toBe('abcdefghij…+ uvwxyz');
	});
});
