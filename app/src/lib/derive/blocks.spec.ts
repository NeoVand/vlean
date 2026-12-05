import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from './index';
import { blocksOf } from './blocks';

const DATA = resolve(import.meta.dirname, '../../../static/data');

/** Every data file on the shelf: gallery, books, benchmarks. */
function dataFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		if (statSync(p).isDirectory()) return dataFiles(p);
		return f.endsWith('.json') && f !== 'index.json' ? [p] : [];
	});
}

function load(path: string) {
	const raw = JSON.parse(readFileSync(path, 'utf8')) as { schema?: unknown };
	return typeof raw?.schema === 'string' ? asLeanFile(raw) : null;
}

describe('blocks', () => {
	const files = dataFiles(DATA)
		.map((p) => ({ p, d: load(p) }))
		.filter((x) => x.d);
	it('reads every data file', () => {
		expect(files.length).toBeGreaterThan(20);
	});
	for (const { p, d } of files) {
		it(`gives the source back: ${p.slice(DATA.length + 1)}`, () => {
			const blocks = blocksOf(d!, buildFile(d!));
			expect(blocks.map((b) => b.text).join('')).toBe(d!.source);
			// in order, every line once
			blocks.forEach((b, i) => {
				expect(b.to).toBeGreaterThanOrEqual(b.from);
				if (i) expect(b.from).toBe(blocks[i - 1].to + 1);
			});
		});
	}

	// the page lists a block's steps by their id; the same id twice and the page does not open
	// (Kinds: `deriving DecidableEq, Repr`, and a function with a `go` under `where`)
	it('gives every step a place once, in every data file', () => {
		const twice: string[] = [];
		for (const { p, d } of files) {
			const seen = new Set<string>();
			for (const b of blocksOf(d!, buildFile(d!)))
				for (const r of b.rows) {
					if (seen.has(r.id)) twice.push(`${p.slice(DATA.length + 1)} line ${b.from}: ${r.id}`);
					seen.add(r.id);
				}
		}
		expect(twice).toEqual([]);
	});

	it("cuts Euclid's proof into its steps", () => {
		const d = load(join(DATA, 'gallery/infinitely-many-primes.json'))!;
		const blocks = blocksOf(d, buildFile(d)).filter((b) => b.decl === 'Nat.exists_infinite_primes');
		expect(blocks.map((b) => b.kind)).toEqual([
			'statement',
			'step',
			'step',
			'step',
			'step',
			'step',
			'step',
			'step',
			'step'
		]);
		// `le_of_not_ge fun h =>`: the claim and the supposition, one block
		const claim = blocks.find((b) => b.text.includes('have np'))!;
		expect(claim.rows.map((r) => r.move)).toEqual(['claim', 'suppose']);
		expect(claim.to - claim.from).toBe(1);
		expect(blocks.find((b) => b.text.includes('h₁'))!.depth).toBe(2);
	});

	it('keeps a run of imports in one block, blank lines included', () => {
		const d = load(join(DATA, 'gallery/bertrand.json'))!;
		const cmds = blocksOf(d, buildFile(d)).filter((b) => b.kind === 'command' && b.from < 14);
		expect(cmds.map((b) => [b.word, b.from])).toEqual([
			['module', 6],
			['public', 8],
			['import', 11]
		]);
	});

	it("reads Cantor's supposition on the statement's line", () => {
		const d = load(join(DATA, 'gallery/cantor.json'))!;
		const st = blocksOf(d, buildFile(d)).find((b) => b.kind === 'statement')!;
		expect(st.rows.map((r) => r.move)).toEqual(['suppose']);
	});
});
