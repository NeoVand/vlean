/**
 * The operator reader (`infix.ts`) measured against Lean's own pieces (round 8,
 * item 1): over every formula of every data file that has Lean's pieces, the
 * layout from the reader's pieces and the layout from Lean's, compared where
 * only the printed text decides (a fraction needs the type: it is read as `/`;
 * a piece's kind and colour are not compared).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, layout, pieceTree, termIndex, type M, type Term } from '#lib/derive/index.js';
import { infixTerms } from './infix';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const files = (readdirSync(DATA, { recursive: true }) as string[]).filter(
	(f) => f.endsWith('.json') && !f.endsWith('index.json') && !/Kinds|Runs/u.test(f)
);

/** The shape a layout draws, as tokens: what is raised, under a root, under a sign. */
function shapeOf(text: string, terms: Term[]): string[] {
	const walk = (ms: M[]): string[] =>
		ms.flatMap((m) =>
			m.t === 'node'
				? walk(m.kids)
				: m.t === 'sup'
					? ['sup(', ...walk(m.base), '|', ...walk(m.exp), '»']
					: m.t === 'frac'
						? [...walk(m.num), '/', ...walk(m.den)]
						: m.t === 'sqrt'
							? ['sqrt(', ...walk(m.arg), '»']
							: m.t === 'under'
								? [`under ${m.sign}(`, ...walk(m.under), '|', ...walk(m.body), '»']
								: m.t === 'op'
									? [m.lean]
									: m.t === 'inacc'
										? [m.text]
										: Array.from(m.text.replace(/\s+/gu, '')).filter((c) => c)
		);
	// the printed brackets are compared away: a fraction drops them where a printed `/` keeps them
	return walk(layout(pieceTree(text, terms)) ?? []).filter((x) => x !== '(' && x !== ')');
}

/** What differs first: the two shapes around the first token where they part. */
function kindOf(ours: string[], lean: string[]): string {
	const count = (xs: string[], t: string) => xs.filter((x) => x === t).length;
	for (const t of ['sup(', 'sqrt(']) {
		const a = count(ours, t);
		const b = count(lean, t);
		if (a > b) return `reader draws ${t.slice(0, -1)} where Lean does not`;
		if (a < b) return `reader misses a ${t.slice(0, -1)} Lean draws`;
	}
	const unders = (xs: string[]) => xs.filter((x) => x.startsWith('under')).length;
	if (unders(ours) !== unders(lean)) return 'a sign with something under it (∑, ∏)';
	let i = 0;
	while (i < ours.length && ours[i] === lean[i]) i++;
	const inside = (xs: string[]) => {
		let last = '';
		for (let k = 0; k < i && k < xs.length; k++) {
			if (/\($/u.test(xs[k])) last = xs[k];
			else if (xs[k] === '»') last = '';
		}
		return last ? last.slice(0, -1) : 'top';
	};
	return `${inside(ours)}: ${ours[i] ?? '∅'} vs ${lean[i] ?? '∅'}`;
}

describe('the operator reader against Lean’s pieces', () => {
	// the table was clean when first measured (round 8): it is now a guard
	it('lays out no formula with Lean’s pieces differently from Lean', () => {
		let all = 0;
		let read = 0;
		let differ = 0;
		let raised = 0;
		let roots = 0;
		const kinds = new Map<string, { n: number; example: string }>();
		for (const f of files) {
			const raw: unknown = JSON.parse(readFileSync(`${DATA}/${f}`, 'utf8'));
			if (!raw || typeof raw !== 'object' || !('schema' in raw)) continue;
			const d = asLeanFile(raw);
			const sources: [string, Term[]][] = [...termIndex(d)];
			for (const x of d.declarations) if (x.typeTerms?.length) sources.push([x.type, x.typeTerms]);
			for (const [text, lean] of sources) {
				if (!lean.length || text.includes('\n')) continue;
				all++;
				const ours = infixTerms(text);
				if (!ours.length) continue;
				read++;
				const a = shapeOf(text, ours);
				const b = shapeOf(text, lean);
				if (b.includes('sup(')) raised++;
				if (b.includes('sqrt(')) roots++;
				if (a.join(' ') === b.join(' ')) continue;
				differ++;
				const k = kindOf(a, b);
				const e = kinds.get(k) ?? { n: 0, example: `${f}: ${text}` };
				e.n++;
				kinds.set(k, e);
			}
		}
		const top = [...kinds].sort((x, y) => y[1].n - x[1].n).slice(0, 20);
		console.log(
			[
				`formulas with Lean's pieces: ${all}`,
				`taken apart by the reader: ${read}`,
				`  of those, with a power Lean raises: ${raised}; with a root: ${roots}`,
				`laid out differently: ${differ}`,
				...top.map(([k, v]) => `${String(v.n).padStart(6)}  ${k}    e.g. ${v.example}`)
			].join('\n')
		);
		expect(all).toBeGreaterThan(0);
		expect(differ, 'formulas the reader lays out differently from Lean').toBe(0);
	});
});
