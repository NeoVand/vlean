/**
 * Every sentence a reading says is whole: none ends with a colon, a list's number is followed by
 * its item, and no sentence stops where a cut left it ("…, each proved below: 1.").
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { readFile } from './read';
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

/** What is wrong with a sentence, or nothing. */
function fault(s: Say): string | undefined {
	const t = flat(s).trim();
	if (!t) return undefined;
	if (/:$/u.test(t)) return 'ends with a colon';
	for (let i = 0; i < s.length; i++) {
		const p = s[i];
		// a list's number: "…: 1. " or "…. 2. " (not "Part 1 of 2.", not "= 41.")
		if (p.t !== 'text' || !/(?:^|:|[^\d.]\.)\s+\d+\.\s*$|^\d+\.\s*$/u.test(p.s)) continue;
		// (its item is a formula, a name, or words that go on from the number: "1. The equation …")
		const next = s[i + 1];
		if (!next || (next.t === 'text' && /^\s/u.test(next.s)))
			return 'a list number not followed by its item';
	}
	if (/[:.]\s+\d+\.\s{2,}[A-Z]/u.test(t)) return 'a list number followed by a sentence';
	if (/(?::|,| and| or| then| first)\s*$/u.test(t)) return 'stops inside a sentence';
	return undefined;
}

describe('every sentence a reading says is whole, over the shelf and the tutorial', () => {
	const bad: string[] = [];
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const file = path.slice(DATA.length + 1);
		for (const it of readFile(data, buildFile(data), { file: 'x' })) {
			if ('fold' in it) continue;
			const check = (
				what: string,
				line: number | undefined,
				s: Say | null | undefined,
				listed = false
			) => {
				if (!s) return;
				const f = fault(s);
				// (a sentence that opens a list shown under it: "it is enough to prove each of these:")
				if (f === 'ends with a colon' && listed) return;
				if (f) bad.push(`${file}:${line} ${what}: ${f}: "${flat(s).trim().slice(-90)}"`);
			};
			const st = it.statement;
			if (st) {
				check('statement', it.block.from, [...st.lead, ...st.say], !!st.start?.length);
				if (st.proof) check('proof', it.block.from, [...st.proof.lead, ...st.proof.say]);
			}
			for (const x of it.steps) {
				const line = x.row.range?.[0];
				check('sentence', line, [...x.lead, ...x.say], x.changed.length > 0);
				for (const c of x.changed) check('changed', line, c);
				check('reason', line, x.reason);
			}
		}
	}
	it('no sentence ends with a colon, leaves a list number without its item, or stops where it was cut', () => {
		if (process.env.WHOLE) writeFileSync(process.env.WHOLE, bad.join('\n'));
		expect(bad).toEqual([]);
	});
});
