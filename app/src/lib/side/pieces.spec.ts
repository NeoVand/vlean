import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile } from '#lib/derive/index.js';
import { subtermIndex } from './pieces';

const DATA = resolve(import.meta.dirname, '../../../static/data');

describe('the pieces of the reading’s formulas', () => {
	it('finds a part of a statement as a sub-term of the statement', () => {
		const d = asLeanFile(JSON.parse(readFileSync(`${DATA}/gallery/bertrand.json`, 'utf8')));
		const ix = subtermIndex(d);
		const part = 'x * (2 * x) ^ √(2 * x) * 4 ^ (2 * x / 3) ≤ 4 ^ x';
		const terms = ix.get(part)!;
		expect(terms).toBeDefined();
		expect(terms[0]).toMatchObject({ s: 0, e: Array.from(part).length, head: 'LE.le' });
		// without its brackets too
		expect(ix.get('2 * x / 3')?.[0]).toMatchObject({ s: 0, e: 9 });
	});
});
