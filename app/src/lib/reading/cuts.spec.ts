/**
 * A library statement is said in words ("if …, then …", "and", "or", "exactly when") only
 * where Lean's own structure has that connective: over every constant with Lean's pieces in
 * every data file, no formula of the reading crosses a piece of Lean's.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Term } from '#lib/derive/schema.js';
import { factSay, type Say } from './sentences';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const files = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		if (statSync(p).isDirectory()) return files(p);
		return f.endsWith('.json') && f !== 'index.json' ? [p] : [];
	});
const flat = (s: Say) => s.map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');

/** The formulas of a sentence that stand in the statement as written but cross one of its pieces. */
export function crossings(type: string, terms: Term[], say: Say): string[] {
	const cps = Array.from(type);
	const crossed = (a: number, b: number) =>
		terms.some((t) => (t.s < a && t.e > a && t.e < b) || (t.s > a && t.s < b && t.e > b));
	const out: string[] = [];
	for (const p of say) {
		if (p.t !== 'math') continue;
		const want = Array.from(p.f.text.trim());
		let found = false;
		let clean = false;
		for (let i = 0; i + want.length <= cps.length && !clean; i++) {
			if (want.some((c, k) => cps[i + k] !== c)) continue;
			found = true;
			if (!crossed(i, i + want.length)) clean = true;
		}
		if (found && !clean) out.push(p.f.text);
	}
	return out;
}

describe('a statement is cut only where Lean has the connective', () => {
	it('no formula of a library statement’s reading crosses a piece of Lean’s', () => {
		const seen = new Set<string>();
		const wrong: string[] = [];
		for (const f of files(DATA)) {
			const d = JSON.parse(readFileSync(f, 'utf8')) as {
				constants?: Record<string, { type: string; kind: string; typeTerms?: Term[] }>;
			};
			for (const [name, c] of Object.entries(d.constants ?? {})) {
				if (!c.typeTerms?.length || seen.has(name)) continue;
				seen.add(name);
				const say = factSay(c.type, c.kind, c.typeTerms);
				const x = crossings(c.type, c.typeTerms, say);
				if (x.length) wrong.push(`${name}: ${flat(say)}  [${x.join(' | ')}]`);
			}
		}
		if (process.env.CUTS) console.log(`${seen.size} statements\n${wrong.join('\n')}`);
		expect(wrong).toEqual([]);
	});

	it('says `Fintype.card_fun` whole, a function type inside the bars, with Lean’s pieces', () => {
		const d = JSON.parse(readFileSync(`${DATA}/gallery/birthday.json`, 'utf8')) as {
			constants: Record<string, { type: string; kind: string; typeTerms?: Term[] }>;
		};
		const c = d.constants['Fintype.card_fun'];
		const say = factSay(c.type, c.kind, c.typeTerms);
		expect(flat(say)).toBe('‖α → β‖ = ‖β‖ ^ ‖α‖.');
		const m = say.find((p) => p.t === 'math');
		expect(m?.t === 'math' && m.f.terms?.some((t) => t.head === 'HPow.hPow')).toBe(true);
	});

	it('keeps brackets that are not one pair, and a multi-line statement’s pieces', () => {
		expect(flat(factSay('(a + b) * 2 = (c + d)', 'theorem'))).toBe('(a + b) * 2 = (c + d).');
		expect(flat(factSay('A →\n    B →\n      C', 'theorem'))).toBe('if A and B, then C.');
	});
});
