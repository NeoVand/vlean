import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	allRows,
	asLeanFile,
	boardAtStep,
	buildFile,
	WORDS,
	type LeanFile,
	type Row
} from './index';
import { lineAtAddress, stateAddress, stateOf, stopsOf } from './selection';
import { stagesAfter } from './stage/replay';

const DATA = resolve(import.meta.dirname, '../../../static/data');
function load(file: string): LeanFile | null {
	const path = resolve(DATA, `${file}.json`);
	return existsSync(path) ? asLeanFile(JSON.parse(readFileSync(path, 'utf8'))) : null;
}

/** The model and the row that starts at a line and column, with chains. */
function rowAt(d: LeanFile, line: number, col: number) {
	for (const m of buildFile(d)) {
		const row = allRows(m).find(
			(r: Row) => r.range?.[0] === line && r.range?.[1] === col && r.chains?.length
		);
		if (row) return { m, row };
	}
	throw new Error(`no chain row at ${line}.${col}`);
}

describe('selection by step', () => {
	const ai = load('AIGenerated');
	it.skipIf(!ai)('machine-written proof, line 36: the state after the second rule', () => {
		const { m, row } = rowAt(ai as LeanFile, 35, 10);
		const stops = stopsOf(row);
		// four lines, each a recorded state: before the first rule, after each of three
		expect(stops.map((s) => [s.line, s.state.side])).toEqual([
			[0, 'before'],
			[1, 'after'],
			[2, 'after'],
			[3, 'after']
		]);
		const st = stateOf(row, { chain: 0, line: 2 });
		if (!st) throw new Error('no state');
		const b = boardAtStep(m, row, st);
		expect(b.row).toBe(row);
		expect(b.goals[0].target.text).toBe(
			'∑ x ∈ Finset.range n, x ^ 3 + n ^ 3 = (∑ x ∈ Finset.range n, x + n) ^ 2'
		);
		expect(b.closed).toBe(false);
		// the board's head names the rule the state follows, as written
		expect(b.at?.text).toBe(row.chains?.[0].reasons[1].text);
		// the rule is written twice in the row: the board counts which one
		expect(b.at?.place).toEqual({ k: 2, of: 3, source: 'rw', hyp: undefined });
		expect(boardAtStep(m, row, stops[1].state).at?.place?.k).toBe(1);
		expect(boardAtStep(m, row, stops[0].state).at?.place).toMatchObject({ k: 1, of: 3 });
		expect(WORDS.ruleAt('after', 2, 3, 'rw')).toBe('rewrite 2 of 3');
		expect(WORDS.ruleAt('before', 1, 3, 'rw')).toBe('the first rewrite');
		// the address is inside the brackets and comes back to the same line
		const a = stateAddress(m, st);
		expect(a).toMatch(/^L35\.\d+$/);
		expect(a).not.toBe('L35.10');
		expect(lineAtAddress(m, a ?? '')).toEqual({ row, ref: { chain: 0, line: 2 } });
		// the line before the first rule has its own address
		const before = stateAddress(m, stops[0].state);
		expect(lineAtAddress(m, before ?? '')?.ref).toEqual({ chain: 0, line: 0 });
		// the stage at the line is laid out, and kept apart from the row's
		const inside = stagesAfter(m, row, st);
		expect(inside).not.toBe(stagesAfter(m, row));
		expect([...inside.keys()]).toEqual([b.goals[0].key]);
	});

	const fl = load('gallery/fermat-little');
	it.skipIf(!fl)('Fermat, line 582: a line of a chain in h puts h at that state', () => {
		const { m, row } = rowAt(fl as LeanFile, 582, 2);
		const c = row.chains?.[0];
		expect(c?.what).toMatchObject({ k: 'hyp', name: 'h' });
		const st = stateOf(row, { chain: 0, line: 1 });
		if (!st) throw new Error('no state');
		const b = boardAtStep(m, row, st);
		const h = b.goals[0].facts.filter((x) => x.name === 'h');
		expect(h.at(-1)?.type.text).toBe('a ^ (p - 1) = 1');
		const st0 = stateOf(row, { chain: 0, line: 0 });
		const b0 = st0 ? boardAtStep(m, row, st0) : null;
		expect(b0?.goals[0].facts.filter((x) => x.name === 'h').at(-1)?.type.text).toBe(
			'a ^ (Fintype.card (ZMod p) - 1) = 1'
		);
	});
});
