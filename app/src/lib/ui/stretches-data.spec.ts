/**
 * The stretches of real formulas, built the way the page builds them (the
 * Formula component, typeset, rendered on the server), from two proofs that
 * hold pairs, binders, roots and long names: in every block, the children are
 * stretches (`.nw`), breaks (`<wbr>`) and nothing else, and two stretches are
 * never side by side without a break between them. Two no-wrap boxes that
 * hold MathML may part where they meet in any engine, whatever its fonts.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import {
	allRows,
	asLeanFile,
	boardAfter,
	buildFile,
	type Formula as FormulaT
} from '#lib/derive/index.js';
import Formula from './Formula.svelte';
import { parse, type Node } from './stretches';

const DATA = resolve(import.meta.dirname, '../../../static/data');

/** Every distinct statement of a file's goals and known facts, as the boards draw them. */
function formulasOf(file: string): FormulaT[] {
	const data = asLeanFile(JSON.parse(readFileSync(resolve(DATA, `${file}.json`), 'utf8')));
	const seen = new Map<string, FormulaT>();
	for (const m of buildFile(data))
		for (const r of allRows(m)) {
			let goals;
			try {
				goals = boardAfter(m, r).goals;
			} catch {
				continue;
			}
			for (const g of goals)
				for (const f of [g.target, ...g.facts.map((x) => x.type)])
					if (f.terms?.length && !seen.has(f.text)) seen.set(f.text, f);
		}
	return [...seen.values()];
}

const classOf = (n: Node) =>
	n.k === 'el' ? (/\bclass="([^"]*)"/u.exec(n.open)?.[1] ?? '').split(/\s+/u) : [];
const isNw = (n: Node) => classOf(n).includes('nw');

/** What is wrong in a block's children, and in every block inside it. */
function faults(kids: Node[], where: string, out: string[]) {
	let prev: Node | null = null;
	for (const k of kids) {
		const ok = k.k === 'wbr' || isNw(k) || classOf(k).includes('blk');
		if (!ok) out.push(`${where}: ${k.k === 'el' ? k.open : k.k === 'leaf' ? k.html : 'a mark'}`);
		if (prev && isNw(prev) && isNw(k)) out.push(`${where}: two stretches with no break between`);
		prev = k;
	}
	const walk = (ns: Node[]) => {
		for (const n of ns)
			if (n.k === 'el') {
				if (classOf(n).includes('blk')) faults(n.kids, where, out);
				else walk(n.kids);
			}
	};
	walk(kids);
}

describe('real formulas in stretches', () => {
	for (const file of ['gallery/sensitivity', 'gallery/four-squares', 'gallery/bertrand'])
		it(`${file}: a block holds stretches and breaks, never two stretches side by side`, () => {
			const fs = formulasOf(file);
			expect(fs.length).toBeGreaterThan(50);
			const out: string[] = [];
			let blocks = 0;
			for (const f of fs) {
				const { body } = render(Formula, { props: { f, typeset: true } });
				const nodes = parse(body.replace(/<!--[\s\S]*?-->/gu, ''));
				const root = nodes.find((n) => n.k === 'el' && classOf(n).includes('formula'));
				if (!root || root.k !== 'el') continue;
				blocks++;
				// a formula laid out as a row of boxes (`h :` and its statement) has boxes, not stretches
				if (classOf(root).includes('headed'))
					faults(
						root.kids.flatMap((k) => (k.k === 'el' ? k.kids : [])),
						f.text,
						out
					);
				else faults(root.kids, f.text, out);
			}
			expect(blocks).toBe(fs.length);
			expect(out.slice(0, 10)).toEqual([]);
		});
});
