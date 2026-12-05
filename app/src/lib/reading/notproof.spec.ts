/**
 * Lean that is not a proof (a definition, a type, a notation, an instance) is never read with a
 * proof's words, over every data file; and the benchmark page of these kinds is pinned whole.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import type { LeanFile } from '#lib/derive/index.js';
import { contentsName } from './kinds';
import { readFile, type ReadBlock } from './read';
import type { Say } from './sentences';

const DATA = resolve(import.meta.dirname, '../../../static/data');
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
const load = (path: string): LeanFile | null => {
	const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
	return raw && Array.isArray(raw.declarations) ? asLeanFile(raw) : null;
};
/** A lead and its sentence, as the page sets them: a space between, unless the sentence starts with one or with a stop. */
const join = (a: string, b: string) => (!a || /^[\s,.:;]/u.test(b) ? a + b : `${a} ${b}`);
const flat = (s: Say) =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? `\`${p.s}\`` : p.s)).join('');

/** Every sentence of a block, with its lead. */
function said(b: ReadBlock): string[] {
	const out: string[] = [];
	if (b.command) out.push(flat(b.command));
	if (b.statement) {
		out.push(join(flat(b.statement.lead), flat(b.statement.say)));
		for (const s of b.statement.start ?? []) out.push(flat(s));
		if (b.statement.proof)
			out.push(join(flat(b.statement.proof.lead), flat(b.statement.proof.say)));
	}
	for (const s of b.steps) {
		out.push(join(flat(s.lead), flat(s.say)));
		for (const c of s.changed) out.push(flat(c));
	}
	return out;
}

describe('Lean that is not a proof', () => {
	it('is never read with a proof’s words, on any page', () => {
		const wrong: string[] = [];
		for (const path of files()) {
			const data = load(path);
			if (!data) continue;
			const file = path.slice(DATA.length + 1);
			const decls = new Map(data.declarations.map((d) => [d.name, d]));
			for (const it of readFile(data, buildFile(data), { file: 'x' })) {
				if ('fold' in it) continue;
				for (const s of said(it))
					if (/«|ParserDescr|is defined here/u.test(s)) wrong.push(`${file}:${it.block.from} ${s}`);
				const d = it.block.decl ? decls.get(it.block.decl) : undefined;
				if (!d || d.isProof !== false) continue;
				if (it.unread || it.block.bodyUnread) wrong.push(`${file}:${it.block.from} unread`);
				for (const s of it.steps)
					// a proof standing inside it (a law proved `by`, `decreasing_by`) reads as a proof
					if (s.row.origin !== 'tactic' && ['conclusion', 'take', 'fact'].includes(s.kind))
						wrong.push(`${file}:${s.row.range?.[0]} ${s.kind}: ${flat(s.lead)} ${flat(s.say)}`);
			}
			for (const d of data.declarations) {
				const n = contentsName(data, d);
				// nor a name Lean made up for an instance: it is listed by what it gives
				if (n && /[«»]|(?:^|\.)inst[A-Z]/u.test(n)) wrong.push(`${file}: contents ${n}`);
			}
		}
		expect(wrong).toEqual([]);
	}, 60_000);

	it('reads the Kinds page line by line', () => {
		const data = load(`${DATA}/Kinds.json`)!;
		const out: string[] = [];
		for (const it of readFile(data, buildFile(data), { file: 'Kinds' })) {
			if ('fold' in it) continue;
			for (const s of said(it)) out.push(`${it.block.from}: ${s}`);
		}
		if (process.env.PIN) writeFileSync(process.env.PIN, out.join('\n'));
		expect(out.join('\n')).toBe(KINDS);
	});
});

const KINDS = `5: The file builds on the library files named here: what they define and prove can be used below.
7: From here to \`end Kinds\`, each new name gets \`Kinds.\` in front, and a name that begins with \`Kinds.\` can be written without it.
10: Definition. \`sumTo\` takes a natural number and gives a natural number.
10: \`sumTo\` is used inside its own definition, each time on a smaller number, so working it out always ends.
11: For 0, the value is 0.
12: For n + 1, the value is sumTo n + (n + 1).
15: Definition. For every natural number n, \`halve n\` is defined as if h : n < 2 then 0 else halve (n - 2) + 1. It is a natural number.
15: The author tells Lean what gets smaller at each use of \`halve\` inside itself: n.
15: Lean must be shown that it does get smaller. Left to prove: n - 2 < n.
15: Lean checks this by calculation (\`omega\`), using \`h\`.
21: Definition. For every natural number n, \`double n\` is defined as 2 * n. It is a natural number.
23: Short name. \`Pair\` is a short name for ℕ × ℕ. It is a type.
26: New type. \`Tree\` is a new type with 2 forms, listed below. Every value of it is exactly one of them.
27: Form. \`leaf\`.
28: Form. \`node left value right\`, built from left of type Tree α, value of type α and right of type Tree α.
31: New statement. \`Le3\` is a new statement about two natural numbers. It holds exactly when the rules below make it hold.
32: Rule \`refl\`. For every natural number n, Le3 n n.
33: Rule \`step\`. For all natural numbers n and m, if Le3 n m, then Le3 n (m + 1).
35: Notation. From here on, \`a ≼ b\` is written for Le3 a b. The number says how tightly the notation holds its neighbours; a reader can pass over it.
37: New type. A \`Point\` is a record with the fields below.
38: Field \`x\`: an integer.
39: Field \`y\`: an integer; 0 unless another is given.
42: New type. A \`PosPoint\` is a \`Point\` with the fields below added.
43: Law \`pos\`: 0 < x. Whoever builds a PosPoint has to prove it.
45: New structure a type can have. For every type α, a \`Size α\` is a record with the fields below. Where one is needed, Lean finds it by itself.
46: Field \`size\`: a function that takes a value of type α and gives a natural number.
48: Instance. This gives Size ℕ. Lean finds it on its own wherever it is needed.
49: Field \`size\`: for every natural number n, the value is n.
51: Instance. For every type α that has a Size, this gives Size (List α). Lean finds it on its own wherever it is needed.
52: Field \`size\`: for every l of type List α, the value is (List.map Size.size l).sum.
54: New type. \`Colour\` is a new type with 2 forms, listed below. Every value of it is exactly one of them.
55: Forms. \`red\` and \`green\`.
56: Made by Lean. Lean writes two instances for \`Colour\` by itself: DecidableEq Colour and Repr Colour.
58: The definitions from here to \`end\` may use one another.
59: Definition. \`isEven\` takes a natural number and gives a value of type Bool.
59: \`isEven\` and \`isOdd\` are used inside one another's definitions, each time on a smaller number, so working them out always ends.
60: For 0, the value is true.
61: For n + 1, the value is isOdd n.
62: Definition. \`isOdd\` takes a natural number and gives a value of type Bool.
63: For 0, the value is false.
64: For n + 1, the value is isEven n.
65: The \`mutual\` block ends here.
67: Definition. For every natural number n, \`sumSquares n\` is defined as go n 0. It is a natural number.
69: Helper. \`go\` is defined for \`sumSquares\` alone. It takes two natural numbers and gives a natural number. \`go\` is used inside its own definition, each time on a smaller number, so working it out always ends.
69: For 0 and acc, the value is acc.
71: For k + 1 and acc, the value is go k (acc + (k + 1) ^ 2).
73: Theorem. For every natural number n, 2 * sumTo n = n * (n + 1).
73: At the start we know n. Left to prove: 2 * sumTo n = n * (n + 1).
74: Induction on \`n\`. Two cases: 0, and the step from a number to the next.
75: Case 0. Left to prove: 2 * sumTo 0 = 0 * (0 + 1). Lean checks this by working out both sides: they are the same (\`rfl\`).
76: Step from k to k + 1. We know k and \`ih\`: 2 * sumTo k = k * (k + 1) (the induction hypothesis). Left to prove: 2 * sumTo (k + 1) = (k + 1) * (k + 1 + 1).
76: Rewrite three times, one rule after another. The right side stays (k + 1) * (k + 1 + 1) throughout.
76: 1. \`sumTo\`: its definition, written out. Left side: 2 * (sumTo k + (k + 1)).
76: 2. \`Nat.mul_add\`: n * (m + k) = n * m + n * k. Left side: 2 * sumTo k + 2 * (k + 1).
76: 3. \`ih\`: 2 * sumTo k = k * (k + 1). Left side: k * (k + 1) + 2 * (k + 1).
76: Lean checks this by calculation (\`ring\`).
78: Theorem. sumTo 2 = 3.
79: Rewrite three times, one rule after another. The right side stays 3 throughout.
79: 1. \`sumTo\`: its definition, written out. Left side: sumTo 1 + (1 + 1).
79: 2. \`sumTo\`: its definition, written out. Left side: sumTo 0 + (0 + 1) + (1 + 1).
79: 3. \`sumTo\`: its definition, written out. Left side: 0 + (0 + 1) + (1 + 1). After this, what was left to prove holds as it stands.
82: Theorem. For every natural number n, isEven (2 * n) = true.
83: Case 0. Lean checks this by working out both sides (rfl).
83: Case n + 1. Left to prove: isEven (2 * (n + 1)) = true.
85: Rewrite three times, one rule after another. The right side stays true throughout.
85: 1. The equation 2 * (n + 1) = 2 * n + 1 + 1, which Lean checks (\`ring\`). Left side: isEven (2 * n + 1 + 1).
85: 2. \`isEven\`: its definition, written out. Left side: isOdd (2 * n + 1).
85: 3. \`isOdd\`: its definition, written out. Left side: isEven (2 * n).
86: Conclusion. This is \`isEven_two_mul\`, used for \`n\`.
88: Example. 1 ≼ 3.
88: Conclusion. This is \`Kinds.Le3.step\`, used for 1 ≼ 2.
90: Notation. From here on, \`‖t‖ₜ\` is written for Tree.node Tree.leaf t Tree.leaf.
92: New word. From here on, \`triv\` in a proof stands for \`first | rfl | simp\`.
94: Example. double 2 = 4.
94: Lean sees this at once.
96: Lean is asked to work out sumTo 4. Its answer: 10.
97: Lean is asked for the type of @Tree.node. Its answer: {α : Type} → Tree α → α → Tree α → Tree α.
98: Lean is asked to work out halve 9. Its answer: 4.
99: Lean is asked to show how \`sumTo\` is defined.
101: The namespace \`Kinds\` ends here.`;
