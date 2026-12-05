/**
 * A definition written by cases (`fun | 0 => a | n + 1 => b`): Lean puts a `match` at the `fun`'s
 * own range. Each arm is a case of its own, at its own line, labelled with its own expected type;
 * no arm is flattened into the `fun` as its body.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile, type Row } from './index';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const model = (file: string, name: string) => {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
	const m = buildFile(data).find((x) => x.decl.name === name);
	if (!m) throw new Error(`no ${name}`);
	return m;
};
const flat = (rs: Row[]): Row[] => rs.flatMap((r) => [r, ...flat(r.children ?? [])]);

describe('a definition by cases', () => {
	it('Sensitivity.e: one case per arm, each at its line with its type', () => {
		const m = model('gallery/sensitivity', 'Sensitivity.e');
		expect(m.rows).toHaveLength(1);
		const split = m.rows[0];
		expect(split.move).toBe('split');
		expect(split.label?.text).toBe('Q x✝ → V x✝');
		const cases = split.children ?? [];
		expect(cases.map((c) => [c.caseTag, c.range?.[0], c.label?.text])).toEqual([
			['0', 184, 'Q 0 → V 0'],
			['Nat.succ _', 185, 'Q n✝.succ → V n✝.succ']
		]);
		// the 0 arm's own `fun _ => (1 : ℝ)` is a row, under its case
		expect(flat(cases[0].children ?? []).map((r) => [r.range?.[0], r.label?.text])).toEqual([
			[184, 'V 0'],
			[184, 'V 0']
		]);
		// no row on line 184 carries the succ arm's type
		for (const r of flat(m.rows))
			if (r.range?.[0] === 184) expect(r.label?.text).not.toContain('succ');
	});

	it('Sensitivity.ε: an arm whose value is on the line below stands at its pattern’s line', () => {
		const m = model('gallery/sensitivity', 'Sensitivity.ε');
		const cases = m.rows[0].children ?? [];
		expect(cases.map((c) => [c.caseTag, c.range?.[0]])).toEqual([
			['0, _', 193],
			['Nat.succ _, p', 194]
		]);
		expect(cases[1].lean.startsWith('| Nat.succ _, p =>')).toBe(true);
	});

	it('a theorem by cases with a tactic arm keeps its term arm', () => {
		const m = model('Kinds', 'Kinds.isEven_two_mul');
		expect(flat(m.rows).some((r) => r.origin !== 'tactic' && r.lean === 'rfl')).toBe(true);
	});
});
