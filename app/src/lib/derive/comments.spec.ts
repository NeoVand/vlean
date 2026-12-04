import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from './index';
import { commentsOf, planOf } from './comments';

const GALLERY = resolve(import.meta.dirname, '../../../static/data/gallery');
const load = (file: string) =>
	buildFile(asLeanFile(JSON.parse(readFileSync(resolve(GALLERY, file), 'utf8'))));

describe("the author's plan (polish.md, part 2)", () => {
	const here = existsSync(resolve(GALLERY, 'four-squares.json'));
	it.skipIf(!here)('takes the comment before the first step, as written', () => {
		const m = load('four-squares.json').find((d) => d.decl.name === 'Nat.sum_four_squares')!;
		expect(planOf(m)).toBe(
			'The proof is by induction on prime factorization. The case of prime `n` was proved above,\n' +
				'the inductive step follows from `Nat.euler_four_squares`.'
		);
		// and it is not placed on a row as well
		expect(
			[...commentsOf(m).values()].flat().some((w) => w.text.includes('induction on prime'))
		).toBe(false);
	});
	it.skipIf(!here)('counts the proofs on the shelf that gain a plan', () => {
		const gained: string[] = [];
		for (const f of readdirSync(GALLERY).filter((f) => f.endsWith('.json') && f !== 'index.json'))
			for (const m of load(f)) if (planOf(m)) gained.push(`${f}:${m.decl.name}`);
		console.log(gained.length, gained.join('\n'));
		expect(gained).toContain('four-squares.json:Nat.sum_four_squares');
	});
});
