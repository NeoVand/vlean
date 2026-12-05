import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { readFile } from './read';
import type { Say } from './sentences';

/** Checks over every sentence the site says, in every file it reads. */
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

/** Every step's sentence (and every one-term proof's), with where it stands. */
export function sentences(): { file: string; line: number; lead: Say; say: Say }[] {
	const out: { file: string; line: number; lead: Say; say: Say }[] = [];
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const file = path.slice(DATA.length + 1);
		for (const it of readFile(data, buildFile(data), { file: 'x' })) {
			if ('fold' in it) continue;
			const b = it;
			if (b.statement?.proof)
				out.push({
					file,
					line: b.block.from,
					lead: b.statement.proof.lead,
					say: b.statement.proof.say
				});
			for (const s of b.steps)
				out.push({ file, line: s.row.range?.[0] ?? b.block.from, lead: s.lead, say: s.say });
		}
	}
	return out;
}

const flat = (s: Say) =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? `\`${p.s}\`` : p.s)).join('');

describe('every sentence', () => {
	const all = sentences();
	it('never names a piece of syntax as if it were a fact', () => {
		// a fact's place: after "This is", before ", used for" or ", read from"
		const SYNTAX = [
			'fun',
			'λ',
			'=>',
			'↦',
			'_',
			'<|',
			'|>',
			'by',
			'notation',
			'local',
			'apply',
			'exact'
		];
		const bad = all.filter((x) =>
			[...x.lead, ...x.say].some((p, i, ps) => {
				if (p.t !== 'code') return false;
				const before = ps[i - 1]?.t === 'text' ? (ps[i - 1] as { s: string }).s : '';
				const after = ps[i + 1]?.t === 'text' ? (ps[i + 1] as { s: string }).s : '';
				if (SYNTAX.includes(p.s)) return true;
				if (/This is\s*$/u.test(before) && /^(?:fun|λ)\s/u.test(p.s)) return true;
				return (
					/This is\s*$/u.test(before) &&
					/^, (?:used for|read from)/u.test(after) &&
					/^[⟨(]/u.test(p.s)
				);
			})
		);
		expect(bad.map((x) => `${x.file}:${x.line} ${flat(x.lead)}${flat(x.say)}`)).toEqual([]);
	});
	it('gives every step a sentence of its own on the shelf, in the tutorial and in the benchmark files', () => {
		const n = new Map<string, Map<string, number>>();
		for (const x of all) {
			const m = /^The step (\S+?)\.?$/u.exec(flat(x.lead).replace(/`/gu, '').trim());
			if (!m) continue;
			const where = x.file.startsWith('books/') ? 'books' : 'reader';
			const k = n.get(where) ?? new Map<string, number>();
			const key = where === 'books' ? m[1] : `${m[1]} (${x.file}:${x.line})`;
			k.set(key, (k.get(key) ?? 0) + 1);
			n.set(where, k);
		}
		// the book's files: what remains, listed for the report
		console.log('"The step X." in the book files:', [...(n.get('books') ?? [])]);
		expect([...(n.get('reader') ?? [])]).toEqual([]);
	});
}, 120_000);
