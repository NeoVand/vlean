import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile, buildFile } from '#lib/derive/index.js';
import { readFile, type ReadBlock } from './read';
import { prop, type Say } from './sentences';

/**
 * Every theorem the site reads keeps its conditions: each named hypothesis of
 * the declaration (Lean's own list of its parameters) is said in the theorem's
 * own sentence. (Not "At the start we know": a term proof has no start, and the
 * sentence must be true on its own.)
 */
const DATA = resolve(import.meta.dirname, '../../../static/data');
const flat = (s: Say) =>
	s
		.map((p) => (p.t === 'math' ? p.f.text : p.s))
		.join('')
		.replace(/\s+/gu, '');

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

/**
 * The atoms of a condition: what is left when its logic (∀, ∃, ∧, ∨, →, ↔, ¬) is
 * taken away. A bounded binder (`∀ n < 20,`) keeps its bound as an atom. A
 * condition said in words is found when each atom is.
 */
function atoms(type: string): string[] {
	const out: string[] = [];
	const rest = type
		.replace(/\s+/gu, ' ')
		.replace(/[∀∃]\s*\{?([^,{}()]*?\s(?:<|≤|>|≥|∈|∉|≠|⊆)\s[^,]*?)\}?,/gu, (_, b: string) => {
			out.push(b);
			return '|';
		})
		.replace(/[∀∃][^,]*,/gu, '|');
	for (const part of rest.split(/\||∧|∨|→|↔/u)) {
		const a = part
			.trim()
			.replace(/^¬/u, '')
			.replace(/^\((.*)\)$/u, '$1')
			.trim();
		if (a) out.push(a);
	}
	return out;
}

export function lostConditions(): { file: string; decl: string; hyp: string; said?: string }[] {
	const lost: { file: string; decl: string; hyp: string; said?: string }[] = [];
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const items = readFile(data, buildFile(data), { file: 'x' }).filter(
			(x): x is ReadBlock => !('fold' in x)
		);
		for (const it of items) {
			const st = it.statement;
			if (!st || (st.kind !== 'theorem' && st.kind !== 'example') || !it.block.decl) continue;
			const decl = data.declarations.find((d) => d.name === it.block.decl);
			const params = (decl?.info as { parameters?: { parameters?: string[] } } | undefined)
				?.parameters?.parameters;
			if (!params) continue;
			const said = flat(st.say);
			for (const id of params) {
				const h = data.hyps[id];
				if (!h || !h.isProp || h.inaccessible || h.isInstImplicit) continue;
				const words = flat(prop(h.type));
				if (said.includes(words) || said.includes(h.type.replace(/\s+/gu, ''))) continue;
				if (
					atoms(h.type).every(
						(a) => said.includes(a.replace(/\s+/gu, '')) || said.includes(flat(prop(a)))
					)
				)
					continue;
				lost.push({
					file: path.slice(DATA.length + 1),
					decl: decl!.name,
					hyp: `${h.userName} : ${h.type}`,
					said
				});
			}
		}
	}
	return lost;
}

describe('a theorem keeps its conditions', () => {
	// it reads every data file: a few seconds alone, more when the whole suite runs beside it
	it(
		'says every named hypothesis in the theorem’s sentence, in every file the site reads',
		{ timeout: 60_000 },
		() => {
			const lost = lostConditions();
			expect(lost, JSON.stringify(lost, null, 1)).toEqual([]);
		}
	);
});
