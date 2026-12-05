import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	allRows as rowsOf,
	asLeanFile,
	boardAfter,
	boardAtStart,
	buildFile,
	initialOpen,
	visibleRows,
	type ProofModel,
	type Row
} from './index';
import { isSeparator, seqTree } from './tactic';
import { indexOf } from './model';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const FILES = ['Euclid', 'TacticHeavy', 'AIGenerated', 'gallery/bertrand', 'gallery/vitali'];

function load(name: string) {
	const path = resolve(DATA, `${name}.json`);
	if (!existsSync(path)) return null;
	return asLeanFile(JSON.parse(readFileSync(path, 'utf8')));
}

function allRows(rows: Row[]): Row[] {
	return rows.flatMap((r) => [
		r,
		...(r.side ?? []).flatMap((sd) => [sd, ...allRows(sd.children)]),
		...allRows(r.children)
	]);
}

/** A compact, readable rendering of a model, for snapshots. */
function render(m: ProofModel): string {
	const out: string[] = [];
	const seg = (r: Row) => r.phrase.map((s) => (s.k === 'expr' ? s.f.text : s.s)).join(' ');
	const walk = (rows: Row[], ind: string) => {
		for (const r of rows) {
			const extra = [
				r.facts.length ? `by ${r.facts.map((f) => f.name).join(', ')}` : '',
				r.using.length ? `using ${r.using.join(', ')}` : '',
				r.hints.length ? `[${r.hints.join(', ')}]` : '',
				r.closes ? '✓' : '',
				r.flags.length ? `◆${r.flags.join(',')}` : '',
				r.children.length ? `▾ ${r.weight}` : '',
				r.inline ? 'inline' : '',
				r.restates ? 'restates' : '',
				r.side?.length ? `+${r.side.length} side` : ''
			]
				.filter(Boolean)
				.join('  ');
			out.push(`${ind}${seg(r)}   ${extra}   <${r.tag}>`.trimEnd());
			for (const l of r.lines) out.push(`${ind}    ${l.name} : ${l.type.text}`);
			for (const a of r.after) out.push(`${ind}    ⊢ ${a.text}`);
			walk(r.children, ind + '    ');
		}
	};
	if (m.given)
		out.push(`given ${m.given.objects.map((o) => `${o.name} : ${o.type.text}`).join(', ')}`);
	walk(m.rows, '');
	return out.join('\n');
}

for (const name of FILES) {
	const data = load(name);
	describe.skipIf(!data)(name, () => {
		const file = data!;
		const models = buildFile(file);
		const f = indexOf(file);
		const tree = seqTree(f);

		it('turns every sequence item into exactly one row', () => {
			for (const m of models) {
				const seq = file.tacticSteps.filter(
					(s) =>
						s.isSeqItem &&
						!isSeparator(f, s) &&
						// `open … in` belongs to the step it stands before
						s.kind !== 'Lean.Parser.Tactic.open' &&
						s.kind !== 'Lean.Parser.Tactic.set_option' &&
						f.inDecl(m.decl, s.range)
				);
				const rows = allRows(m.rows).filter((r) => r.origin === 'tactic');
				const ids = rows.flatMap((r) => [r.stepId, ...(r.merged ?? [])]);
				expect(new Set(ids).size, m.decl.name).toBe(ids.length);
				expect(ids.sort(), m.decl.name).toEqual(seq.map((s) => s.id).sort());
				// every seq item is reachable from the declaration's roots
				for (const s of seq) expect(tree.parent.has(s.id)).toBe(true);
			}
		});

		it('weights add up', () => {
			for (const m of models) {
				for (const r of allRows(m.rows)) {
					const sum =
						r.children.reduce((n, c) => n + (c.role === 'step' ? 1 : 0) + c.weight, 0) +
						(r.side ?? []).reduce((n, sd) => n + sd.weight, 0);
					expect(r.weight, r.id).toBe(sum);
				}
				const top = m.rows.reduce((n, r) => n + (r.role === 'step' ? 1 : 0) + r.weight, 0);
				expect(top).toBe(m.steps);
			}
		});

		it('compresses: at default folding, fewer rows than source lines', () => {
			for (const m of models) {
				if (m.mode === 'none') continue;
				const visible = visibleRows(m, initialOpen(m)).length;
				expect(visible, m.decl.name).toBeLessThan(m.sourceLines);
			}
		});

		it('lists every row once in page order', () => {
			for (const m of models) {
				const ids = rowsOf(m).map((r) => r.id);
				expect(new Set(ids).size).toBe(ids.length);
				expect(ids.length).toBe(m.totalRows);
			}
		});

		it('builds a board for every row from the saved goals', () => {
			for (const m of models) {
				if (m.mode === 'none') continue;
				expect(boardAtStart(m).goals.length, m.decl.name).toBe(1);
				for (const r of rowsOf(m)) {
					const b = boardAfter(m, r);
					if (r.role === 'step' && r.origin === 'tactic')
						expect(b.goals.length + (b.closed ? 1 : 0), r.id).toBeGreaterThan(0);
				}
			}
		});

		it('gives every step a move and every row a phrase', () => {
			for (const m of models) {
				for (const r of allRows(m.rows)) {
					if (r.role === 'step') expect(r.move, r.id).not.toBeNull();
					// a `calc` link of several steps is drawn by its relation (`link`), not a phrase
					if (!r.link) expect(r.phrase.length, r.id).toBeGreaterThan(0);
				}
			}
		});
	});
}

describe('Euclid', () => {
	const data = load('Euclid')!;
	const [term, tactic] = buildFile(data);

	it('reads the term-mode proof as the spec says', () => {
		expect(term.mode).toBe('term');
		expect(render(term)).toMatchSnapshot();
	});

	it('reads the tactic proof', () => {
		expect(tactic.mode).toBe('tactic');
		expect(render(tactic)).toMatchSnapshot();
	});

	it('flags the definition, the claims and the witness', () => {
		const flagged = allRows(term.rows).filter((r) => r.flags.length);
		expect(flagged.map((r) => `${r.tag}:${r.flags.join(',')}`)).toEqual([
			'let:definition',
			'have:claim',
			'have:claim',
			'have:claim',
			'have:claim',
			'have:claim',
			'⟨⟩:witness'
		]);
	});
});

describe('compression rules', () => {
	const bertrand = load('gallery/bertrand');
	const ai = load('AIGenerated');
	const vitali = load('gallery/vitali');
	const tactic = load('TacticHeavy');
	const decl = (data: ReturnType<typeof load>, name: string) =>
		buildFile(data!).find((m) => m.decl.name === name)!;
	const text = (r: Row) => r.phrase.map((s) => (s.k === 'expr' ? s.f.text : s.s)).join(' ');

	it.skipIf(!bertrand)('folds a `by` inside a term argument into its row as a side proof', () => {
		const m = decl(bertrand, 'Bertrand.real_main_inequality');
		const rows = rowsOf(m);
		const h5 = rows.find((r) => text(r).startsWith('h5 : 0 < x'))!;
		expect(h5.children).toEqual([]);
		expect(h5.side?.length).toBe(1);
		expect(h5.side![0].children.map((c) => c.lean)).toEqual(['norm_num1']);
		const rw = rows.find((r) => r.lean.includes('(by norm_num1 : (1 : ℝ) - 2 / 3 = 1 / 3)'))!;
		expect(rw.side?.length).toBe(1);
		// side proofs are never children, so they never come after the row's result
		for (const r of rows) for (const sd of r.side ?? []) expect(r.children).not.toContain(sd);
	});

	it.skipIf(!bertrand)('lets the branch blocks that follow carry the goals a step produced', () => {
		const m = decl(bertrand, 'Bertrand.real_main_inequality');
		const choose = rowsOf(m).find((r) => r.move === 'choose')!;
		expect(text(choose)).toBe(
			// was '… the 2 goals below' (a plain space): a count keeps its noun (defect 78)
			'Choose 18 , 512 , enough to show the 2\u00a0goals below'
		);
		expect(choose.after).toEqual([]);
		expect(choose.below).toBe(2);
	});

	it.skipIf(!tactic)('moves the facts of each case to the block that takes it', () => {
		const m = buildFile(tactic!)[0];
		const split = rowsOf(m).find((r) => r.lean === 'split')!;
		expect(split.cases).toEqual([]);
		expect(split.below).toBe(2);
		const t = rowsOf(m).find((r) => r.role === 'header' && r.caseTag === 'inr.isTrue')!;
		expect(t.lines.map((l) => `${l.name} : ${l.type.text}`)).toEqual(['h✝ : a ∈ s']);
		// `rcases … with hβ | hβ`, where only the first case is a bullet block, keeps its case lines
		const rc = rowsOf(m).find((r) => r.lean.startsWith('rcases isEmpty_or_nonempty'))!;
		expect(rc.cases.length).toBe(2);
	});

	it.skipIf(!tactic)('reads a claim proved by one closing row as one row', () => {
		const m = buildFile(tactic!)[0];
		const surj = rowsOf(m).find((r) => r.label?.text === 'Surjective h')!;
		expect(surj.inline).toBe(true);
		expect(surj.children.length).toBe(1);
		expect(initialOpen(m).has(surj.id)).toBe(false);
	});

	it.skipIf(!ai)('marks claims that restate the claim, and opens them for free', () => {
		const m = buildFile(ai!)[0];
		const restating = rowsOf(m).filter((r) => r.restates);
		// h_main, h₁, h₂ restate the theorem; h₉ and h₁₁ restate the claim they sit in
		expect(restating.map((r) => r.lean.split(' ')[1])).toEqual(['h_main', 'h₁', 'h₂', 'h₉', 'h₁₁']);
		const open = initialOpen(m);
		for (const r of restating.slice(0, 3)) expect(open.has(r.id)).toBe(true);
	});

	it.skipIf(!ai)('decks sibling blocks only when their Lean text is identical', () => {
		const m = buildFile(ai!)[0];
		// Phase J: the two `ring` blocks were links of the `calc` at line 62. A link is now a row
		// carrying its own relation, never decked: 2 before, 0 now.
		expect(rowsOf(m).filter((r) => r.same).length).toBe(0);
		const bd = load('gallery/birthday');
		if (bd) {
			const mb = buildFile(bd).find((x) => x.decl.name === 'Theorems100.birthday_measure')!;
			const decked = rowsOf(mb).filter((r) => r.same);
			expect(decked.length).toBe(5);
			expect(new Set(decked.map((r) => r.children.map((c) => c.lean).join('\n'))).size).toBe(1);
		}
		const b = load('gallery/bertrand');
		if (b) for (const mm of buildFile(b)) expect(rowsOf(mm).some((r) => r.same)).toBe(false);
	});

	it('splits the statement into the givens and the conclusion, from the initial goal', () => {
		const [term, tac] = buildFile(load('Euclid')!);
		expect(term.conclusion).toBe('∃ p, n ≤ p ∧ Prime p');
		expect(term.given?.objects.map((o) => o.name)).toEqual(['n']);
		expect(tac.conclusion).not.toBeNull();
	});

	it.skipIf(!vitali)('keeps the 68-hypothesis state whole on the board', () => {
		let most = 0;
		for (const m of buildFile(vitali!))
			for (const r of rowsOf(m)) {
				for (const g of boardAfter(m, r).goals)
					most = Math.max(most, g.facts.length + g.objects.length + g.instances);
			}
		expect(most).toBeGreaterThanOrEqual(60);
	});
});
