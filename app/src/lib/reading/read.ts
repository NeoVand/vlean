/**
 * A file read for the side-by-side page: its blocks, each with what its
 * reading shows. The words come from `sentences.ts`; this module only decides
 * what goes where (which facts a step uses, where a library name or a Lean
 * word is first met, which lines fold away).
 */
import { blocksOf, type Block } from '#lib/derive/blocks.js';
import { boardAfter, boardAtStart } from '#lib/derive/index.js';
import type { Declaration, LeanFile } from '#lib/derive/index.js';
import type { Formula, ProofModel, Row } from '#lib/derive/index.js';
import { tokenize } from './lean-tokens';
import { Painter } from './colours';
import WORDS from './lean-words.json';
import {
	appliedTo,
	changedSay,
	commandSay,
	factSay,
	leftSay,
	libraryOf,
	onTheWay,
	startSay,
	statementSay,
	stepSay,
	localConclusion,
	termSay,
	type ReadKind,
	type Say
} from './sentences';

export interface WhyFact {
	/** As the step wrote it. */
	name: string;
	full: string;
	say: Say;
}

export interface StepReading {
	row: Row;
	kind: ReadKind;
	lead: Say;
	say: Say;
	why: WhyFact[];
	whyNote: Say[];
	changed: Say[];
}

export interface LibDoc {
	full: string;
	library: string | null;
	doc: string;
}

export interface WordNote {
	word: string;
	plain: string;
	/** Lean's own description, when the data has one. */
	lean?: string;
}

export interface GuideNote {
	line: number;
	title: string;
	text: string;
}

export interface ReadBlock {
	block: Block;
	/** The declaration, for a statement. */
	statement?: {
		kind: ReadKind;
		lead: Say;
		say: Say;
		start?: Say[];
		/** A proof written as one term the data has no steps for, read from its text. */
		proof?: { kind: ReadKind; lead: Say; say: Say; why: WhyFact[] };
	};
	steps: StepReading[];
	/** A command's sentence, the first time its kind appears. */
	command?: Say;
	docs: LibDoc[];
	words: WordNote[];
	/** Comments written after code inside the block: the author's words. */
	comments: string[];
	guide: GuideNote[];
	/** Nothing reads this block (a plain piece of code). */
	unread: boolean;
	model?: ProofModel;
}

export interface Fold {
	fold: true;
	blocks: Block[];
	from: number;
	to: number;
	/** The declarations in it, by name as written. */
	names: string[];
}

export type Item = ReadBlock | Fold;

const guides = import.meta.glob<{ notes: GuideNote[] }>('./guides/*.json', {
	eager: true,
	import: 'default'
});

/** A guide's notes for a file, by its id; none when nobody has written them. */
export function guideOf(file: string): GuideNote[] {
	return guides[`./guides/${file}.json`]?.notes ?? [];
}

/** The words of a comment, its marks taken off: `--`, `/-`, `/--`, `/-!`, `-/`. */
export function commentWords(text: string): string {
	const t = text.trim();
	if (t.startsWith('--'))
		return t
			.split('\n')
			.map((l) => l.trim().replace(/^--\s?/u, ''))
			.join('\n');
	const inner = t.replace(/^\/-[-!]?/u, '').replace(/-\/$/u, '');
	const lines = inner.split('\n');
	const indent = Math.min(
		...lines
			.slice(1)
			.filter((l) => l.trim())
			.map((l) => /^\s*/u.exec(l)![0].length),
		Infinity
	);
	return lines
		.map((l, i) => (i && Number.isFinite(indent) ? l.slice(indent) : l))
		.join('\n')
		.trim();
}

const WORD_KEYS = Object.keys(WORDS);
const DECL_NAME =
	/(?:^|\s)(?:theorem|lemma|def|abbrev|instance|structure|class|inductive|alias|opaque|axiom|irreducible_def)\s+([^\s:({[]+)/u;

/** The Lean words of the list that a piece of code holds, in order of appearance. */
function wordsIn(text: string): string[] {
	const found: { k: string; at: number }[] = [];
	const toks = tokenize(text).filter(
		(t) => t.kind !== 'comment' && t.kind !== 'doc' && t.kind !== 'string'
	);
	const bare = toks.map((t) => t.text).join('');
	// `rfl` in a pattern (`rintro ⟨q, rfl⟩`) substitutes; it is not the proof `rfl`
	const patternRfl = /\b(?:rintro|obtain|rcases)\b[^\n]*\brfl\b/u.test(text);
	for (const k of WORD_KEYS) {
		if (k === 'rfl' && patternRfl) continue;
		if (/^[\p{L}_][\p{L}\p{N}_!?]*$/u.test(k) && k !== '_') {
			const t = toks.find((x) => (x.kind === 'name' || x.kind === 'keyword') && x.text === k);
			if (t) found.push({ k, at: t.start });
		} else if (k === '·') {
			// the bullet that begins a part; a `·` inside a term is a function's argument
			const m = /^[ \t]*·/mu.exec(text);
			if (m) found.push({ k, at: m.index });
		} else {
			const at = k === '_' ? (toks.find((x) => x.text === '_')?.start ?? -1) : bare.indexOf(k);
			if (at >= 0) found.push({ k, at });
		}
	}
	return found.sort((a, b) => a.at - b.at).map((f) => f.k);
}

/** Lean's own description of a word, from the data's syntax and tactic records. */
function leanDocs(data: LeanFile): Map<string, string> {
	const out = new Map<string, string>();
	const sd = (data.syntaxDocs ?? {}) as Record<string, { name?: string; doc?: string }>;
	for (const v of [...Object.values(sd), ...Object.values(data.tactics ?? {})])
		if (v.name && v.doc && !out.has(v.name)) out.set(v.name, v.doc);
	return out;
}

/** The headers that take up the parts a splitting row leaves, in order. */
function partsAfter(model: ProofModel, r: Row): Formula[] {
	const sibs = r.parentId ? (model.byId.get(r.parentId)?.children ?? []) : model.rows;
	const i = sibs.indexOf(r);
	const out: Formula[] = [];
	for (const s of sibs.slice(i + 1)) {
		if (s.role !== 'header') break;
		if (s.label) out.push(s.label);
	}
	return out;
}

export interface ReadOptions {
	/** The file's id, for its guide's notes. */
	file: string;
}

/** Read a file: its blocks in order, runs of what the page does not read folded. */
export function readFile(data: LeanFile, models: ProofModel[], opts: ReadOptions): Item[] {
	const blocks = blocksOf(data, models);
	const painter = new Painter(data);
	const modelOf = new Map(models.map((m) => [m.decl.name, m]));
	const declOf = new Map<string, Declaration>(data.declarations.map((d) => [d.name, d]));
	const docs = leanDocs(data);
	const notes = guideOf(opts.file);
	const metNames = new Set<string>();
	const metWords = new Set<string>();
	const metCommands = new Set<string>();

	// runs of blocks around declarations the data does not read fold away
	const items: (Block | Fold)[] = [];
	const quiet = new Set(['other', 'command', 'comment', 'doc']);
	for (let i = 0; i < blocks.length;) {
		if (!quiet.has(blocks[i].kind)) {
			items.push(blocks[i++]);
			continue;
		}
		let j = i;
		while (j < blocks.length && quiet.has(blocks[j].kind)) j++;
		const run = blocks.slice(i, j);
		const others = run.filter((b) => b.kind === 'other');
		if (!others.length) {
			items.push(...run);
		} else {
			// the lines before the first unread declaration stay open, its own docstring and attributes fold with it
			let k = run.indexOf(others[0]);
			while (k > 0 && (run[k - 1].kind === 'doc' || run[k - 1].kind === 'other')) k--;
			// a docstring of a read declaration after the run stays open
			let e = run.length;
			while (e > k && run[e - 1].kind === 'doc') e--;
			items.push(...run.slice(0, k));
			const folded = run.slice(k, e);
			items.push({
				fold: true,
				blocks: folded,
				from: folded[0].from,
				to: folded[folded.length - 1].to,
				names: folded.flatMap((b) => {
					if (b.kind !== 'other') return [];
					const m = DECL_NAME.exec(b.text);
					return m ? [m[1]] : [];
				})
			});
			items.push(...run.slice(e));
		}
		i = j;
	}

	return items.map((it): Item => {
		if ('fold' in it) return it;
		const b = it;
		const decl = b.decl ? declOf.get(b.decl) : undefined;
		const model = b.decl ? modelOf.get(b.decl) : undefined;
		const out: ReadBlock = {
			block: b,
			steps: [],
			docs: [],
			words: [],
			comments: [],
			guide: notes.filter((n) => n.line >= b.from && n.line <= b.to),
			unread: false,
			model
		};
		if (b.kind === 'command') {
			const c = commandSay(b.text.split('\n')[0]);
			if (c && !metCommands.has(c.key)) {
				metCommands.add(c.key);
				out.command = c.say;
			}
		}
		if (b.kind === 'statement' && decl) {
			const st = statementSay(decl);
			out.statement = { ...st };
			if (model?.mode === 'tactic') out.statement.start = startSay(boardAtStart(model));
			if (b.bodyUnread) {
				const named = (decl.namedConstants as string[] | undefined) ?? [];
				const at = b.text.indexOf(':=');
				const body = at >= 0 ? b.text.slice(at + 2).replace(/--.*$/gmu, '') : '';
				const full = (w: string) => {
					const f = painter.resolve(w, decl);
					return f && named.includes(f) ? f : null;
				};
				const p =
					body.trim() && !/^by\b/u.test(body.trim()) ? termSay(body, (w) => !!full(w)) : null;
				if (p) {
					const seen = new Set<string>();
					const why = body
						.trim()
						.split(/\s+/u)
						.flatMap((w) => {
							const f = full(w);
							const c = f ? data.constants[f] : undefined;
							if (!f || !c || seen.has(f) || f === 'rfl') return [];
							seen.add(f);
							return [{ name: w, full: f, say: factSay(c.type, c.kind) }];
						});
					out.statement.proof = { kind: p.kind, lead: p.lead, say: p.say, why };
					out.block = { ...b, bodyUnread: false };
				}
			}
		}
		const why = (r: Row): WhyFact[] => {
			const seen = new Set<string>();
			const facts: { name: string; full: string }[] = [
				...r.facts,
				...(r.hintRules ?? []).flatMap((x) => (x ? [x] : [])),
				...r.phrase.flatMap((s) => (s.k === 'name' && s.full ? [{ name: s.s, full: s.full }] : []))
			];
			for (const h of r.hints) {
				const head = /^(?:←\s*)?([^\s()]+)/u.exec(h)?.[1];
				const full = head ? painter.resolve(head, decl) : null;
				if (head && full) facts.push({ name: head, full });
			}
			// a whole-term proof that is a library name applied (`Nat.zero_add n`)
			const head = /^(?:exact\s+)?([^\s()⟨⟩]+)/u.exec(r.lean.trim())?.[1];
			if (head && r.closes) {
				const full = painter.resolve(head, decl);
				if (full) facts.push({ name: head, full });
			}
			return facts.flatMap((f) => {
				const c = data.constants[f.full];
				if (!c || seen.has(f.full) || f.full === decl?.name) return [];
				seen.add(f.full);
				return [{ name: f.name, full: f.full, say: factSay(c.type, c.kind) }];
			});
		};
		for (const r of b.rows) {
			const lone = /^exact\s+([^\s()]+)$/u.exec(r.lean.trim())?.[1];
			const s =
				lone && r.closes && painter.isLocal(lone) && !painter.resolve(lone, decl)
					? localConclusion(lone)
					: stepSay(r, model ? partsAfter(model, r) : []);
			const w = why(r);
			const whyNote: Say[] = [];
			if (w.length && !s.saidUsing) whyNote.push(appliedTo(r.using, w.length));
			if (r.from?.length && s.kind !== 'contradiction') whyNote.push(onTheWay(r.from));
			const changed = changedSay(r, s);
			// a tactic step that leaves one goal: say what is left, from Lean's record of the state after it
			if (
				model &&
				r.origin === 'tactic' &&
				r.role === 'step' &&
				!r.closes &&
				!s.saidGoal &&
				!r.after.length
			) {
				try {
					const g = boardAfter(model, r).goals;
					if (g.length === 1) changed.push(leftSay(g[0].target));
				} catch {
					// no record of the state: nothing is said
				}
			}
			out.steps.push({
				row: r,
				kind: s.kind,
				lead: s.lead,
				say: s.say,
				why: w,
				whyNote: whyNote.filter((x) => x.length),
				changed
			});
		}
		out.unread = b.kind === 'other' || (b.kind === 'step' && !out.steps.length);

		// what is met here for the first time: library descriptions, Lean words
		if (b.kind !== 'comment' && b.kind !== 'doc' && b.kind !== 'moduleDoc') {
			const fulls: string[] = [
				...out.steps.flatMap((s) => s.why.map((f) => f.full)),
				...painter
					.paint(b.text, b.from, decl)
					.flat()
					.flatMap((p) => (p.paint === 'library' && p.full ? [p.full] : []))
			];
			for (const f of fulls) {
				if (metNames.has(f)) continue;
				metNames.add(f);
				const c = data.constants[f];
				if (c?.doc && c.module)
					out.docs.push({ full: f, library: libraryOf(c.module), doc: c.doc });
			}
			for (const w of wordsIn(b.text)) {
				if (metWords.has(w)) continue;
				metWords.add(w);
				const entry = (WORDS as Record<string, { plain: string }>)[w];
				out.words.push({ word: w, plain: entry.plain, lean: docs.get(w) });
			}
			for (const t of tokenize(b.text))
				if (t.kind === 'comment' || t.kind === 'doc') out.comments.push(t.text);
		}
		return out;
	});
}
