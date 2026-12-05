/**
 * The classes of faulty text a scan of every page found, each kept at zero over every data file,
 * at the level of the reading's text: a sentence that ends with nothing, a Lean line with no
 * reading, a name Lean made up, the same sentence twice, a sentence too long to read.
 */
import { tokenize } from './lean-tokens';
import { Painter } from './colours';
import GLUE from './lean-glue.json';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
	asLeanFile,
	boardAfter,
	buildFile,
	termIndex,
	type ProofModel,
	type Row,
	type Term
} from '#lib/derive/index.js';
import {
	attributesIn,
	codeOnly,
	introducedIn,
	printedFormulas,
	readFile,
	type ReadBlock
} from './read';
import { SYMBOL_BY_KEY, symbolsInSource, symbolsPrinted } from './symbols';
import { contentsName, madeWord, sharedNamespace } from './kinds';
import WORDS from './lean-words.json';
import ATTRS from './lean-attributes.json';
import { knownFact, knownLine, text, type Say } from './sentences';

/** A text matched as it is, in a regular expression with the `u` flag (`convert!`, `by_cases!`). */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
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
	/** The step's kind, the declaration it stands in, the file's namespace and own names. */
	kind?: string;
	decl?: string;
	own?: Set<string>;
	ns?: string;
	made?: Set<string>;
	/** The row's Lean, for a step's sentence. */
	lean?: string;
	/** The source line the row starts on. */
	line?: string;
	/** The sentences of one row, in order. */
	row: string[];
}

let rows: Said[] = [];
/** Every piece of reading as it is set, by where it stands, for measuring its sentences. */
let says: { where: string; say: Say }[] = [];
/** Blocks of Lean code that have no reading, by file and line, with their first line. */
let silent: { where: string; first: string }[] = [];
/** Each file: the attributes its Lean holds, and the notes on words its reading gives. */
let files10: { file: string; attrs: string[]; words: Set<string> }[] = [];
/** Each block: its text and the notes on words its reading gives there. */
let blockWords: { where: string; text: string; words: string[] }[] = [];
/**
 * Per page: the Lean words its read Lean shows (a keyword, or a step's word the painter cannot
 * read as a name), where first; the words it notes; and, per block, each noted word's paints.
 */
let wordPages: {
	file: string;
	shown: Map<string, string>;
	noted: Set<string>;
	blocks: { where: string; text: string; words: string[]; paints: Map<string, string[]> }[];
}[] = [];
/** Each page: the symbol notes it gives, the words it notes, the symbols it meets, and the pieces it prints. */
/**
 * Each page's sentences in order, by declaration, each marked as shown at "Steps" or not, with the
 * facts of each declaration (from Lean's record of what is in scope at its steps) and the facts its
 * own signature binds.
 */
let stepsPages: {
	file: string;
	decls: {
		name: string;
		facts: Set<string>;
		bound: Set<string>;
		says: { say: Say; shown: boolean; where: string }[];
	}[];
}[] = [];
let symbolPages: {
	file: string;
	notes: string[];
	folded: string[];
	words: Set<string>;
	met: string[];
	unshown: number;
	pieces: { text: string; terms: Term[] }[];
}[] = [];
/** Every line of every "Known here" list, at every step, by where it stands. */
let knownLines: { where: string; line: string }[] = [];
/** Blocks whose Lean, or whose proof, the page marks as not read yet. */
let notRead: string[] = [];
/** Blocks of a proof's Lean that start a step and have no reading at all. */
let emptySteps: string[] = [];
/** Formulas a step's sentence says that belong to the state after the row above, not to Lean's record of the step. */
let strayBefore: string[] = [];
const modelOfRow = new Map<Row, ProofModel>();
const squash = (t: string) => t.replace(/\s+/gu, ' ').trim();
/** Steps whose proof used a fact (Lean's `directFVars`) that neither their sentence nor their Why names. */
let unsaidFacts: string[] = [];

beforeAll(() => {
	rows = [];
	says = [];
	silent = [];
	files10 = [];
	knownLines = [];
	notRead = [];
	emptySteps = [];
	unsaidFacts = [];
	strayBefore = [];
	blockWords = [];
	wordPages = [];
	symbolPages = [];
	stepsPages = [];
	for (const path of files()) {
		const raw = JSON.parse(readFileSync(path, 'utf8')) as { declarations?: unknown } | null;
		if (!raw || !Array.isArray(raw.declarations)) continue;
		const data = asLeanFile(raw);
		const file = path.slice(DATA.length + 1);
		const models = buildFile(data);
		const items = readFile(data, models, { file: 'x', foldHeader: true });
		// the row written above each row, as a state was once read: the rows in order, a term's at its level
		const above = new Map<Row, Row>();
		for (const m of models) {
			const flat: Row[] = [];
			const walk = (rs: Row[]) => {
				for (const r of rs) {
					flat.push(r);
					walk(r.children ?? []);
				}
			};
			walk(m.rows);
			flat.forEach((r) => {
				const all = r.origin === 'tactic' ? flat : m.rows;
				const k = all.indexOf(r);
				if (k > 0) above.set(r, all[k - 1]);
			});
			for (const r of flat) modelOfRow.set(r, m);
		}
		const tacticOf = new Map(data.tacticSteps.map((t) => [t.id, t]));
		/** Every formula Lean's record holds at a tactic step, before it and after it, as printed. */
		const recordAt = (id: number) => {
			const t = tacticOf.get(id);
			const out = new Set<string>();
			for (const g of [...(t?.goalsBefore ?? []), ...(t?.goalsAfter ?? [])]) {
				const goal = data.goals[g];
				if (!goal) continue;
				out.add(squash(goal.type));
				for (const h of goal.hyps ?? []) if (data.hyps[h]) out.add(squash(data.hyps[h].type));
			}
			return out;
		};
		/** The formulas of the state after the row written above, where the record of this step lacks them. */
		const strayAt = (r: Row): Set<string> => {
			const up = above.get(r);
			const m = modelOfRow.get(r);
			if (!up || !m || r.origin !== 'tactic' || r.stepId == null) return new Set();
			const rec = recordAt(r.stepId);
			// (a "not" said in words prints what it denies: `¬Nat.Prime m` as "Nat.Prime m does not hold")
			for (const x of [...rec]) {
				const m = /^¬\(?([\s\S]*?)\)?$/u.exec(x);
				if (m) rec.add(m[1]);
				// and `x ∉ s` as "x ∈ s does not hold", `a ≠ b` as "a = b does not hold"
				if (/ [∉≠] /u.test(x)) rec.add(x.replace(' ∉ ', ' ∈ ').replace(' ≠ ', ' = '));
			}
			const out = new Set<string>();
			try {
				for (const g of boardAfter(m, up).goals) {
					for (const x of [g.target.text, ...g.facts.map((f) => f.type.text)])
						if (!rec.has(squash(x))) out.add(squash(x));
				}
			} catch {
				/* no board */
			}
			return out;
		};
		const index = termIndex(data);
		for (const d of data.declarations)
			if (d.typeTerms?.length && !index.has(d.type)) index.set(d.type, d.typeTerms);
		const page = {
			file,
			notes: [] as string[],
			folded: [] as string[],
			words: new Set<string>(),
			met: [] as string[],
			unshown: 0,
			pieces: [] as { text: string; terms: Term[] }[]
		};
		symbolPages.push(page);
		const painter = new Painter(data);
		const wp: (typeof wordPages)[number] = { file, shown: new Map(), noted: new Set(), blocks: [] };
		wordPages.push(wp);
		const steps: (typeof stepsPages)[number] = { file, decls: [] };
		stepsPages.push(steps);
		const tacticById = new Map(data.tacticSteps.map((t) => [t.id, t]));
		const factsOf = (name: string) => {
			const facts = new Set<string>();
			const d = data.declarations.find((x) => x.name === name);
			if (!d) return facts;
			const within = (r?: number[] | null) => !!r && r[0] >= d.range[0] && r[0] <= d.range[3];
			const add = (id: string) => {
				const h = data.hyps[id];
				if (h && h.isProp && !h.isAuxDecl && !h.isImplementationDetail) facts.add(h.userName);
			};
			for (const t of data.termSteps) if (within(t.range)) for (const id of t.ctx ?? []) add(id);
			for (const t of data.tacticSteps)
				if (within(t.range))
					for (const g of [...t.goalsBefore, ...t.goalsAfter])
						for (const id of data.goals[g]?.hyps ?? []) add(id);
			return facts;
		};
		const own = new Set(data.declarations.map((d) => d.name));
		const ns = sharedNamespace(
			data,
			data.declarations.flatMap((d) => (contentsName(data, d) === d.name ? [d.name] : []))
		);
		const made = new Set(data.declarations.flatMap((d) => madeWord(data, d)?.word ?? []));
		const words = new Set<string>();
		// (the attributes of the Lean the page shows: a page may show part of its file)
		const attrs: string[] = [];
		files10.push({ file, attrs, words });
		const read = (b: ReadBlock, header = false) => {
			const at = `${file}:${b.block.from}`;
			// what "Steps" shows: each row's first sentences and the lines that give a name its meaning
			if (!header && b.block.decl) {
				let d = steps.decls.at(-1);
				if (d?.name !== b.block.decl) {
					const facts = factsOf(b.block.decl);
					const head = b.statement ? b.block.text.split(':=')[0] : '';
					const bound = new Set(
						[...facts].filter((n) =>
							new RegExp(
								`[({[⦃]\\s*(?:[^:()]*\\s)?${n.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?=[\\s:])`,
								'u'
							).test(head)
						)
					);
					d = { name: b.block.decl, facts, bound, says: [] };
					steps.decls.push(d);
				}
				const add = (say: Say, shown: boolean, where = at) => d.says.push({ say, shown, where });
				if (b.statement) {
					add([...b.statement.lead, ...b.statement.say], true);
					// (its own numbered conditions are part of it at every level)
					(b.statement.start ?? []).forEach((x, i) => add(x, i < (b.statement?.listed ?? 0)));
					if (b.statement.proof) {
						add([...b.statement.proof.lead, ...b.statement.proof.say], true);
						for (const w of b.statement.proof.why) add([...w.say, ...w.more], false);
					}
				}
				for (const x of b.steps) {
					const w = `${file}:${x.row.range?.[0] ?? b.block.from}`;
					// a formula of another state, said as this step's
					const stray = strayAt(x.row);
					if (stray.size)
						for (const q of [...x.lead, ...x.say, ...x.changed.flat()])
							if (q.t === 'math' && stray.has(squash(q.f.text)))
								strayBefore.push(`${w} [${x.kind}] ${q.f.text.slice(0, 80)}`);
					// the facts Lean's record says the step's proof used, and whether its sentence or Why says each
					const step =
						x.row.origin === 'tactic' && x.row.stepId != null
							? tacticById.get(x.row.stepId)
							: undefined;
					const used = ((step?.directFVars as string[] | undefined) ?? []).flatMap((id) => {
						const h = data.hyps[id];
						return h?.isProp && !h.isImplementationDetail && !h.isAuxDecl && !h.inaccessible
							? [h.userName]
							: [];
					});
					if (used.length) {
						const codes = (y: Say) => y.flatMap((q) => (q.t === 'code' ? [q.s] : []));
						const named = new Set([
							...codes([...x.lead, ...x.say, ...x.changed.flat()]),
							...x.why.flatMap((y) => [
								y.name,
								...(y.given ?? []),
								...(y.after ?? []),
								...codes([...y.say, ...y.more, ...(y.lead ?? [])])
							])
						]);
						// a name inside a written term counts (`h₁ 15` in "Rewrite with `h₁ 15`")
						const tokens = new Set(
							[...named].flatMap((c) => c.match(/[\p{L}_][\p{L}\p{N}_'!?.₀-₉]*/gu) ?? [])
						);
						// (a fact the step's Lean writes: Lean's record also lists facts a tactic only carries along)
						const written = new Set(x.row.lean.match(/[\p{L}_][\p{L}\p{N}_'!?₀-₉]*/gu) ?? []);
						const missing = [...new Set(used)].filter(
							(n) => written.has(n) && !named.has(n) && !tokens.has(n)
						);
						if (missing.length)
							pendingFacts.push({
								where: `${w} [${x.kind}]`,
								missing,
								lean: x.row.lean.trim().split('\n')[0].slice(0, 80),
								// a calculation's head: its rows below, each a link, may say them
								calc: x.row.calc && x.row.range ? [x.row.range[0], x.row.range[3]] : undefined
							});
					}
					if (x.row.range)
						lineCodes.push({
							line: x.row.range[0],
							codes: [x.lead, x.say, ...x.changed].flatMap((y) =>
								y.flatMap((q) =>
									q.t === 'code' ? (q.s.match(/[\p{L}_][\p{L}\p{N}_'!?₀-₉]*/gu) ?? []) : []
								)
							)
						});
					add([...x.lead, ...x.say], true, w);
					for (const y of x.why) add([...y.say, ...y.more], false, w);
					x.changed.forEach((c, i) => add(c, !!x.names?.[i], w));
				}
			}
			if (b.command) rows.push({ where: at, row: [flat(b.command)] });
			if (b.statement) {
				rows.push({
					where: at,
					kind: b.statement.kind,
					row: [join(flat(b.statement.lead), flat(b.statement.say))]
				});
				for (const s of b.statement.start ?? []) rows.push({ where: at, row: [flat(s)] });
				if (b.statement.proof)
					rows.push({
						where: at,
						kind: b.statement.proof.kind,
						decl: b.block.decl,
						own,
						ns,
						row: [join(flat(b.statement.proof.lead), flat(b.statement.proof.say))]
					});
			}
			for (const w of b.words) words.add(w.word);
			attrs.push(...attributesIn(b.block.text).flatMap((a) => a.names));
			blockWords.push({ where: at, text: b.block.text, words: b.words.map((w) => w.word) });
			// (a folded header is read as if not met: what it meets is noted again on the page)
			for (const w of b.words)
				if (w.symbol) (header ? page.folded : page.notes).push(w.symbol);
				else {
					page.words.add(w.word);
					wp.noted.add(w.word);
				}
			page.unshown += b.symbolsUnshown?.length ?? 0;
			if (b.block.kind !== 'comment' && b.block.kind !== 'doc' && b.block.kind !== 'moduleDoc') {
				for (const f of printedFormulas(b)) {
					const terms = f.terms?.length ? f.terms : index.get(f.text);
					page.met.push(...symbolsPrinted({ text: f.text, terms }).keys);
					if (terms) page.pieces.push({ text: f.text, terms });
				}
				// (Lean not read yet has no notes: a line of labels alone is read)
				if (b.block.kind !== 'other' || b.command) {
					page.met.push(...symbolsInSource(codeOnly(b.block.text), data.source).keys);
					const decl = data.declarations.find((d) => d.name === b.block.decl);
					const paints = new Map<string, string[]>();
					// (an attribute list's words are the attribute's, noted as such)
					let code = b.block.text;
					for (const a of attributesIn(code))
						code = code.slice(0, a.from) + ' '.repeat(a.to - a.from) + code.slice(a.to);
					// a name in a list of rules (`rw [one_mul, ih]`) is a name, though Lean records a step
					// there; a step after `by` in the list (`rw [show a = b by grind]`) is a step
					const stack: string[] = [];
					let byAt = -1;
					for (const p of painter.paint(code, b.block.from, decl).flat()) {
						const inList = stack.at(-1) === '[' && byAt < 0;
						if (p.text === 'by' && stack.at(-1) === '[') byAt = stack.length;
						if (p.paint === 'symbol')
							for (const ch of p.text) {
								if ('([{⟨'.includes(ch)) stack.push(ch);
								else if (')]}⟩'.includes(ch)) stack.pop();
							}
						if (byAt >= 0 && (stack.length < byAt || (p.text === ',' && stack.length === byAt)))
							byAt = -1;
						// a step's word, or a constant of the very name (`rfl`); else a name the proof or the library has
						const how =
							p.paint === 'library' || p.paint === 'own'
								? p.full === p.text
									? 'same'
									: 'a name'
								: p.paint === 'tactic' &&
									  p.text !== 'this' &&
									  (inList ||
											p.text.includes('.') ||
											/^\p{Lu}/u.test(p.text) ||
											painter.isLocal(p.text))
									? 'a name'
									: p.paint;
						paints.set(p.text, [...(paints.get(p.text) ?? []), how]);
						if ((how === 'keyword' || how === 'tactic') && !wp.shown.has(p.text))
							wp.shown.set(p.text, at);
					}
					wp.blocks.push({
						where: at,
						text: code,
						words: b.words.flatMap((w) => (w.symbol ? [] : [w.word])),
						paints
					});
				}
			}
			const one = (where: string, ...xs: Say[]) => says.push({ where, say: xs.flat() });
			if (b.command) one(at, b.command);
			if (b.statement) {
				one(at, b.statement.lead, [text(' ')], b.statement.say);
				for (const x of b.statement.start ?? []) one(at, x);
				if (b.statement.proof) one(at, b.statement.proof.lead, [text(' ')], b.statement.proof.say);
			}
			for (const s of b.steps) {
				const w = `${file}:${s.row.range?.[0] ?? b.block.from}`;
				one(w, s.lead, [text(' ')], s.say);
				for (const c of s.changed) one(w, c);
			}
			if (b.unread || b.block.bodyUnread) notRead.push(at);
			if (b.block.kind === 'step' && !b.steps.length && !b.statement && !b.command)
				emptySteps.push(`${at} ${b.block.text.trim().split('\n')[0]}`);
			// the "Known here" list after each step, as the page sets it
			if (b.model)
				for (const s of b.steps) {
					if (s.part) continue;
					try {
						for (const g of boardAfter(b.model, s.row).goals) {
							for (const o of g.objects)
								knownLines.push({
									where: `${file}:${s.row.range?.[0]}`,
									line: flat(knownLine(o.name, o.type, o.inst))
								});
							for (const o of g.facts)
								knownLines.push({
									where: `${file}:${s.row.range?.[0]}`,
									line: flat(o.inst ? knownLine(o.name, o.type, true) : knownFact(o.name, o.type))
								});
						}
					} catch {
						// no record of the state there: the list says so
					}
				}
			for (const s of b.steps)
				rows.push({
					where: `${file}:${s.row.range?.[0] ?? b.block.from}`,
					kind: s.kind,
					decl: b.block.decl,
					own,
					ns,
					made,
					lean: s.row.lean,
					line: data.source.split('\n')[(s.row.range?.[0] ?? b.block.from) - 1],
					row: [join(flat(s.lead), flat(s.say)), ...s.changed.map(flat)]
				});
			const code = b.block.kind === 'command' || b.block.kind === 'other';
			if (code && !b.command && !b.statement && !b.steps.length)
				silent.push({ where: at, first: b.block.text.trim().split('\n')[0] });
		};
		const pendingFacts: { where: string; missing: string[]; lean: string; calc?: number[] }[] = [];
		const lineCodes: { line: number; codes: string[] }[] = [];
		for (const it of items) {
			if ('fold' in it) {
				for (const x of it.inner) read(x, it.kind === 'header');
				continue;
			}
			read(it);
		}
		for (const f of pendingFacts) {
			const below = f.calc
				? new Set(
						lineCodes
							.filter((l) => l.line > f.calc![0] && l.line <= f.calc![1])
							.flatMap((l) => l.codes)
					)
				: new Set<string>();
			const missing = f.missing.filter((n) => !below.has(n));
			if (missing.length) unsaidFacts.push(`${f.where} ${missing.join(', ')}  ‹${f.lean}›`);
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
		// a sentence ends at a stop in the words, never inside a formula; one that is a formula and a
		// few words (60 characters or less) has nothing to cut and is not counted: it is one formula
		const bad: string[] = [];
		for (const x of says) {
			let len = 0;
			let words = 0;
			const close = () => {
				if (len > 400 && words > 60) bad.push(x.where);
				len = 0;
				words = 0;
			};
			for (const p of x.say) {
				if (p.t === 'math') {
					len += p.f.text.length;
					continue;
				}
				const t = p.t === 'code' ? `\`${p.s}\`` : p.s;
				const parts = p.t === 'code' ? [t] : t.split(/(?<=[.:;])(?=\s)/u);
				parts.forEach((q, i) => {
					len += q.length;
					words += q.length;
					if (i < parts.length - 1) close();
				});
				// a stop that ends a piece ends its sentence too
				if (p.t === 'text' && /[.:;]$/u.test(t)) close();
			}
			close();
		}
		expect([...new Set(bad)]).toEqual([]);
	});

	it('says a step that does not finish as what it does, not as a check of a part', () => {
		const bad = rows.flatMap((r) =>
			r.row
				.filter((s) => /checks part of this|finds this in the library by itself/u.test(s))
				.map((s) => `${r.where} ${s}`)
		);
		expect(bad).toEqual([]);
	});

	it('says a blank in a pattern, and a number after another, in words', () => {
		const bad = rows.flatMap((r) =>
			r.row
				.filter((s) =>
					/^(?:For|The value is) .*(?:(?:^|[ ,])_(?:,| and| or|$)|Nat\.succ _)/u.test(s)
				)
				.map((s) => `${r.where} ${s}`)
		);
		expect(bad).toEqual([]);
	});

	it('says a theorem that uses itself as the theorem itself, and the file’s own names as it writes them', () => {
		const bad: string[] = [];
		for (const r of rows) {
			if (!r.decl || !r.own) continue;
			const short = r.decl.split('.').pop()!;
			for (const s of r.row) {
				// the name it is said by: the declaration's own, whole or as written inside its namespace
				const said = /^Conclusion\. This is `([^`]+)`/u.exec(s)?.[1];
				if (
					r.kind === 'conclusion' &&
					said &&
					(said === r.decl || said === short || r.decl.endsWith(`.${said}`))
				)
					bad.push(`${r.where} ${s}`);
				if (r.ns)
					for (const m of s.matchAll(/`([^`]+)`/gu))
						if (m[1].startsWith(r.ns) && r.own.has(m[1])) bad.push(`${r.where} ${s}`);
			}
		}
		expect(bad).toEqual([]);
	});

	it('says a word the file made by what it stands for', () => {
		const bad = rows.filter(
			(r) => r.made?.has((r.lean ?? '').trim()) && !r.row[0].includes('the word defined on line')
		);
		expect(bad.map((r) => `${r.where} ${r.row[0]}`)).toEqual([]);
	});

	it('gives a note on a Lean word once, as a note, not in every sentence', () => {
		const bad = rows.flatMap((r) =>
			r.row
				.filter((s) => /The word local means|how tightly the notation/u.test(s))
				.map((s) => `${r.where} ${s}`)
		);
		expect(bad).toEqual([]);
	});

	it('gives a field and a law one kind each, wherever they stand', () => {
		const bad = rows.filter(
			(r) =>
				(/^Field `/u.test(r.row[0]) && r.kind !== 'field') ||
				(/^Law `/u.test(r.row[0]) && r.kind !== 'law')
		);
		expect(bad.map((r) => `${r.where} ${r.kind} ${r.row[0]}`)).toEqual([]);
	});

	it('gives every attribute in the Lean its note, or the note on attributes', () => {
		const bad: string[] = [];
		for (const f of files10)
			for (const a of f.attrs) {
				const key = (ATTRS as Record<string, string>)[a] ? `@[${a}]` : '@[…]';
				if (!f.words.has(key)) bad.push(`${f.file} ${a}`);
			}
		expect(bad).toEqual([]);
	});

	it('shows no tactic’s note for an attribute of the same name', () => {
		const bad: string[] = [];
		for (const b of blockWords) {
			const spans = attributesIn(b.text);
			if (!spans.length) continue;
			let code = codeOnly(b.text);
			for (const a of spans)
				code = code.slice(0, a.from) + ' '.repeat(a.to - a.from) + code.slice(a.to);
			for (const w of b.words) {
				if (!(w in WORDS) || !/^[\p{L}_][\p{L}\p{N}_!?]*$/u.test(w)) continue;
				if (!new RegExp(`(?<![\\p{L}\\p{N}_.])${escapeRe(w)}(?![\\p{L}\\p{N}_])`, 'u').test(code))
					bad.push(`${b.where} ${w}`);
			}
		}
		expect(bad).toEqual([]);
	});

	it('names no fact or object in a "Known here" list by a name Lean made up', () => {
		const bad = knownLines.filter((k) => /`[^`]*[✝†][^`]*`/u.test(k.line));
		expect(bad.slice(0, 20).map((k) => `${k.where} ${k.line}`)).toEqual([]);
	});

	it('says why a fact without a name is called `this` at most once a page', () => {
		const per: Record<string, number> = {};
		const bad: string[] = [];
		for (const r of rows)
			for (const s of r.row) {
				if (/Lean calls it/u.test(s)) bad.push(`${r.where} ${s.slice(0, 100)}`);
				if (/is called `this` by Lean/u.test(s)) {
					const f = r.where.split(':')[0];
					per[f] = (per[f] ?? 0) + 1;
					if (per[f] > 1) bad.push(`${r.where} said again`);
				}
			}
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('names no glue (`Iff.mpr`, `Eq.symm`) as a fact in a sentence, and no tactic word in a name', () => {
		const glue = Object.keys(GLUE).map((g) => `\`${g}\``);
		const bad: string[] = [];
		for (const r of rows)
			for (const s of r.row)
				if (glue.some((g) => s.includes(g)) || /\bBy `(?:apply|exact|refine) /u.test(s))
					bad.push(`${r.where} ${s.slice(0, 120)}`);
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('puts one name after "This is", and no tactic’s name', () => {
		const one = /^[\p{L}_][\p{L}\p{N}_'!?₀-₉]*(?:\.[\p{L}_][\p{L}\p{N}_'!?₀-₉]*)*$/u;
		const bad: string[] = [];
		for (const x of says)
			x.say.forEach((p, i) => {
				const prev = x.say[i - 1];
				if (
					p.t === 'code' &&
					prev?.t === 'text' &&
					/This is $/u.test(prev.s) &&
					(!one.test(p.s) || /^(?:exacts?|apply|refine)$/u.test(p.s))
				)
					bad.push(`${x.where} ${p.s.slice(0, 80)}`);
			});
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('shows no hole’s name, and reads no `conv` path as rules', () => {
		const bad: string[] = [];
		for (const r of rows) {
			if (r.kind === undefined && r.row.length === 1 && /^Lean is asked/u.test(r.row[0])) continue;
			for (const s of r.row)
				if (
					/\?[\p{L}_][\p{L}\p{N}_.₀-₉]*/u.test(s.replace(/`[^`]*`/gu, '')) ||
					/Rewrite with `\d/u.test(s)
				)
					bad.push(`${r.where} ${s.slice(0, 120)}`);
		}
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('says what a check inside a term checks, not "this"', () => {
		const bad: string[] = [];
		for (const r of rows)
			for (const s of r.row)
				if (/Lean checks this/u.test(s) && /[(,]\s*by\s/u.test(r.line ?? ''))
					bad.push(`${r.where} ${s.slice(0, 120)}`);
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('gives no note on a Lean word for a name that only spells it (a declared name, a binder, a field)', () => {
		const bad: string[] = [];
		for (const b of blockWords) {
			const code = b.text
				.replace(/\/-[\s\S]*?-\//gu, ' ')
				.replace(/--[^\n]*/gu, ' ')
				.replace(/"[^"\n]*"/gu, ' ')
				.replace(/@\[[^\]]*\]/gu, ' ');
			for (const w of b.words) {
				// (a keyword is a Lean word wherever it stands: `example :`, `have :`)
				if (!/^[\p{L}_][\p{L}\p{N}_!?]*$/u.test(w) || tokenize(w)[0]?.kind === 'keyword') continue;
				const W = w.replace(/\?/gu, '\\?');
				const all = [
					...code.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_.'])${W}(?![\\p{L}\\p{N}_'!?.])`, 'gu'))
				];
				if (!all.length) continue;
				const role = [
					new RegExp(
						`\\b(?:theorem|lemma|def|abbrev|instance|structure|class|inductive)\\s+${W}(?![\\p{L}\\p{N}_'])`,
						'gu'
					),
					new RegExp(
						`[({⦃]\\s*(?:[\\p{L}_][\\p{L}\\p{N}_'₀-₉]*\\s+)*${W}(?:\\s+[\\p{L}_][\\p{L}\\p{N}_'₀-₉]*)*\\s*:`,
						'gu'
					),
					new RegExp(`^\\s*\\|?\\s*${W}\\s*:`, 'gmu')
				].reduce((n, re) => n + [...code.matchAll(re)].length, 0);
				if (role >= all.length) bad.push(`${b.where} ${w}`);
			}
		}
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('notes every Lean word a page shows, but the listed ones', () => {
		// a word with no shared note, and why
		const UNNOTED: Record<string, string> = {
			triv: 'Kinds defines it itself with `macro`: a shared note would describe that file’s macro on every page'
		};
		const bad: string[] = [];
		let met = 0;
		let noted = 0;
		const words = new Set<string>();
		for (const p of wordPages)
			for (const [w, where] of p.shown) {
				met++;
				words.add(w);
				if (p.noted.has(w)) noted++;
				else if (!UNNOTED[w]) bad.push(`${where} ${w}`);
			}
		if (process.env.WORDS_OUT)
			writeFileSync(
				process.env.WORDS_OUT,
				`words ${words.size}; page-word pairs ${met}; noted ${noted}\n`
			);
		expect(bad).toEqual([]);
	});

	it('shows no note on a Lean word for a token the painter reads as a name, a part’s name or a section’s', () => {
		const bad: string[] = [];
		for (const p of wordPages)
			for (const b of p.blocks)
				for (const w of b.words) {
					if (!/^[\p{L}_][\p{L}\p{N}_!?']*$/u.test(w) || w === 'this') continue;
					const how = b.paints.get(w) ?? [];
					// a name the painter cannot read is a word, unless it is a section's name or a part's
					// (`section swap`, `end swap`; `where` … `symm _ _ := …`)
					const W = escapeRe(w);
					const roles =
						[
							...b.text.matchAll(
								new RegExp(`\\b(?:section|namespace|end)\\s+${W}(?![\\p{L}\\p{N}_'.])`, 'gu')
							)
						].length +
						(/\bwhere\b/u.test(b.text)
							? [
									...b.text.matchAll(
										new RegExp(`^[ \\t]+${W}(?:\\s+[\\p{L}_][\\p{L}\\p{N}_']*)*\\s*:=`, 'gmu')
									)
								].length
							: 0);
					const words = how.filter((h) => h === 'keyword' || h === 'tactic' || h === 'same').length;
					if (words + how.filter((h) => h === 'name').length - roles <= 0)
						bad.push(`${b.where} ${w} ${how.join(',')}`);
				}
		expect(bad).toEqual([]);
	});

	it('ends every line of a numbered list with a stop', () => {
		const bad = says
			.map((x) => ({ where: x.where, s: flat(x.say).trim() }))
			.filter((x) => /^\d+\. /u.test(x.s) && !/[.!?:]$/u.test(x.s));
		expect(bad.slice(0, 20).map((x) => `${x.where} ${x.s.slice(0, 120)}`)).toEqual([]);
	});

	it('reads a definition and its value on the next line as one row', () => {
		expect(emptySteps.slice(0, 20)).toEqual([]);
	});

	it('says what an object Lean named is before or where a sentence first uses it', () => {
		const met = new Map<string, Set<string>>();
		const bad: string[] = [];
		for (const r of rows) {
			const key = `${r.where.split(':')[0]}|${r.decl ?? ''}`;
			const seen = met.get(key) ?? new Set<string>();
			met.set(key, seen);
			for (const s of r.row) {
				const names = s.match(/[\p{L}_][\p{L}\p{N}_']*[✝†][⁰¹²³⁴⁵⁶⁷⁸⁹]*/gu) ?? [];
				const fresh = names.filter((n) => !seen.has(n));
				names.forEach((n) => seen.add(n));
				if (fresh.length && !/gives no names?|with no name/u.test(s))
					bad.push(`${r.where} ${s.slice(0, 120)}`);
			}
		}
		expect(bad.slice(0, 20)).toEqual([]);
	});

	it('at "Steps", every fact a sentence uses was introduced, or last changed, by a sentence shown there', () => {
		const bad: string[] = [];
		for (const p of stepsPages)
			for (const d of p.decls) {
				// (the theorem's own conditions are named by its statement: "if p is odd (`hp`)")
				const state = new Map<string, 'shown' | 'hidden'>();
				for (const { say, shown, where } of d.says) {
					// a name the sentence itself gives a meaning ("Fact `h`.", "`h`: …", "Here `h` says …")
					const intros = new Set(introducedIn(say));
					for (const [i, x] of say.entries()) {
						if (x.t !== 'code' || !d.facts.has(x.s)) continue;
						const prev = say[i - 1];
						const change = prev?.t === 'text' && /(?:^|\s)Now $/u.test(prev.s);
						if (intros.has(x.s)) {
							if (shown || change || state.get(x.s) !== 'shown')
								state.set(x.s, shown ? 'shown' : 'hidden');
						} else if (shown && state.get(x.s) !== 'shown')
							bad.push(`${where} ${x.s} (${state.get(x.s) ?? 'never said'})`);
					}
				}
			}
		if (process.env.GUARD) writeFileSync(process.env.GUARD, bad.join('\n'));
		// pinned (round 13: 140 before the lines that name were shown, then 60; round 14: none)
		expect(bad.length).toBeLessThanOrEqual(STEPS_UNINTRODUCED);
	});

	it('says no formula of another branch as what a step starts from: only Lean’s record of the step', () => {
		if (process.env.STRAY) writeFileSync(process.env.STRAY, strayBefore.join('\n'));
		expect(strayBefore.length).toBeLessThanOrEqual(STRAY_BEFORE);
	});

	it('names each fact a step’s proof used, in its sentence or its Why', () => {
		if (process.env.UNSAID) writeFileSync(process.env.UNSAID, unsaidFacts.join('\n'));
		// pinned: may only go down
		expect(unsaidFacts.length).toBeLessThanOrEqual(UNSAID_FACTS);
	});

	it('notes each symbol a page meets once, by the meaning its piece selects, or counts it as not shown', () => {
		const bad: string[] = [];
		let unshown = 0;
		for (const p of symbolPages) {
			unshown += p.unshown;
			// once a page
			const seen = new Set<string>();
			for (const k of p.notes) {
				if (seen.has(k)) bad.push(`${p.file}: ${k} noted twice`);
				seen.add(k);
			}
			const all = new Set([...p.notes, ...p.folded]);
			const tokens = new Set([...all].map((k) => SYMBOL_BY_KEY.get(k)!.token));
			// every symbol met has its note, the note of its word, or the note true for all its meanings
			for (const k of new Set(p.met)) {
				const e = SYMBOL_BY_KEY.get(k)!;
				const ok =
					all.has(k) ||
					(e.alsoWord !== undefined && p.words.has(e.alsoWord)) ||
					tokens.has(e.token);
				if (!ok) bad.push(`${p.file}: ${k} met, not noted`);
			}
			// an entry chosen by its piece: a piece the page prints has a head the entry lists
			for (const k of all) {
				const e = SYMBOL_BY_KEY.get(k)!;
				if (!e.heads.length || e.sourceRe || /^[!#]$/u.test(e.token)) continue;
				const heads = new Set(e.heads.map((h) => h.head ?? null));
				const otherHead = e.heads.some((h) => h.otherHead);
				const found = p.pieces.some(({ text, terms }) => {
					const cps = Array.from(text);
					return terms.some(
						(t) =>
							t.k === 'sub' &&
							cps.slice(t.s, t.e).join('').includes(e.token) &&
							(otherHead ? !!t.head : heads.has(t.head ?? null))
					);
				});
				if (!found) bad.push(`${p.file}: ${k} noted with no piece that selects it`);
			}
		}
		if (process.env.GUARD) console.log(`symbols met, nothing shown: ${unshown}`);
		expect(bad).toEqual([]);
	});

	it('says "not read yet" only where the data has no record', () => {
		const bad = [
			...rows.flatMap((r) =>
				r.row.filter((s) => /not read yet/u.test(s)).map((s) => `${r.where} ${s}`)
			),
			...notRead
		];
		const per: Record<string, number> = {};
		for (const x of bad) {
			const f = x.split(':')[0];
			per[f] = (per[f] ?? 0) + 1;
		}
		if (process.env.GUARD) console.log(bad.join('\n'));
		// pinned, by file: each count may only go down
		expect(per).toEqual(NOT_READ);
	});
});

/**
 * Facts a sentence at "Steps" uses that no sentence shown there introduced (round 13: 60; round
 * 14: 61 once the declaration's own binders were no longer taken as said, then none). A name the
 * statement gives a condition is said there ("if p is odd (`hp`)"); one a pattern, a `fun`, an
 * induction or `contrapose! … with` binds is said by its own step's sentence, or else by the first
 * sentence that uses it ("Here `hx` says x ∈ s."). None may come back.
 */
const STEPS_UNINTRODUCED = 0;

/**
 * Steps whose proof used a fact of the proof (Lean's `directFVars`, one its Lean writes) that
 * neither their sentence nor the reasons under Why name (round 14: 185, then 69). A calculation's
 * head counts its rows below. What is left: facts inside a `fun` within a term (`fun a hau =>
 * (ut' hau).1`), deep terms (`(hcc.total hpc hqc).elim (fun h ↦ …)`), a rewrite's rule applied to
 * a fact (`rw [prime_p.factorization]`), `suffices … by` with facts used only after `by`, and facts
 * a `cases` or `induction` carries along. The count may only go down.
 */
const UNSAID_FACTS = 69;

/**
 * Formulas said at a step that Lean's record of the step does not hold, and the state after the row
 * written above does (round 15: 6 before the state was read from the record). Pinned at 0.
 */
const STRAY_BEFORE = 0;

/**
 * The places still marked as not read, by file (round 10): declarations the data holds no record
 * of (most of them in the folds of what a page does not read). The counts may only go down.
 */
const NOT_READ: Record<string, number> = {
	'gallery/cantor.json': 86,
	'gallery/fermat-little.json': 8,
	'gallery/four-squares.json': 6,
	'gallery/gauss-sum.json': 19,
	'gallery/sqrt-two-irrational.json': 10,
	'gallery/vitali.json': 3
};
