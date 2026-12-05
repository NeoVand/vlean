/**
 * "Part k of n" counts the goals the step that made the part left, by Lean's record, never the
 * part headers written beside it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type Row } from '#lib/derive/index.js';
import { readFile, splitsOf, type StepReading } from './read';
import type { Say } from './sentences';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const leads = (file: string) => {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
	const out = new Map<number, string[]>();
	for (const it of readFile(data, buildFile(data), { file })) {
		if ('fold' in it) continue;
		for (const x of it.steps)
			if (x.kind === 'part') {
				const line = x.row.range?.[0] ?? 0;
				out.set(line, [
					...(out.get(line) ?? []),
					x.lead.map((p) => ('s' in p ? p.s : '')).join('')
				]);
			}
	}
	return out;
};

describe('a part counts the parts of its split', () => {
	const bertrand = leads('gallery/bertrand');
	it('Bertrand 84: `apply ConcaveOn.sub` leaves 2 goals; the second is written without a bullet', () => {
		expect(bertrand.get(85)).toEqual(['Part 1 of 2.']);
		// `apply ConcaveOn.add` at 85 leaves 2 as well; its second part, at 88, has no bullet
		expect(bertrand.get(86)).toEqual(['Part 1 of 2.']);
		// the parts of `apply ConvexOn.smul` at 97, not more parts of line 84
		expect(bertrand.get(98)).toEqual(['Part 1 of 2.']);
		expect(bertrand.get(99)).toEqual(['Part 2 of 2.']);
	});

	it('MIL: `apply le_trans` leaves the middle term to fill in, which is no part', () => {
		const mil = leads('books/mil/basics-using-theorems-and-lemmas');
		expect(mil.get(24)).toEqual(['Part 1 of 2.']);
		expect(mil.get(25)).toEqual(['Part 2 of 2.']);
	});

	it('Sensitivity 305: a `repeat` inside `all_goals` works on its part’s goal: no part, read as itself', () => {
		expect(leads('gallery/sensitivity').get(305)).toBeUndefined();
	});
});

function files(): string[] {
	const out: string[] = [];
	const walk = (dir: string) => {
		for (const e of readdirSync(dir, { withFileTypes: true })) {
			if (e.isDirectory()) walk(`${dir}/${e.name}`);
			else if (e.name.endsWith('.json') && e.name !== 'index.json') out.push(`${dir}/${e.name}`);
		}
	};
	walk(DATA);
	return out.sort();
}
const flat = (s: Say) =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? `\`${p.s}\`` : p.s)).join('');
/** A part's lead that names it rather than counting it (a direction, a case, a step of an induction). */
const NAMED =
	/^(?:First|Second|Third|Fourth|Fifth|Case|The step|Step from|Now the proof|Why that)/u;

describe('every part of a split is announced, over the shelf and the tutorial', () => {
	const bare: string[] = [];
	const missing: string[] = [];
	const wrong: string[] = [];
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const models = buildFile(data);
		const by = new Map<Row, StepReading>();
		const file = path.slice(DATA.length + 1);
		for (const it of readFile(data, models, { file: 'x' })) {
			if ('fold' in it) continue;
			for (const x of it.steps) {
				if (!by.has(x.row)) by.set(x.row, x);
				const lead = flat(x.lead).trim();
				if (/^(?:Part|Case\s*`?`?)\.$/u.test(lead))
					bare.push(`${file}:${x.row.range?.[0]} ${lead}`);
			}
		}
		for (const m of models)
			for (const sp of splitsOf(m)) {
				// (a split whose parts are done at once, or inside one line, says so once)
				if (sp.parts.some((p) => !p.row || p.together)) continue;
				for (const p of sp.parts) {
					const x = by.get(p.row!);
					const lead = x ? flat(x.lead).trim() : '';
					const at = `${file}:${p.row!.range?.[0]} part ${p.k} of ${sp.n}: "${lead}"`;
					const count = /^Part (\d+) of (\d+)\.$/u.exec(lead);
					if (count && (+count[1] !== p.k || +count[2] !== sp.n)) wrong.push(at);
					else if (!count && !NAMED.test(lead)) missing.push(at);
				}
			}
	}
	it('no lead is the bare word “Part.” or a case with no name', () => {
		expect(bare).toEqual([]);
	});
	it('each part of a split whose parts each have a step of their own has its lead', () => {
		expect(missing).toEqual([]);
	});
	it('a count is the part’s place among the goals of its split', () => {
		expect(wrong).toEqual([]);
	});
});
