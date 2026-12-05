/**
 * A long term does not belong in a sentence: no sentence on the shelf, in the tutorial or in the
 * benchmark files quotes more than 60 characters of Lean. A long term is said by the facts it is
 * built from (`read.ts`, `unlong`), and the Lean beside the sentence holds the whole of it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { LONG, readFile, type ReadBlock } from './read';
import type { Say } from './sentences';

const DATA = resolve(import.meta.dirname, '../../../static/data');
const json = (dir: string) =>
	readdirSync(`${DATA}/${dir}`)
		.filter((f) => f.endsWith('.json') && f !== 'index.json')
		.map((f) => (dir ? `${dir}/${f}` : f));
const FILES = [...json(''), ...json('gallery'), ...json('learn')];

function says(b: ReadBlock): Say[] {
	const out: Say[] = [];
	if (b.command) out.push(b.command);
	if (b.statement) {
		out.push(b.statement.lead, b.statement.say, ...(b.statement.start ?? []));
		const p = b.statement.proof;
		if (p) out.push(p.lead, p.say, ...p.why.flatMap((w) => [w.say, w.more]));
	}
	for (const s of b.steps)
		out.push(s.lead, s.say, ...s.changed, ...s.why.flatMap((w) => [w.say, w.more]));
	return out;
}

describe('a long term is not quoted in a sentence', () => {
	it.each(FILES)('%s', (f) => {
		const d = asLeanFile(JSON.parse(readFileSync(`${DATA}/${f}`, 'utf8')));
		const long: string[] = [];
		for (const b of readFile(d, buildFile(d), { file: f }))
			if (!('fold' in b))
				for (const say of says(b))
					for (const p of say)
						if (p.t === 'code' && Array.from(p.s).length > LONG)
							long.push(`${b.block.from}: ${p.s}`);
		expect(long).toEqual([]);
	});
});
