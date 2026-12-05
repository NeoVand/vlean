/**
 * "Part k of n" counts the goals the step that made the part left, by Lean's record, never the
 * part headers written beside it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type Row } from '#lib/derive/index.js';
import {
	ANNOUNCED,
	enclosingPart,
	nameOfSplit,
	partRoles,
	readFile,
	splitsOf,
	type StepReading
} from './read';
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
		// (numbered under the part it is inside: round 19)
		expect(bertrand.get(86)).toEqual(['Part 1.1.']);
		// the parts of `apply ConvexOn.smul` at 97, not more parts of line 84
		expect(bertrand.get(98)).toEqual(['Part 2.1.']);
		expect(bertrand.get(99)).toEqual(['Part 2.2.']);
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

/** Every reading row's lead and words, by line. */
const lines = (file: string) => {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
	const out = new Map<number, string[]>();
	for (const it of readFile(data, buildFile(data), { file })) {
		if ('fold' in it) continue;
		for (const x of it.steps) {
			const line = x.row.range?.[0] ?? 0;
			out.set(line, [
				...(out.get(line) ?? []),
				flat([
					...x.lead,
					...x.say,
					...x.changed.flatMap((c) => [{ t: 'text' as const, s: ' ' }, ...c])
				]).trim()
			]);
		}
	}
	return out;
};

describe('a part is what its split makes it', () => {
	it('Bertrand 84 to 99: the parts of a part are numbered under it, and its step says it splits it', () => {
		const b = lines('gallery/bertrand');
		expect(b.get(84)?.[0]).toMatch(/it is enough to prove/u);
		expect(b.get(85)?.join(' ')).toMatch(/^Part 1 of 2\..*This splits part 1 in two\.$/u);
		expect(b.get(86)?.[0]).toMatch(/^Part 1\.1\./u);
		expect(b.get(88)?.[0]).toMatch(/^Part 1\.2\./u);
		expect(b.get(97)?.join(' ')).toMatch(/^Part 2 of 2\..*This splits part 2 in two\.$/u);
		expect(b.get(98)?.[0]).toMatch(/^Part 2\.1\./u);
		expect(b.get(99)?.[0]).toMatch(/^Part 2\.2\./u);
	});
	const imo = lines('gallery/imo-1988-q6');
	it('IMO 1988, 136: the bullet after `rsuffices` is why that is enough, not the `by_cases`’s case', () => {
		expect(imo.get(135)?.[0]).toMatch(/Why that is enough is proved first/u);
		expect(imo.get(136)?.[0]).toMatch(/^Why that is enough\./u);
		expect(imo.get(139)?.[0]).toMatch(/^Now the proof of ∃ p'/u);
	});
	it('IMO 1988, 200: `apply … <;> clear hk a b` is one sentence a line; the parts are led at their bullets', () => {
		expect(imo.get(200)).toHaveLength(1);
		expect(imo.get(200)?.[0]).toMatch(/it is enough to prove each of these/u);
		expect(imo.get(202)).toEqual([expect.stringMatching(/^In each of the six parts: Set aside/u)]);
		expect(imo.get(203)?.[0]).toMatch(/^Part 1 of 6\./u);
	});
	it('Sensitivity 133: a rewrite’s conditions are its side conditions; the main line goes on without a lead', () => {
		const sens = lines('gallery/sensitivity');
		expect(sens.get(133)?.[0]).toMatch(
			/This leaves two side conditions to prove, below: y ≠ 0 and i\.succ ≠ 0\.$/u
		);
		expect(sens.get(135)).toEqual(['The side condition: y ≠ 0.']);
		expect(sens.get(140)?.[0]).toMatch(/^By `h_uni`/u);
	});
	it('MIL: `have h : P` with its proof below: the claim’s proof, then the proof going on', () => {
		const mil = lines('books/mil/basics-using-theorems-and-lemmas');
		expect(mil.get(106)?.[0]).toMatch(/then the proof goes on with it\.$/u);
		expect(mil.get(107)?.[0]).toMatch(/^The proof of `h`\./u);
		expect(mil.get(111)?.[0]).toMatch(/^Calculation\./u);
	});
	it('MIL: `gcongr <;> apply size_le` on one line: one sentence, that says it proves both parts', () => {
		const mil = lines('books/mil/discrete-inductive-types');
		expect(mil.get(94)).toHaveLength(1);
		expect(mil.get(94)?.[0]).toMatch(/Conclusion\..*This proves both parts\.$/u);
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
	/^(?:First|Second|Third|Fourth|Fifth|Case|The step|Step from|Now the proof|Why that|The side condition|The proof of)/u;
/** A lead that names a case or a direction from Lean's name for the goal. */
const BY_NAME =
	/^(?:First|Second|Third|Fourth|Fifth|Sixth) (?:case|direction|part)\b|^Case 0\.|^Step from|^The step from/u;

describe('every part of a split is announced, over the shelf and the tutorial', () => {
	const bare: string[] = [];
	const missing: string[] = [];
	const wrong: string[] = [];
	const unannounced: string[] = [];
	const borrowed: string[] = [];
	const inside: string[] = [];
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
		// the rows of a model, to find a step's row and the steps under a header
		const rowsOf = (rs: Row[]): Row[] =>
			rs.flatMap((r) => [
				r,
				...rowsOf(r.children),
				...(r.side ?? []).flatMap((x) => rowsOf(x.children))
			]);
		for (const m of models) {
			const all = rowsOf(m.rows);
			// what the step that made a split says: its row's sentence, or, for a header that does
			// it (`on_goal 1 => apply …`, `t <;> u`), the sentence of the step under it
			const says = (id: number) => {
				const r = all.find((x) => x.origin === 'tactic' && x.stepId === id);
				return [r, r?.children[0]]
					.map((x) =>
						x && by.get(x)
							? flat([...by.get(x)!.lead, ...by.get(x)!.say, ...by.get(x)!.changed.flat()])
							: ''
					)
					.join(' ');
			};
			for (const sp of splitsOf(m)) {
				const roles = partRoles(m, sp.by);
				for (const p of sp.parts) {
					const x = p.row && by.get(p.row);
					const lead = x ? flat(x.lead).trim() : '';
					const at = `${file}:${p.row?.range?.[0]} part ${p.k} of ${sp.n}: "${lead}"`;
					// (a part inside a counted part is numbered under it: "Part 2.1.")
					const count =
						/^Part (\d+) of (\d+)\.$/u.exec(lead) ??
						/^Part \d+(?:\.\d+)*\.(\d+)\.$/u.exec(lead)?.concat(String(sp.n));
					// no count stands where the step that made the parts does not say there are parts
					if (count && !ANNOUNCED.test(says(sp.by))) unannounced.push(at);
					// (a split whose parts are done at once, or inside one line, says so once)
					if (sp.parts.some((q) => !q.row || q.together)) continue;
					// a count of n inside a counted part would read as the parent's own
					const up = /^Part \d+ of/u.test(lead) ? enclosingPart(m, sp.by) : undefined;
					const upRow = up && splitsOf(m).find((x) => x.by === up.by)?.parts[up.k - 1]?.row;
					const upLead = upRow && by.get(upRow) ? flat(by.get(upRow)!.lead).trim() : '';
					if (/^Part \d/u.test(upLead)) inside.push(`${at} inside "${upLead}"`);
					if (count && (+count[1] !== p.k || +count[2] !== sp.n)) wrong.push(at);
					// (the main line of a rewrite, of `have h : P`, … is the proof going on: no lead)
					else if (!count && !NAMED.test(lead) && roles?.[p.k - 1]?.role !== 'main')
						missing.push(at);
				}
			}
			// a case or a direction is named only where its split gave the name
			for (const r of all) {
				const x = by.get(r);
				if (x && BY_NAME.test(flat(x.lead).trim()) && nameOfSplit(m, r)?.given === false)
					borrowed.push(`${file}:${r.range?.[0]} "${flat(x.lead).trim()}"`);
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
	it('no “Part k of n.” whose split’s own step does not say there are parts', () => {
		expect(unannounced).toEqual([]);
	});
	it('a counted part inside a counted part is numbered under it, not “Part k of n.” again', () => {
		expect(inside).toEqual([]);
	});
	it('no case or direction is named by a name its split did not give', () => {
		expect(borrowed).toEqual([]);
	});
});
