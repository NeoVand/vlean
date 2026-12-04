import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	asLeanFile,
	buildFile,
	initialOpen,
	visibleRows,
	type ProofModel,
	type Row
} from './index';
import { isSeparator, seqTree } from './tactic';
import { indexOf } from './model';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const FILES = ['Euclid', 'TacticHeavy', 'AIGenerated', 'Bertrand', 'Vitali'];

function load(name: string) {
	const path = resolve(DATA, `${name}.json`);
	if (!existsSync(path)) return null;
	return asLeanFile(JSON.parse(readFileSync(path, 'utf8')));
}

function allRows(rows: Row[]): Row[] {
	return rows.flatMap((r) => [r, ...allRows(r.children)]);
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
				r.children.length ? `▾ ${r.weight}` : ''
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
					(s) => s.isSeqItem && !isSeparator(f, s) && f.inDecl(m.decl, s.range)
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
					const sum = r.children.reduce((n, c) => n + (c.role === 'step' ? 1 : 0) + c.weight, 0);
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

		it('gives every step a move and every row a phrase', () => {
			for (const m of models) {
				for (const r of allRows(m.rows)) {
					if (r.role === 'step') expect(r.move, r.id).not.toBeNull();
					expect(r.phrase.length, r.id).toBeGreaterThan(0);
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
