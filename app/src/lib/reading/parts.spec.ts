/**
 * "Part k of n" counts the goals the step that made the part left, by Lean's record, never the
 * part headers written beside it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { readFile } from './read';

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

	it('Sensitivity 305: a `repeat` inside `all_goals` works on its part’s goal, and is not counted', () => {
		expect(
			leads('gallery/sensitivity')
				.get(305)
				?.every((s) => !/ of /u.test(s))
		).toBe(true);
	});
});
