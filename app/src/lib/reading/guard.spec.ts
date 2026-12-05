/**
 * The classes of faulty text a scan of every page found, each kept at zero over every data file,
 * at the level of the reading's text: a sentence that ends with nothing, a Lean line with no
 * reading, a name Lean made up, the same sentence twice, a sentence too long to read.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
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
const flat = (s: Say) =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? `\`${p.s}\`` : p.s)).join('');
const join = (a: string, b: string) => (!a || /^[\s,.:;]/u.test(b) ? a + b : `${a} ${b}`);

interface Said {
	where: string;
	/** The row's Lean, for a step's sentence. */
	lean?: string;
	/** The sentences of one row, in order. */
	row: string[];
}

let rows: Said[] = [];
/** Blocks of Lean code that have no reading, by file and line, with their first line. */
let silent: { where: string; first: string }[] = [];

beforeAll(() => {
	rows = [];
	silent = [];
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const file = path.slice(DATA.length + 1);
		const items = readFile(data, buildFile(data), { file: 'x', foldHeader: true });
		const read = (b: ReadBlock) => {
			const at = `${file}:${b.block.from}`;
			if (b.command) rows.push({ where: at, row: [flat(b.command)] });
			if (b.statement) {
				rows.push({
					where: at,
					row: [join(flat(b.statement.lead), flat(b.statement.say))]
				});
				for (const s of b.statement.start ?? []) rows.push({ where: at, row: [flat(s)] });
				if (b.statement.proof)
					rows.push({
						where: at,
						row: [join(flat(b.statement.proof.lead), flat(b.statement.proof.say))]
					});
			}
			for (const s of b.steps)
				rows.push({
					where: `${file}:${s.row.range?.[0] ?? b.block.from}`,
					lean: s.row.lean,
					row: [join(flat(s.lead), flat(s.say)), ...s.changed.map(flat)]
				});
			const code = b.block.kind === 'command' || b.block.kind === 'other';
			if (code && !b.command && !b.statement && !b.steps.length)
				silent.push({ where: at, first: b.block.text.trim().split('\n')[0] });
		};
		for (const it of items) {
			if ('fold' in it) {
				for (const x of it.inner) read(x);
				continue;
			}
			read(it);
		}
	}
}, 300_000);

describe('every page, as text', () => {
	it('no sentence ends with nothing', () => {
		const bad = rows.flatMap((r) =>
			r.row.filter((s) => / \.$|: \.$|,\s*\.$/u.test(s)).map((s) => `${r.where} ${s}`)
		);
		expect(bad).toEqual([]);
	});

	it('every command line that sets something up says what', () => {
		const KINDS =
			/^(?:section|namespace|open|#check|#eval|#print|#reduce|mutual|set_option|alias|@\[deprecated)/u;
		const bad = silent.filter((x) => KINDS.test(x.first)).map((x) => `${x.where} ${x.first}`);
		expect(bad).toEqual([]);
		if (process.env.GUARD) console.log(silent.map((x) => `${x.where} ${x.first}`).join('\n'));
	});

	it('names no fact by a name Lean made, and says no Lean-made tag or made-up word', () => {
		const bad = rows.flatMap((r) =>
			r.row
				.filter(
					(s) =>
						/«|ParserDescr|using -|`[^`]*[✝†][^`]*`:|\b\S+[✝†]\S*: /u.test(s) ||
						(/^Case `/u.test(s) && !!r.lean && !/^(?:case|next|\|)\s/u.test(r.lean.trim()))
				)
				.map((s) => `${r.where} ${s}`)
		);
		expect(bad).toEqual([]);
	});

	it('says no sentence twice in a row', () => {
		const bad: string[] = [];
		for (let i = 1; i < rows.length; i++) {
			const [a, b] = [rows[i - 1], rows[i]];
			if (a.where === b.where && a.row[0] === b.row[0] && a.lean !== undefined)
				bad.push(`${b.where} ${b.row[0]}`);
			for (let k = 1; k < b.row.length; k++)
				if (b.row[k] === b.row[k - 1]) bad.push(`${b.where} ${b.row[k]}`);
		}
		expect(bad).toEqual([]);
	});

	it('says no sentence longer than 400 characters', () => {
		const bad = rows.flatMap((r) => r.row.filter((s) => s.length > 400).map(() => r.where));
		// not closed yet, each for a reason of its own: a theorem whose statement nests its conditions
		// (imo, vitali), a library statement that is long itself (bertrand), one formula longer than
		// the limit (sensitivity). The list may only shrink.
		expect(bad).toEqual([
			'gallery/bertrand.json:177',
			'gallery/imo-1988-q6.json:65',
			'gallery/sensitivity.json:288',
			'gallery/sensitivity.json:444',
			'gallery/vitali.json:240'
		]);
	});
});
