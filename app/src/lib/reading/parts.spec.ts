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
		expect(mil.get(94)?.[0]).toMatch(/In each, this is .?size_le.?\..*This proves both parts\.$/u);
	});
});

describe('a sentence said once for several parts (round 20)', () => {
	it('MIL 169: what differs from part to part is said part by part, never the first part’s as all', () => {
		const mil = lines('books/mil/number-theory-infinitely-many-primes');
		expect(mil.get(169)).toEqual([
			'In each of the two parts, the same step. In the first: Suppose `neq`: n = 0. In the second: Suppose `neq`: n = 1.'
		]);
		expect(mil.get(170)?.[0]).toMatch(/In the first: .*0 % 4 = 3\. In the second: .*1 % 4 = 3\./u);
	});
	it('Sensitivity 217: `ext <;> … <;> [a; b]` says the shape of the line; each part’s own step is read on its line', () => {
		const sens = lines('gallery/sensitivity');
		expect(sens.get(217)).toHaveLength(1);
		expect(sens.get(217)?.[0]).toMatch(
			/This leaves two things to prove, each proved below\. Then, in each of the two parts, the same steps: `change _ = \(0 : V n\)`, `simp only`, `apply ih` and `intro p`\. What they leave differs from part to part, as each part’s state shows\. Each part then has a step of its own, on lines 218 and 219\.$/u
		);
		expect(sens.get(218)).toEqual([
			'In the first part: define q to be fun i => if h : i = 0 then true else p (i.pred h).'
		]);
		expect(sens.get(219)).toEqual([
			'In the second part: define q to be fun i => if h : i = 0 then false else p (i.pred h).'
		]);
		expect(sens.get(221)).toEqual(['Use `h` for q. Now `h` says (ε q) (v₁, v₂) = 0.']);
	});
	it('Sensitivity 205 to 209: `cases hp : p 0 <;> cases hq : q 0` is four parts, each with what hp and hq say', () => {
		const sens = lines('gallery/sensitivity');
		expect(sens.get(205)).toEqual([
			'Cases on p 0, and in each case on q 0: four parts in all, each proved below. In the first part, `hp`: p 0 = false and `hq`: q 0 = false; in the second, `hp`: p 0 = false and `hq`: q 0 = true; in the third, `hp`: p 0 = true and `hq`: q 0 = false; in the fourth, `hp`: p 0 = true and `hq`: q 0 = true.'
		]);
		expect(sens.get(206)?.[0]).toMatch(/^In each of the four parts/u);
		// parts whose sentence is word for word the same are said together
		expect(sens.get(209)?.[0]).toMatch(
			/^The same step in each part\. In the first and fourth: Both sides have the same shape\. It is enough to prove .* In the second and third: Both sides have the same shape\. Their parts are equal, so they are\.$/u
		);
	});
	it('an “or” taken apart names every alternative, from the goals after the step', () => {
		expect(lines('books/mil/sets-and-functions-sets.solutions').get(51)?.[0]).toMatch(
			/either `xs`: x ∈ s, or `xt`: x ∈ t\./u
		);
		expect(lines('AIGenerated').get(41)?.[0]).toMatch(
			/Either `h₆`: n % 2 = 0, or `h₆`: n % 2 = 1\./u
		);
		expect(lines('gallery/imo-1988-q6').get(293)?.[0]).toMatch(/Either x = 0, or x = 1\./u);
	});
	it('MIL 95: a calculation’s step whose proof is `t <;> u` is that step; `t <;> u` is read on its line', () => {
		const mil = lines('books/mil/discrete-inductive-types');
		expect(mil.get(95)).toEqual([expect.stringMatching(/^Step 2 of 3\. /u)]);
		expect(mil.get(96)).toHaveLength(1);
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

const WORD_COUNTS: Record<string, number> = {
	two: 2,
	three: 3,
	four: 4,
	five: 5,
	six: 6,
	seven: 7,
	eight: 8,
	nine: 9,
	ten: 10
};
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

describe('a sentence said for several parts is true of each, over the shelf and the tutorial', () => {
	const count: string[] = [];
	const unlinked: string[] = [];
	const untrue: string[] = [];
	let said = 0;
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const file = path.slice(DATA.length + 1);
		// what a part knows around the step said for it: its goal before the step and the goals
		// the step leaves (a fact the step gives is said with it)
		const known = (x: Row) => {
			const st = data.tacticSteps.find((t) => t.id === x.stepId);
			const out = new Map<string, Set<string>>();
			for (const k of [...(st?.goalsBefore.slice(0, 1) ?? []), ...(st?.goalsAfter ?? [])])
				for (const h of data.goals[k]?.hyps ?? []) {
					const d = data.hyps[h];
					if (d) out.set(d.userName, (out.get(d.userName) ?? new Set()).add(d.type));
				}
			return out;
		};
		for (const it of readFile(data, buildFile(data), { file: 'x' })) {
			if ('fold' in it) continue;
			for (const x of it.steps) {
				const whole: Say = [
					...x.lead,
					...x.say,
					...x.changed.flatMap((c) => [{ t: 'text' as const, s: ' ' }, ...c])
				];
				const at = `${file}:${x.row.range?.[0]}`;
				const text = flat(whole);
				const m = /In each of the (\S+) parts/u.exec(text);
				const some = /In (?!each )(\S+) of the (\S+) parts/u.exec(text);
				const all = /The same step in each part/u.test(text);
				if (!x.each) {
					if (m || some || all) unlinked.push(`${at} "${text.slice(0, 80)}"`);
					continue;
				}
				said++;
				const { rows, of } = x.each;
				const num = (w: string) => WORD_COUNTS[w] ?? +w;
				const goals = new Set(
					rows.map((y) => data.tacticSteps.find((t) => t.id === y.stepId)?.goalsBefore[0])
				);
				const wrong =
					goals.size !== rows.length ||
					(m && (num(m[1]) !== rows.length || (of != null && of !== rows.length))) ||
					(some && (num(some[1]) !== rows.length || (of != null && of !== num(some[2])))) ||
					(all && of != null && of !== rows.length);
				if (wrong)
					count.push(
						`${at} rows ${rows.length}, record ${of}, goals ${goals.size}: "${text.slice(0, 60)}"`
					);
				// the facts it names, with the parts each is said for: all of them from the words that
				// say it is for each part on, the k-th alone in "In the k-th: …", and those a
				// statement names ("p 0 = true in the third and fourth parts")
				const from = whole.findIndex(
					(p) => p.t === 'text' && /In each of the|^In \S+ of the/u.test(p.s)
				);
				let scope = rows.map((_, k) => k);
				let name: string | undefined;
				for (let i = Math.max(0, from); i < whole.length; i++) {
					const p = whole[i];
					// "In the first: …", "In the first and fourth: …"
					const k = p.t === 'text' ? /^ In the ([\w, ]+): $/u.exec(p.s) : null;
					const ks = k ? k[1].split(/, | and /u).map((w) => ORD.indexOf(w)) : [];
					if (ks.length && ks.every((x) => x >= 0)) scope = ks;
					if (p.t === 'code') {
						const next = whole[i + 1];
						name = next?.t === 'text' && /^(?:: | says )$/u.test(next.s) ? p.s : undefined;
						continue;
					}
					if (p.t !== 'math' || !name) continue;
					const after = whole[i + 1];
					const named = after?.t === 'text' ? /^ in the ([\w, ]+?) parts?/u.exec(after.s) : null;
					const parts = named ? named[1].split(/, | and /u).map((w) => ORD.indexOf(w)) : scope;
					for (const k of parts) {
						const has = known(rows[k]).get(name);
						if (has && !has.has(p.f.text))
							untrue.push(`${at} part ${k + 1}: \`${name}\` is not ${p.f.text}`);
					}
					if (!named) name = undefined;
				}
			}
		}
	}
	it('says something for several parts somewhere', () => {
		expect(said).toBeGreaterThan(50);
	});
	it('“In each of the N parts” is said only with the parts it is said for', () => {
		expect(unlinked).toEqual([]);
	});
	it('N is the number of goals Lean’s record has the step work on, each part one of them', () => {
		expect(count).toEqual([]);
	});
	it('every fact it names has, in each part it speaks for, the statement it prints', () => {
		expect(untrue).toEqual([]);
	});
});
