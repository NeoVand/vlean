/**
 * A file read for the side-by-side page: its blocks, each with what its
 * reading shows. The words come from `sentences.ts`; this module only decides
 * what goes where (which facts a step uses, where a library name or a Lean
 * word is first met, which lines fold away).
 */
import { blocksOf, stepsOf, type Block } from '#lib/derive/blocks.js';
import { boardAfter, boardAtStart, boardAtStep, pieceOf, termIndex } from '#lib/derive/index.js';
import type { ChainReason } from '#lib/derive/chain.js';
import { goalTerms } from '#lib/derive/file.js';
import type { Declaration, LeanFile } from '#lib/derive/index.js';
import type { Board, Formula, ProofModel, Row, Skeleton, Term } from '#lib/derive/index.js';
import type { AnatomyArg, TermStep } from '#lib/derive/schema.js';
import { tokenize } from './lean-tokens';
import { blanksSay, recordSentence, recordSteps, type Blank } from './record';
import { Painter, type Piece } from './colours';
import {
	armsSay,
	askSay,
	contentsName,
	declReading,
	fieldSay,
	helperHead,
	madeWord,
	sharedNamespace,
	type DeclReading
} from './kinds';
import { isProofPage, recursionOf, signOf } from '#lib/derive/defn.js';
import WORDS from './lean-words.json';
import { SYMBOLS, SYMBOL_BY_KEY, symbolsInSource, symbolsPrinted, type Unshown } from './symbols';
import ATTRS from './lean-attributes.json';
import GLUE from './lean-glue.json';
import {
	S,
	changedSay,
	enoughSay,
	commandSay,
	endSay,
	variableSay,
	factSay,
	ownFactSay,
	firstSentence,
	givenSay,
	hereSay,
	leftSay,
	goalWords,
	libraryOf,
	startSay,
	statementLines,
	statementSay,
	ownName,
	type Named,
	KIND_WORDS,
	orSplit,
	orCaseLead,
	type OrCase,
	stepSay,
	partLead,
	eitherSay,
	type StepContext,
	alone,
	localConclusion,
	splitApp,
	prop,
	madeIntro,
	termSay,
	type TermNames,
	type TermRecord,
	type ReadKind,
	code,
	cutCheck,
	splitWords,
	type RuleCheck,
	factParts,
	oneLine,
	list,
	math,
	text,
	COUNTS,
	setClassHeads,
	UNNAMED,
	UNNAMED_FIRST,
	type Say
} from './sentences';

export interface WhyFact {
	/** As the step wrote it; empty for a line of words alone (the dot, said once). */
	name: string;
	full: string;
	/** The fact's own statement; empty when the line's statement already is it. */
	say: Say;
	/** "Given f1." and "Here: …", on the fact's own line. */
	more: Say;
	/** The proof's own facts it is handed (`f1`), for the step's short reason. */
	given?: string[];
	/** A line for a fact of the proof itself (`h`, used with its sides swapped): no reason of its own. */
	own?: boolean;
	/** Facts of the proof the fact's result is applied to (`(h_iff a).mp h'`: `h'`), said after it. */
	after?: string[];
	/** In a derivation: how deep the part is (0 the outermost fact), and what it proves ("1 < n ! + 1, by"). */
	depth?: number;
	lead?: Say;
}

export interface StepReading {
	/** For a line of a definition, a type or an instance that is no step (an arm, a field), a row made for it. */
	row: Row;
	/** Such a line: it has no state of a proof to show. */
	part?: boolean;
	kind: ReadKind;
	lead: Say;
	say: Say;
	why: WhyFact[];
	changed: Say[];
	/**
	 * Which lines of `changed` give a name its meaning (`Now we also know h: x ≤ n`, `Now h says …`):
	 * part of the step at every level, since the sentences after it use the name.
	 */
	names?: boolean[];
	/**
	 * The step's reason, apart from the fact it adds and what it leaves to prove (the picture's
	 * boxes): a whole sentence that stands alone under the step's word ("By `minFac_prime` from
	 * `f1`."), naming every fact and library name the sentence gives as a cause. Null where the
	 * boxes say all of it; the whole sentence where the kind of step has no such part. Set on
	 * every step a reading returns.
	 */
	reason?: Say | null;
	/**
	 * A sentence said once for several parts (`t <;> u`, `all_goals u`): the row it is said for in
	 * each part, in order, and how many goals Lean's record has the step work on.
	 */
	each?: { rows: Row[]; of?: number };
}

export interface LibDoc {
	full: string;
	library: string | null;
	/** The docstring's first sentence. */
	doc: string;
}

export interface WordNote {
	word: string;
	plain: string;
	/** For a symbol's note: its entry in `lean-symbols.json`. */
	symbol?: string;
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
		/** How many of `start`'s first lines are the statement's own (its numbered conditions): shown at every level. */
		listed?: number;
		/** A proof written as one term the data has no steps for, read from its text. */
		proof?: { kind: ReadKind; lead: Say; say: Say; why: WhyFact[] };
	};
	steps: StepReading[];
	/** A command's sentence, the first time its kind appears. */
	command?: Say;
	docs: LibDoc[];
	words: WordNote[];
	/** Symbols met here whose meaning the data cannot tell, so that no note is shown for them. */
	symbolsUnshown?: Unshown[];
	/** Comments written after code inside the block: the author's words. */
	comments: string[];
	guide: GuideNote[];
	/** Nothing reads this block (a plain piece of code). */
	unread: boolean;
	model?: ProofModel;
}

export interface Fold {
	fold: true;
	/** The file's header (before the first declaration read), or a run the page does not read. */
	kind: 'header' | 'unread';
	blocks: Block[];
	/** For the header: its blocks read, shown when it is opened. */
	inner: ReadBlock[];
	from: number;
	to: number;
	/** The declarations in it, by name as written. */
	names: string[];
	/** The fold's sentence. */
	say: string;
}

export type Item = ReadBlock | Fold;

const guides = import.meta.glob<{ notes: GuideNote[] }>('./guides/*.json', {
	eager: true,
	import: 'default'
});

/** The longest Lean term quoted whole in a sentence, in characters. */
/** Lean quoted in a sentence is at most this long; a longer term is said by what it is built from. */
export const LONG = 60;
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

/** A text with its comments, doc comments and strings blanked out, its offsets kept. */
export function codeOnly(text: string): string {
	let out = '';
	for (const t of tokenize(text))
		out +=
			t.kind === 'comment' || t.kind === 'doc' || t.kind === 'string'
				? t.text.replace(/[^\n]/gu, ' ')
				: t.text;
	return out;
}

/**
 * The attribute lists of a piece of code (`@[simp, norm_cast]`, `attribute [local simp] sq`):
 * where each stands, and the attributes in it, taken apart (`(attr := simp)` inside
 * `to_additive` is one more), in order.
 */
export function attributesIn(text: string): { from: number; to: number; names: string[] }[] {
	const code = codeOnly(text);
	const out: { from: number; to: number; names: string[] }[] = [];
	for (const m of code.matchAll(/@\[|(?<![\p{L}\p{N}_.])attribute\s*\[/gu)) {
		const open = m.index + m[0].length - 1;
		let depth = 0;
		let close = -1;
		for (let i = open; i < code.length; i++) {
			if ('([{⟨'.includes(code[i])) depth++;
			else if (')]}⟩'.includes(code[i]) && --depth === 0) {
				close = i;
				break;
			}
		}
		if (close < 0) continue;
		out.push({ from: m.index, to: close + 1, names: attrNames(code.slice(open + 1, close)) });
	}
	return out;
}

/** The attributes of a block that is attribute lists and nothing else (`public section` may follow). */
function labelsOnly(text: string): string[] | null {
	const spans = attributesIn(text);
	if (!spans.length) return null;
	let code = codeOnly(text);
	for (const a of spans)
		code = code.slice(0, a.from) + ' '.repeat(a.to - a.from) + code.slice(a.to);
	return /^\s*(?:(?:public\s+)?(?:noncomputable\s+)?section\b[^\n]*)?\s*$/u.test(code)
		? spans.flatMap((a) => a.names)
		: null;
}

function attrNames(inside: string): string[] {
	const names: string[] = [];
	for (const item of splitTopLevel(inside, ',')) {
		const t = item.trim().replace(/^(?:local|scoped)\s+/u, '');
		const n = /^[\p{L}_][\p{L}\p{N}_.']*!?/u.exec(t)?.[0];
		if (n) names.push(n);
		for (const a of t.matchAll(/\(\s*attr\s*:=\s*([^)]*)\)/gu)) names.push(...attrNames(a[1]));
	}
	return names;
}

function splitTopLevel(s: string, sep: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < s.length; i++) {
		if ('([{⟨'.includes(s[i])) depth++;
		else if (')]}⟩'.includes(s[i])) depth--;
		else if (depth === 0 && s[i] === sep) {
			out.push(s.slice(from, i));
			from = i + 1;
		}
	}
	out.push(s.slice(from));
	return out;
}

/**
 * The names a declaration's header binds before its colon (`(hp : Odd p)`, `{a b : ℕ}`), from
 * the text as written: a name in a binder's own type (`(h : ∀ (x : α), …)`) may be among them.
 */
export function headerBinders(text: string): { name: string; bracket: string }[] {
	const code = codeOnly(text);
	const out: { name: string; bracket: string }[] = [];
	const start = /\b(?:theorem|lemma|example|def|abbrev|instance)\b/u.exec(code)?.index ?? 0;
	let depth = 0;
	let group = -1;
	for (let i = start; i < code.length; i++) {
		const ch = code[i];
		if ('([{⦃⟨'.includes(ch)) {
			if (depth === 0) group = i;
			depth++;
		} else if (')]}⦄⟩'.includes(ch)) {
			depth--;
			if (depth === 0 && group >= 0) {
				// a binder group at the top: `(a b : T)`, its names before its first colon
				const inner = code.slice(group + 1, i);
				const colon = inner.indexOf(':');
				if (colon > 0 && inner[colon + 1] !== '=')
					for (const name of inner.slice(0, colon).trim().split(/\s+/u))
						if (/^[\p{L}_][\p{L}\p{N}_'!?₀-₉]*$/u.test(name))
							out.push({ name, bracket: code[group] });
				group = -1;
			}
		} else if (depth === 0 && ch === ':') break;
	}
	return out;
}

/** A part of a statement as Lean prints it, from its place in the statement's text. */
export function printedOf(sk: Skeleton, type: string): string | undefined {
	if (sk.k === 'leaf') return sk.text;
	const r = (sk as { range?: [number, number] }).range;
	return r ? Array.from(type).slice(r[0], r[1]).join('') : undefined;
}

/**
 * The names a sentence introduces: "Fact `h`.", "`h`: …", "Now `h` says", "holds (`h`)", "Here
 * `h` says", and the names after "take" in a list.
 */
export function introducedIn(say: Say): string[] {
	const out: string[] = [];
	let taking = false;
	say.forEach((x, i) => {
		if (x.t === 'text') {
			if (/\btake $/iu.test(x.s)) taking = true;
			else if (!/^(?:, | and |, and )$/u.test(x.s)) taking = false;
		}
		if (x.t !== 'code') return;
		const prev = say[i - 1];
		const next = say[i + 1];
		const before = prev?.t === 'text' ? prev.s : '';
		const after = next?.t === 'text' ? next.s : '';
		if (
			/^(?::|, which says )/u.test(after) ||
			(/^ says /u.test(after) && /(?:^|\s)(?:Here|, and|,|;) $/u.test(before)) ||
			/(?:^|\s)(?:Fact|Claim|Now|Here|call it|called) $/u.test(before) ||
			(/\($/u.test(before) && /^\)/u.test(after)) ||
			taking
		)
			out.push(x.s);
	});
	return out;
}

/** Lean's printed form, its line breaks and indentation as one space. */
const printed = (t: string) => t.replace(/\s+/gu, ' ').trim();

/**
 * The opening state of a statement given as a numbered list, without the list again: "At the start
 * we know α, ι and …, and the five conditions above, `hB`, … and `hf`. Left to prove: the claim
 * after “Then”." Only when Lean's record agrees with the statement, compared on Lean's printed
 * forms: each fact is a condition's name with its type, in order, and the goal is the claim.
 */
function conditionsAbove(
	b: Board,
	long: { names: (string | undefined)[]; types: (string | undefined)[] },
	decl: Declaration
): Say[] | null {
	const g = b.goals[0];
	if (!g || b.goals.length !== 1) return null;
	const facts = g.facts.filter((f) => !f.inst);
	if (
		!long.names.length ||
		facts.length !== long.names.length ||
		facts.some(
			(f, i) =>
				f.name !== long.names[i] ||
				long.types[i] === undefined ||
				printed(f.type.text) !== printed(long.types[i] ?? '')
		) ||
		!printed(decl.type).endsWith(printed(g.target.text))
	)
		return null;
	const objects: Say[] = [
		...g.objects.map((o) => [math(o.name)]),
		...g.facts.filter((f) => f.inst).map((f) => [math(f.type)])
	];
	const n = facts.length;
	return [
		[
			text('At the start we know '),
			...(objects.length ? [...list(objects), text(', and ')] : []),
			text(`the ${n === 1 ? 'condition' : `${COUNTS[n] ?? n} conditions`} above, `),
			...list(facts.map((f) => [code(f.name)])),
			text('. Left to prove: the claim after “Then”.')
		]
	];
}

/**
 * The Lean words of the list that a piece of code holds, in order of appearance. `aName` says
 * whether the token at an offset is painted as a name the proof or the library has (`swap r`
 * after `open Function` is `Function.swap`, not the step `swap`).
 */
export function wordsIn(
	text: string,
	aName: (at: number, text: string) => boolean = () => false
): string[] {
	const found: { k: string; at: number }[] = [];
	// (a word inside an attribute list is the attribute's, not the tactic's: noted on its own)
	const attrs = attributesIn(text);
	const inAttr = (at: number) => attrs.some((a) => at >= a.from && at < a.to);
	const toks = tokenize(text).filter(
		(t) => t.kind !== 'comment' && t.kind !== 'doc' && t.kind !== 'string' && !inAttr(t.start)
	);
	const bare = toks.map((t) => t.text).join('');
	// a token used as a name, not as the Lean word it spells: the name a declaration declares
	// (`theorem ext`), a binder or a field (`(ext : …)`, `ext : T` on its own line), a name a
	// step introduces (`intro ext`, `fun ext =>`, `have ext :`)
	const sig = toks.filter((t) => t.kind !== 'space');
	const isName = (t?: { kind: string }) => t?.kind === 'name';
	// the bracket each token stands in: a name in a list (`simp [subst, vars]`) is a name
	// (not a step after `by` inside the list: `rw [show a = b by grind]`)
	const inList = new Set<number>();
	{
		const stack: string[] = [];
		let byAt = -1;
		sig.forEach((t, i) => {
			if (stack.at(-1) === '[' && byAt < 0) inList.add(i);
			if (t.text === 'by' && stack.at(-1) === '[') byAt = stack.length;
			for (const ch of t.text) {
				if ('([{⟨'.includes(ch)) stack.push(ch);
				else if (')]}⟩'.includes(ch)) stack.pop();
			}
			if (byAt >= 0 && (stack.length < byAt || (t.text === ',' && stack.length === byAt)))
				byAt = -1;
		});
	}
	/** The first of a line's tokens, a part's bullet left out. */
	const lineHead = (t: (typeof sig)[number]): (typeof sig)[number] | undefined => {
		const from = text.lastIndexOf('\n', t.start - 1) + 1;
		return sig.find((x) => x.start >= from && x.text !== '·');
	};
	// the parts' names after `where` (`where symm _ _ := …`): a line's first name, at the depth of the
	// first line after `where`, before its `:=`
	const whereAt = sig.find((x) => x.text === 'where');
	const fieldDepth = (() => {
		if (!whereAt) return -1;
		const nl = text.indexOf('\n', whereAt.start);
		const first = nl < 0 ? undefined : sig.find((x) => x.start > nl);
		return first ? first.start - (text.lastIndexOf('\n', first.start - 1) + 1) : -1;
	})();
	const isField = (t: (typeof sig)[number], i: number) => {
		if (!whereAt || t.start < whereAt.start || lineHead(t) !== t) return false;
		if (t.start - (text.lastIndexOf('\n', t.start - 1) + 1) !== fieldDepth) return false;
		const eol = text.indexOf('\n', t.start);
		for (let k = i + 1; k < sig.length && (eol < 0 || sig[k].start < eol); k++) {
			if (sig[k].text === ':=' || sig[k].text === ':') return true;
			if (sig[k].kind !== 'name' && sig[k].text !== '_' && !/^[({⦃[⟨)}⦄\]⟩]+$/u.test(sig[k].text))
				return false;
		}
		return false;
	};
	const named = (t: (typeof sig)[number]) => {
		// (`this` is Lean's word for the fact without a name, wherever it is used: `rw [this]`)
		if (t.kind !== 'name' || t.text === 'this') return false;
		const i = sig.indexOf(t);
		if (inList.has(i)) return true;
		if (aName(t.start, t.text) || isField(t, i)) return true;
		const prev = sig[i - 1];
		const next = sig[i + 1];
		if (
			prev &&
			/^(?:theorem|lemma|def|abbrev|instance|structure|class|inductive|opaque|axiom|alias|have|let|set|obtain|intro|intros|rintro|fun|λ|with|section|namespace|end)$/u.test(
				prev.text
			)
		)
			return true;
		if (next && (next.text === ':' || /^:\s/u.test(next.text))) return true;
		// in a group of binders: `(a ext b : T)`, `fun x ext =>`
		let j = i - 1;
		while (isName(sig[j])) j--;
		let k = i + 1;
		while (isName(sig[k])) k++;
		const open = sig[j]?.text ?? '';
		const close = sig[k]?.text ?? '';
		if (/[({⦃[⟨]$/u.test(open) && /^:/u.test(close)) return true;
		if (/^(?:fun|λ|intro|intros|rintro)$/u.test(open) && /^(?:=>|↦)?/u.test(close)) return true;
		return false;
	};
	// `rfl` in a pattern (`rintro ⟨q, rfl⟩`) substitutes; it is not the proof `rfl`
	const patternRfl = /\b(?:rintro|obtain|rcases)\b[^\n]*\brfl\b/u.test(text);
	// `_` first on a line, before a relation, is a calculation's left side: the right side of the line before
	const calcBlank = (x: (typeof sig)[number]) =>
		x.text === '_' &&
		lineHead(x) === x &&
		/^(?:=|≠|<|>|≤|≥|∣|⊆|⊂|↔|→|≡|≃)$/u.test(sig[sig.indexOf(x) + 1]?.text ?? '');
	// `in` as its note says it: after `open …`, `set_option …`, `variable …`, `include …`, `omit …`,
	// or in `conv in` (not `for x in l`, `∀ᶠ x in f`, nor a sum's `in`)
	const IN_HEADS = /^(?:open|set_option|variable|include|omit|conv|conv_lhs|conv_rhs)$/u;
	for (const k of WORD_KEYS) {
		if (k === 'rfl' && patternRfl) continue;
		if (k === 'calc _') {
			const t = sig.find(calcBlank);
			if (t) found.push({ k, at: t.start });
		} else if (k === 'in') {
			const t = sig.find((x) => x.text === 'in' && IN_HEADS.test(lineHead(x)?.text ?? ''));
			if (t) found.push({ k, at: t.start });
		} else if (k === '_') {
			const t = toks.find((x) => x.text === '_' && !calcBlank(x));
			if (t) found.push({ k, at: t.start });
		} else if (/^[\p{L}_][\p{L}\p{N}_!?]*$/u.test(k)) {
			const t = sig.find(
				(x) => (x.kind === 'name' || x.kind === 'keyword') && x.text === k && !named(x)
			);
			if (t) found.push({ k, at: t.start });
		} else if (k === '·') {
			// the bullet that begins a part; a `·` inside a term is a function's argument
			const m = /^[ \t]*·/mu.exec(text);
			if (m) found.push({ k, at: m.index });
		} else {
			const at = bare.indexOf(k);
			if (at >= 0) found.push({ k, at });
		}
	}
	return found.sort((a, b) => a.at - b.at).map((f) => f.k);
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

/** Every formula text a block's reading prints, joined. */
/** Every formula a block's reading prints: the statement, what is left to prove, facts and their reasons. */
export function printedFormulas(r: ReadBlock): Formula[] {
	const says: Say[] = [];
	if (r.statement) {
		says.push(r.statement.say, ...(r.statement.start ?? []));
		if (r.statement.proof)
			says.push(
				r.statement.proof.say,
				...r.statement.proof.why.flatMap((w) => [w.lead ?? [], w.say, w.more ?? []])
			);
	}
	for (const s of r.steps)
		says.push(
			s.lead,
			s.say,
			...s.changed,
			...s.why.flatMap((w) => [w.lead ?? [], w.say, w.more ?? []])
		);
	return says.flat().flatMap((p) => (p.t === 'math' ? [p.f] : []));
}

/** A name Lean made up, as Lean prints it: `n✝`, `x✝¹`. */
const MADE_NAME = /[\p{L}_][\p{L}\p{N}_']*[✝†][⁰¹²³⁴⁵⁶⁷⁸⁹]*/gu;

/** The logic's own words, and `rfl`: their library descriptions add nothing ("Exists: Existential quantification."); the reading says what `rfl` does. */
const LOGIC = new Set([
	'Exists',
	'And',
	'Or',
	'Iff',
	'Not',
	'Eq',
	'True',
	'False',
	'rfl',
	'Eq.refl'
]);

/** An equation of a definition by cases, as Lean records it: its patterns and its right side. */
interface EquationInfo {
	range: number[];
	patterns: number[][];
	rhs?: number[];
}

/** The lead the reading gave each row ("First case."), for a picture to name it the same way. */
const leads = new WeakMap<Row, Say>();
export const readLead = (r: Row): Say | undefined => leads.get(r);
/** The kind of step the reading made of each row with a lead ("in each": a step said once for every part). */
const leadKinds = new WeakMap<Row, ReadKind | 'in each'>();
export const readLeadKind = (r: Row): ReadKind | 'in each' | undefined => leadKinds.get(r);

/** A proof's rows in the order written: each row, then the rows under it. */
const flatCache = new WeakMap<ProofModel, Row[]>();
function flatRows(model: ProofModel): Row[] {
	let out = flatCache.get(model);
	if (!out) {
		const acc: Row[] = [];
		const walk = (rs: Row[]) => {
			for (const r of rs) {
				acc.push(r);
				walk(r.children ?? []);
			}
		};
		walk(model.rows);
		out = acc;
		flatCache.set(model, out);
	}
	return out;
}

/**
 * The step whose record makes the goal a part works on: the last step before it whose goals after
 * hold that goal (by Lean's `mvarId`) and whose goals before do not (`rcases h with h1 | h1`, a
 * `constructor`, a `by_cases`).
 */
function openerOf(model: ProofModel, stepId: number): number | undefined {
	const data = model.data;
	const steps = data.tacticSteps;
	const s = steps.find((t) => t.id === stepId);
	const mv = s ? data.goals[s.goalsBefore[0]]?.mvarId : undefined;
	if (!s || !mv || !s.range) return undefined;
	const has = (ks: string[]) => ks.some((k) => data.goals[k]?.mvarId === mv);
	let best: (typeof steps)[number] | undefined;
	for (const t of steps)
		if (
			!t.discarded &&
			t.id !== stepId &&
			t.range &&
			t.range[5] <= s.range[2] &&
			has(t.goalsAfter) &&
			!has(t.goalsBefore) &&
			(!best || t.range[5] > best.range![5])
		)
			best = t;
	return best?.id;
}

/** The first step of a row in Lean's record: a step's own, a header's first child's (tactic rows only). */
function firstStep(model: ProofModel, r: Row): TacticStepLike | undefined {
	const steps = model.data.tacticSteps;
	// (a step's own record; a header's is that of the first step inside it)
	if (r.role === 'header')
		for (const c of r.children) {
			if (c.origin !== 'tactic' || c.stepId == null) continue;
			const t = steps.find((x) => x.id === c.stepId);
			if (t?.goalsBefore.length) return t;
		}
	return r.origin === 'tactic' && r.stepId != null
		? steps.find((t) => t.id === r.stepId)
		: undefined;
}
type TacticStepLike = ProofModel['data']['tacticSteps'][number];

/** The key of the first goal a step row works on, in Lean's record. */
function goalKey(model: ProofModel, r: Row): string {
	return firstStep(model, r)?.goalsBefore[0] ?? '';
}

/**
 * The goal a row works on, by Lean's name for it. A header (`·`, `case … =>`) is Lean's step for
 * the goal it closes; otherwise the first goal of its first step, or a case's own.
 */
function goalOfRow(model: ProofModel, r: Row): string | undefined {
	const data = model.data;
	if (r.role === 'header' && r.origin === 'tactic' && r.stepId != null) {
		const own = data.tacticSteps.find((t) => t.id === r.stepId);
		if (own) {
			const after = new Set(own.goalsAfter.map((k) => data.goals[k]?.mvarId));
			const closed = own.goalsBefore.map((k) => data.goals[k]?.mvarId).filter((m) => !after.has(m));
			if (closed.length === 1) return closed[0];
		}
	}
	const t = firstStep(model, r);
	const g = t ? data.goals[t.goalsBefore[0]]?.mvarId : undefined;
	return g ?? (r.origin === 'branch' ? r.goalMvar : undefined);
}

/** A declaration's steps in Lean's record (Lean's names for goals are its own per declaration). */
const declStepsCache = new WeakMap<ProofModel, TacticStepLike[]>();
function declSteps(model: ProofModel): TacticStepLike[] {
	let out = declStepsCache.get(model);
	if (!out) {
		const d = model.decl.range;
		out = model.data.tacticSteps.filter(
			(t) => !t.discarded && !!t.range && t.range[2] >= d[2] && t.range[5] <= d[5]
		);
		declStepsCache.set(model, out);
	}
	return out;
}

/** The ids of the tactic steps the model has rows for. */
const rowStepsCache = new WeakMap<ProofModel, Set<number>>();
function rowSteps(model: ProofModel): Set<number> {
	let out = rowStepsCache.get(model);
	if (!out) {
		out = new Set();
		const walk = (rs: Row[]) => {
			for (const r of rs) {
				if (r.origin === 'tactic' && r.stepId != null) out!.add(r.stepId);
				walk(r.children);
				for (const x of r.side ?? []) walk(x.children);
			}
		};
		walk(model.rows);
		rowStepsCache.set(model, out);
	}
	return out;
}

/**
 * The split a goal is a part of, from Lean's record: the step that made it (the one starting
 * before `at` whose goals after hold it and whose goals before do not; of several, the one that
 * ends last, then the outermost), and the goals it made that a later step works on (a goal Lean
 * leaves that no step works on is one the others fill in: `apply le_trans` leaves the middle term
 * `?b : ℝ`, which `apply h₀` settles). k is the goal's place among them, n how many there are.
 */
function splitOf(
	model: ProofModel,
	mv: string,
	at: number
): { k: number; n: number; by: number } | undefined {
	const data = model.data;
	const mvs = (ks: string[]) => ks.map((k) => data.goals[k]?.mvarId);
	// (only a step the proof is written with makes parts: not one Lean runs inside it, as the
	// `refine` inside `have … := by …` that leaves the claim's proof and the rest)
	const written = rowSteps(model);
	let by: TacticStepLike | undefined;
	for (const t of declSteps(model)) {
		if (!written.has(t.id)) continue;
		const r = t.range!;
		if (r[2] > at || !mvs(t.goalsAfter).includes(mv) || mvs(t.goalsBefore).includes(mv)) continue;
		if (!by || r[5] > by.range![5] || (r[5] === by.range![5] && r[2] < by.range![2])) by = t;
	}
	if (!by) return undefined;
	const made = madeBy(model, by);
	const k = made.indexOf(mv);
	return k >= 0 ? { k: k + 1, n: made.length, by: by.id } : undefined;
}

/**
 * The split a row's goal is a part of, and whether Lean's name for the goal is one that split
 * gave it: the goal's tag differs from that of the goal the split's step worked on. A `rw` whose
 * rule has a condition keeps the goal's name on the rewritten goal; the parts after a
 * `rsuffices` in a `by_cases`'s second case keep `neg`; neither name says anything of the split.
 */
export function nameOfSplit(model: ProofModel, r: Row): { by: number; given: boolean } | undefined {
	const data = model.data;
	const mv = goalOfRow(model, r);
	const at = r.range?.[2];
	if (!mv || at == null) return undefined;
	const split = splitOf(model, mv, at);
	const opener = split ? data.tacticSteps.find((t) => t.id === split.by) : undefined;
	if (!split || !opener) return undefined;
	const mine = opener.goalsAfter.map((k) => data.goals[k]).find((g) => g?.mvarId === mv)?.caseTag;
	const before = data.goals[opener.goalsBefore[0]]?.caseTag;
	// a step that leaves one goal makes no parts: a name it gave (`use xs` leaves `right` of
	// `x ∈ s \ t`) names no part; one it carried on came from further up, where the record is not read
	if (split.n < 2) return mine && mine !== before ? { by: split.by, given: false } : undefined;
	return { by: split.by, given: !!mine && mine !== before };
}

/**
 * What each part of a split is, where Lean's record tells: the main goal is the one that keeps
 * the name of the goal the step worked on (a rewrite's rewritten statement, the rest of the proof
 * after `have h : P`), and it must be the only one. Beside it a rewrite's or an `apply`'s other
 * goals are the rule's own conditions; `have h : P` leaves the claim; `rsuffices` leaves the
 * proof that the claim is enough (the main goal, with what is taken from the claim) and the
 * claim. Undefined where the record does not tell (`refine ⟨?_, ?_⟩`, `constructor`, …).
 */
export type PartRole =
	| { role: 'main' }
	| { role: 'side'; goal: string }
	| { role: 'claim'; name: string }
	| { role: 'why' }
	| { role: 'enough'; goal: string };
export function partRoles(model: ProofModel, by: number): (PartRole | undefined)[] | undefined {
	const data = model.data;
	const step = data.tacticSteps.find((t) => t.id === by);
	const row = rowOfStep(model, by);
	if (!step || !row) return undefined;
	const made = madeBy(model, step);
	if (made.length < 2) return undefined;
	const goalOf = (mv: string) =>
		step.goalsAfter.map((k) => data.goals[k]).find((g) => g?.mvarId === mv);
	const before = data.goals[step.goalsBefore[0]]?.caseTag;
	const mains = made.filter((mv) => goalOf(mv)?.caseTag === before);
	if (mains.length !== 1) return undefined;
	const lean = row.lean.trim();
	const main = (mv: string) => mv === mains[0];
	if (/^(?:rw|rwa|rewrite|nth_rewrite|nth_rw|erw|rw_mod_cast|apply)\b/u.test(lean))
		return made.map((mv) =>
			main(mv) ? { role: 'main' } : { role: 'side', goal: goalOf(mv)?.type ?? '' }
		);
	const have = /^have\s+(?:([^\s:⟨(]+)\s*)?:(?!=)/u.exec(lean);
	if (have && !/:=/u.test(lean) && !/\bby\s*$/u.test(lean))
		return made.map((mv) =>
			main(mv) ? { role: 'main' } : { role: 'claim', name: have[1] ?? 'this' }
		);
	if (/^rsuffices\b/u.test(lean))
		return made.map((mv) =>
			main(mv) ? { role: 'why' } : { role: 'enough', goal: goalOf(mv)?.type ?? '' }
		);
	return undefined;
}

/** Words that say a step leaves several things to prove (the guard over every data file reads them too). */
export const ANNOUNCED =
	/(?:two|three|four|five|six|seven|eight|nine|ten|\d+) (?:parts|cases|things|side conditions)|side condition|each of these|each of the|Two cases|One case for each|One part for each|splits into|In each of the|Why that is enough is proved first|so there are|In two steps|then the proof goes on|in parts:|This splits part/u;

/** The top-level pieces of a list written `[a; b]`, split at its own `;` (not those inside brackets). */
function splitList(inner: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let cur = '';
	for (const ch of inner) {
		if ('([{⟨'.includes(ch)) depth++;
		else if (')]}⟩'.includes(ch)) depth--;
		if (ch === ';' && depth === 0) {
			out.push(cur.trim());
			cur = '';
		} else cur += ch;
	}
	if (cur.trim()) out.push(cur.trim());
	return out;
}

/**
 * `t <;> [a; b]`: a row whose first child is the `<;>` block before the list. The block is read on
 * its own; the list gives each part its own step, said in order: "Then, in the first part, `a`; in
 * the second, `b`."
 */
function focusList(
	r: Row
):
	| { host: Row; say: Say; own?: { k: number; line: number; col: number; lean: string }[] }
	| undefined {
	const inner = r.children[0];
	if (inner?.role !== 'header' || inner.tag !== '<;>' || inner.range?.[2] !== r.range?.[2])
		return undefined;
	const m = /<;>\s*\[([\s\S]*)\]\s*$/u.exec(r.lean);
	const host = inner.children[0];
	if (!m || !host) return undefined;
	const raw = splitList(m[1]);
	const steps = raw.map((x) => x.replace(/\s+/gu, ' '));
	if (steps.length < 2) return undefined;
	// a long step is named by its head and its line, not quoted whole
	const listAt = m.index + m[0].indexOf('[') + 1;
	let seen = 0;
	const lineOf = raw.map((x) => {
		const at = r.lean.indexOf(x, seen === 0 ? listAt : seen);
		seen = at + x.length;
		return (r.range?.[0] ?? 0) + (r.lean.slice(0, Math.max(at, 0)).match(/\n/gu)?.length ?? 0);
	});
	const shown = (x: string, k: number): Say => {
		if (Array.from(x).length <= LONG) return [code(x)];
		const head = /^(\S+)(?:\s+([^\s:]+))?/u.exec(x);
		const named = head?.[2] && /^(?:let|set|have|obtain|show|suffices)$/u.test(head[1]);
		return [
			code(named ? `${head[1]} ${head[2]}` : (head?.[1] ?? x)),
			text(`, written in full on line ${lineOf[k]}`)
		];
	};
	const ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
	// each part's step on a line of its own: the sentence says where, and each line is read there
	const colOf = raw.map((x, k) => {
		const at = r.lean.indexOf(x, k === 0 ? listAt : 0);
		const before = r.lean.slice(0, Math.max(at, 0));
		// (the row's text is set back by its column on every line)
		return before.length - (before.lastIndexOf('\n') + 1) + (r.range?.[1] ?? 0);
	});
	if (lineOf.every((l, k) => l !== r.range?.[0] && lineOf.indexOf(l) === k))
		return {
			host,
			say: [
				text(
					` Each part then has a step of its own, on ${lineOf.length === 2 ? `lines ${lineOf[0]} and ${lineOf[1]}` : `lines ${lineOf.slice(0, -1).join(', ')} and ${lineOf[lineOf.length - 1]}`}.`
				)
			],
			own: raw.map((x, k) => ({ k, line: lineOf[k], col: colOf[k], lean: x.trim() }))
		};
	return {
		host,
		say: [
			text(' Then a step of its own in each part:'),
			...steps.flatMap((x, k) => [
				text(
					`${k ? (k === steps.length - 1 ? '; and in the ' : '; in the ') : ' in the '}${ord[k] ?? `part ${k + 1}`}${k ? '' : ' part'}, `
				),
				...shown(x, k)
			]),
			text('.')
		]
	};
}

/**
 * The names each alternative of an `rcases … with a | b` or `obtain a | b := …` pattern gives,
 * one list per alternative (`rfl` is kept as a name: that alternative is an equation used up at
 * once); undefined when the pattern has no top-level `|`, or when an alternative names nothing.
 */
function orNames(lean: string): string[][] | undefined {
	const m =
		/^rcases\b[\s\S]*?\swith\s+([\s\S]*)$/u.exec(lean) ??
		/^obtain\s+([\s\S]*?)\s*(?::=|:\s)/u.exec(lean);
	if (!m) return undefined;
	let pat = m[1].trim();
	while (pat.startsWith('(') && pat.endsWith(')') && closesAt(pat) === pat.length - 1)
		pat = pat.slice(1, -1).trim();
	const alts: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < pat.length; i++) {
		const c = pat[i];
		if ('(⟨['.includes(c)) depth++;
		else if (')⟩]'.includes(c)) depth--;
		else if (c === '|' && depth === 0) {
			alts.push(pat.slice(from, i));
			from = i + 1;
		}
	}
	alts.push(pat.slice(from));
	if (alts.length < 2) return undefined;
	const names = alts.map((a) =>
		(a.match(/[^\s()⟨⟩[\],|:@-]+/gu) ?? []).filter((w) => w !== '_' && !w.startsWith('-'))
	);
	return names.every((n) => n.length > 0) ? names : undefined;
}

/** Where the bracket that opens `s` closes. */
function closesAt(s: string): number {
	let depth = 0;
	for (let i = 0; i < s.length; i++) {
		if (s[i] === '(') depth++;
		else if (s[i] === ')' && --depth === 0) return i;
	}
	return -1;
}

/**
 * For each goal a step leaves, the facts Lean's record has in it that the goal the step worked on
 * did not (by Lean's own name for each fact, so `rcases h with h | h` gives a new `h` in each).
 */
function newEach(model: ProofModel, r: Row): { name: string; type: Formula }[][] | undefined {
	const names = orNames(r.lean.trim());
	if (!names) return undefined;
	const data = model.data;
	const step = r.stepId != null ? data.tacticSteps.find((t) => t.id === r.stepId) : undefined;
	const before = step ? data.goals[step.goalsBefore[0]] : undefined;
	if (!step || !before) return undefined;
	const made = madeBy(model, step);
	if (names.length !== made.length) return undefined;
	const had = new Set(before.hyps);
	// an `rfl` alternative is its side of the "or" itself, which the step uses up at once
	const ors = names.some((n) => n.includes('rfl'))
		? orSides(r.lean.trim(), before, data)
		: undefined;
	if (ors === null || (ors && ors.length !== names.length)) return undefined;
	return made.map((mv, i) => {
		if (names[i].length === 1 && names[i][0] === 'rfl')
			return ors ? [{ name: '', type: { text: ors[i] } }] : [];
		const g = step.goalsAfter.map((k) => data.goals[k]).find((x) => x?.mvarId === mv);
		return (g?.hyps ?? [])
			.filter((h) => !had.has(h))
			.map((h) => data.hyps[h])
			.filter((h) => h && h.isProp && names[i].includes(h.userName))
			.map((h) => ({ name: h.userName, type: { text: h.type } }));
	});
}

/**
 * The sides of the "or" a pattern takes apart, from its statement: the fact `rcases h with …`
 * names (as the goal before the step has it), or the statement `obtain … : A ∨ B := …` writes.
 * Null when the statement is not at hand (`rcases (zero_le r).eq_or_lt with …`).
 */
function orSides(
	lean: string,
	before: ProofModel['data']['goals'][string],
	data: ProofModel['data']
): string[] | null {
	const h = /^rcases\s+([^\s()]+)\s+with\b/u.exec(lean)?.[1];
	const named = h
		? before.hyps.map((k) => data.hyps[k]).find((x) => x?.userName === h)?.type
		: undefined;
	const stated = /^obtain\s+[\s\S]*?\s:\s([\s\S]*?)\s*:=/u.exec(lean)?.[1];
	const t = named ?? stated;
	if (!t) return null;
	const sides: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if ('(⟨[{'.includes(c)) depth++;
		else if (')⟩]}'.includes(c)) depth--;
		else if (c === '∨' && depth === 0) {
			sides.push(t.slice(from, i).trim());
			from = i + 1;
		}
	}
	sides.push(t.slice(from).trim());
	return sides;
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/**
 * A statement as it is in each of several parts: the statement alone where it is the same in all,
 * else each statement with the parts it is in ("p 0 = false in the first and second parts, and
 * p 0 = true in the third and fourth").
 */
function partsSay(fs: (Formula | undefined)[]): Say {
	const known = fs.filter((f): f is Formula => !!f);
	if (known.length === fs.length && known.every((f) => f.text === known[0].text))
		return [math(known[0])];
	const groups: { f: Formula; at: number[] }[] = [];
	fs.forEach((f, k) => {
		if (!f) return;
		const g = groups.find((x) => x.f.text === f.text);
		if (g) g.at.push(k);
		else groups.push({ f, at: [k] });
	});
	const words = (at: number[]) => {
		const w = at.map((k) => ORDINALS[k] ?? `${k + 1}th`);
		return w.length === 1 ? w[0] : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
	};
	return groups.flatMap((g, i) => [
		...(i === 0
			? []
			: [text(groups.length === 2 ? ' and ' : i === groups.length - 1 ? ', and ' : ', ')]),
		math(g.f),
		text(` in the ${words(g.at)} part${g.at.length > 1 ? 's' : ''}`)
	]);
}

const splitIds = new WeakMap<ProofModel, Set<number>>();
const splitsCache = new WeakMap<ProofModel, ReturnType<typeof splitsOf>>();
function splitsCached(model: ProofModel): ReturnType<typeof splitsOf> {
	let out = splitsCache.get(model);
	if (!out) splitsCache.set(model, (out = splitsOf(model)));
	return out;
}
/** The parts a step row makes, by Lean's record, and their roles where it tells. */
function partsMade(
	model: ProofModel,
	r: Row
): { n: number; roles?: (PartRole | undefined)[] } | undefined {
	if (r.origin !== 'tactic' || r.stepId == null) return undefined;
	const step = model.data.tacticSteps.find((t) => t.id === r.stepId);
	if (!step || step.discarded) return undefined;
	const made = madeBy(model, step);
	// (a split is one whose parts the reading finds as parts of it)
	let ids = splitIds.get(model);
	if (!ids) splitIds.set(model, (ids = new Set(splitsCached(model).map((x) => x.by))));
	if (made.length < 2 || !ids.has(step.id)) return undefined;
	return { n: made.length, roles: partRoles(model, step.id) };
}

/** A part's role, by the split it is a part of. */
function roleOf(model: ProofModel, split: { k: number; by: number }): PartRole | undefined {
	return partRoles(model, split.by)?.[split.k - 1];
}

/** The lead a part's role gives it: none for the main line, which is the proof going on. */
function roleLead(role: PartRole): Say | null {
	switch (role.role) {
		case 'main':
			return null;
		case 'side':
			return [text('The side condition: '), math({ text: role.goal }), text('.')];
		case 'claim':
			return [text('The proof of '), code(role.name), text('.')];
		case 'why':
			return [text('Why that is enough.')];
		case 'enough':
			return [text('Now the proof of '), math({ text: role.goal }), text('.')];
	}
}

/**
 * The part of an earlier split a step works inside, from Lean's record: the goal it works on, followed
 * back through the steps that made it until a step that made several parts. A part that is the main
 * line of its split (the proof going on) is no part of its own: the search goes on above it.
 */
export function enclosingPart(
	model: ProofModel,
	by: number
): { by: number; k: number; n: number } | undefined {
	const data = model.data;
	let step = data.tacticSteps.find((t) => t.id === by);
	for (let guard = 0; step?.range && guard < 500; guard++) {
		const mv = data.goals[step.goalsBefore[0]]?.mvarId;
		if (!mv) return undefined;
		const sp = splitOf(model, mv, step.range[2]);
		if (!sp) return undefined;
		if (sp.n >= 2 && roleOf(model, sp)?.role !== 'main') return sp;
		step = data.tacticSteps.find((t) => t.id === sp.by);
	}
	return undefined;
}

/** The goals a step made that a later step works on (its parts), by Lean's names, in its order. */
function madeBy(model: ProofModel, by: TacticStepLike): string[] {
	const data = model.data;
	const mvs = (ks: string[]) => ks.map((k) => data.goals[k]?.mvarId);
	const before = new Set(mvs(by.goalsBefore));
	// (a goal worked on inside the step's own text, `have … := by …`, is not one of its parts)
	const end = by.range![5];
	const worked = new Set(
		declSteps(model)
			.filter((t) => t.range![2] >= end)
			.map((t) => data.goals[t.goalsBefore[0]]?.mvarId)
	);
	return mvs(by.goalsAfter).filter((m): m is string => !!m && !before.has(m) && worked.has(m));
}

/**
 * Every split of a proof by Lean's record, for checking the reading: the step that made it, and
 * for each of its parts the first row that works on it, and whether that row is one done for
 * several parts at once (`<;>`, `all_goals`).
 */
export function splitsOf(
	model: ProofModel
): { by: number; n: number; parts: { k: number; row?: Row; together: boolean }[] }[] {
	const together = togetherRows(model);
	const order = stepsOf(model.rows);
	const out: ReturnType<typeof splitsOf> = [];
	for (const t of declSteps(model)) {
		if (!rowSteps(model).has(t.id)) continue;
		const made = madeBy(model, t);
		if (made.length < 2) continue;
		// (a goal is a part of the step that made it as the reading finds it)
		const parts = made.map((mv, i) => {
			const row = order.find((r) => goalOfRow(model, r) === mv);
			const each =
				!!row &&
				(together.has(row) ||
					(row.role === 'header' && /^(?:<;>|all_goals|any_goals)$/u.test(row.tag)) ||
					closesSeveral(model, row, t.id));
			return { k: i + 1, row, together: each };
		});
		if (parts.every((p) => !p.row || splitOf(model, made[p.k - 1], p.row.range![2])?.by === t.id))
			out.push({ by: t.id, n: made.length, parts });
	}
	return out;
}

/** The model's row for a tactic step. */
function rowOfStep(model: ProofModel, id: number): Row | undefined {
	let found: Row | undefined;
	const walk = (rs: Row[]) => {
		for (const r of rs) {
			if (found) return;
			if (r.origin === 'tactic' && r.stepId === id) found = r;
			walk(r.children);
			for (const x of r.side ?? []) walk(x.children);
		}
	};
	walk(model.rows);
	return found;
}

/** Whether a row's step closes several of the parts a split made at once (`exacts [a, b]`). */
function closesSeveral(model: ProofModel, r: Row, by: number): boolean {
	const data = model.data;
	const t = firstStep(model, r);
	const opener = data.tacticSteps.find((x) => x.id === by);
	if (!t || !opener) return false;
	const made = new Set(madeBy(model, opener));
	const after = new Set(t.goalsAfter.map((k) => data.goals[k]?.mvarId));
	return (
		t.goalsBefore.map((k) => data.goals[k]?.mvarId).filter((m) => m && made.has(m) && !after.has(m))
			.length > 1
	);
}

/** The rows done for several parts at once: under `t <;> u` (u) and `all_goals`, `any_goals`. */
function togetherRows(model: ProofModel): Set<Row> {
	const together = new Set<Row>();
	const walk = (rs: Row[], inside: boolean) => {
		for (const r of rs) {
			// (a lane's bar above it, which Lean's record places on the line of `t`, with it)
			if (inside) together.add(r);
			if (inside && r.armHead) together.add(r.armHead);
			const each =
				r.role === 'header' && (r.tag === '<;>' || /^(?:all_goals|any_goals)$/u.test(r.tag));
			r.children.forEach((c, i) => walk([c], inside || (each && !(r.tag === '<;>' && i === 0))));
			for (const x of r.side ?? []) walk(x.children, inside);
		}
	};
	walk(model.rows, false);
	return together;
}

/**
 * A part's place among the goals the step that made it left (`apply ConcaveOn.sub` leaves 2).
 * `{ k: 0, n: 0 }` where the record says the block is no part of a split: it works on the goal
 * its own part, or a part before it, already works on (each `repeat` inside an `all_goals`), or
 * on the one goal the step before it left. Undefined where the record does not say.
 */
function partsByRecord(
	model: ProofModel,
	r: Row
): { k: number; n: number; by?: number } | undefined {
	const notPart = { k: 0, n: 0 };
	// a part of a term (`⟨…, …⟩`): its place among the parts the term's row holds
	if (r.origin === 'branch' && r.id.startsWith('eb')) {
		const parent = r.parentId ? model.byId.get(r.parentId) : undefined;
		const i = parent?.children.indexOf(r) ?? -1;
		return parent && i >= 0 && parent.children.length > 1
			? { k: i + 1, n: parent.children.length }
			: undefined;
	}
	// a calculation's link left to prove below (`_ = … := ?_`): a step of the calculation
	if (r.origin === 'term') return notPart;
	const mv = goalOfRow(model, r);
	const at = r.range?.[2];
	if (!mv || at == null) return undefined;
	const parent = r.parentId ? model.byId.get(r.parentId) : undefined;
	const sib = parent ? parent.children : model.rows;
	const i = sib.indexOf(r);
	if (
		(parent?.role === 'header' && goalOfRow(model, parent) === mv) ||
		(i > 0 && sib.slice(0, i).some((x) => x.role === 'header' && goalOfRow(model, x) === mv))
	)
		return notPart;
	const split = splitOf(model, mv, at);
	return split && split.n < 2 ? notPart : split;
}

/**
 * The lead of a part's first step when the part has no header: what its header would say (a
 * direction, a case of an "or", a step of an induction, its place), from Lean's name for the goal.
 * The part a `wlog` leaves after its "why that is enough" is the proof itself, under the assumption.
 */
function untitledLead(
	r: Row,
	u: { k: number; n: number; tag?: string; wlog?: string; by?: number },
	ctx: StepContext
): Say {
	if (u.wlog)
		return [text('Now the proof itself, where '), math({ text: u.wlog }), text(' holds.')];
	const head = stepSay(
		{ ...r, role: 'header', caseTag: u.tag, arm: undefined, lean: '', children: [], side: [] },
		[],
		{ ...ctx, partOf: { k: u.k, n: u.n } }
	);
	return head.kind === 'part'
		? head.lead
		: partLead(ctx.tagGiven === false ? undefined : u.tag, u.k, u.n);
}

const untitledCache = new WeakMap<
	ProofModel,
	Map<Row, { k: number; n: number; tag?: string; wlog?: string; by?: number }>
>();
function untitledOf(
	model: ProofModel
): Map<Row, { k: number; n: number; tag?: string; wlog?: string; by?: number }> {
	let out = untitledCache.get(model);
	if (!out) untitledCache.set(model, (out = partsUntitled(model)));
	return out;
}

/**
 * The steps that take up a part of a split with no header of their own (`constructor`, `· …` for
 * the first goal, then the rest of the proof for the second): the first row that works on each
 * such goal, with its place. A part done together with others (`<;>`, `all_goals`) has none.
 */
function partsUntitled(
	model: ProofModel
): Map<Row, { k: number; n: number; tag?: string; wlog?: string; by?: number }> {
	const out = new Map<Row, { k: number; n: number; tag?: string; wlog?: string; by?: number }>();
	const seen = new Set<string>();
	const together = togetherRows(model);
	// a term put together from parts (`⟨…, …⟩`): a part that is one row has no header, its row
	// carries the count
	const terms = (rs: Row[]) => {
		for (const r of rs) {
			if (r.children.some((c) => c.id.startsWith('eb')))
				r.children.forEach((c, i) => {
					if (!c.id.startsWith('eb')) out.set(c, { k: i + 1, n: r.children.length });
				});
			terms(r.children);
			for (const x of r.side ?? []) terms(x.children);
		}
	};
	terms(model.rows);
	for (const r of stepsOf(model.rows)) {
		const mv = goalOfRow(model, r);
		if (!mv || seen.has(mv)) continue;
		seen.add(mv);
		if (r.role !== 'step' || r.origin !== 'tactic' || together.has(r)) continue;
		const split = splitOf(model, mv, r.range![2]);
		if (split && split.n >= 2 && !closesSeveral(model, r, split.by)) {
			const opener = rowOfStep(model, split.by);
			const wlog = opener
				? /^wlog\s+[^\s:]+\s*:\s*([\s\S]+?)(?:\s+generalizing\b[\s\S]*)?$/u.exec(opener.lean.trim())
				: null;
			out.set(r, {
				k: split.k,
				n: split.n,
				tag: model.data.goals[goalKey(model, r)]?.caseTag,
				by: split.by,
				...(wlog && split.k > 1 ? { wlog: wlog[1].trim() } : {})
			});
		}
	}
	return out;
}

/**
 * The board just before a row, from Lean's own record of its step (`goalsBefore`), never from the
 * row written above it, which may stand in another branch. A part (`· …`) starts where the step
 * that made its goal started, so that what the part knows anew is its own (`h1`: m % 4 = 3).
 */
function boardBefore(model: ProofModel, r: Row) {
	if (r.stepId !== undefined && r.role === 'header' && r.origin === 'tactic') {
		const by = openerOf(model, r.stepId);
		if (by !== undefined) return boardAtStep(model, r, { step: by, side: 'before' });
	}
	if (r.stepId !== undefined && (r.origin === 'tactic' || r.origin === 'term'))
		return boardAtStep(model, r, { step: r.stepId, side: 'before' });
	if (r.role !== 'step') return boardAfter(model, r);
	// (a row with no record of its own: the row above, as before)
	const all = r.origin === 'tactic' ? flatRows(model) : model.rows;
	const k = all.indexOf(r);
	return k > 0 ? boardAfter(model, all[k - 1]) : boardAtStart(model);
}

/** What was left to prove just before a row, and just after it, when one goal is left. */
function goalsAround(
	model: ProofModel,
	r: Row
): {
	before?: Formula;
	after?: Formula;
	goalsAfter: Formula[];
	added: { name: string; type: Formula }[];
} {
	const one = (b: () => { goals: { target: Formula }[] }) => {
		try {
			const g = b().goals;
			return g.length ? g[0].target : undefined;
		} catch {
			return undefined;
		}
	};
	const facts = (
		b: () => { goals: { facts: { name: string; type: Formula; inst?: boolean }[] }[] }
	) => {
		try {
			return b().goals[0]?.facts.filter((f) => !f.inst) ?? [];
		} catch {
			return [];
		}
	};
	const was = new Set(facts(() => boardBefore(model, r)).map((f) => f.name));
	return {
		before: one(() => boardBefore(model, r)),
		after: one(() => boardAfter(model, r)),
		goalsAfter: (() => {
			try {
				return boardAfter(model, r).goals.map((g) => g.target);
			} catch {
				return [];
			}
		})(),
		added: facts(() => boardAfter(model, r))
			.filter((f) => !was.has(f.name))
			.map((f) => ({ name: f.name, type: f.type }))
	};
}

/**
 * A line of what a step changed that gives a name its meaning: a fact it adds (`Now we also know
 * h: x ≤ n`), one it changes (`Now h says p = 1`), a fact restated on its own line (`hx: x ≤ 2 * n`).
 */
function namesLine(c: Say): boolean {
	const [a, b] = c;
	if (a?.t === 'text' && /^\s*Now (?:we also know|the fact without a name says)\b/u.test(a.s))
		return true;
	if (a?.t === 'text' && /^\s*Now $/u.test(a.s) && b?.t === 'code') return true;
	return a?.t === 'code' && b?.t === 'text' && /^: /u.test(b.s);
}

/**
 * The symbols a row meets, one entry a sign where the sign has a note true for all its meanings:
 * the precise one when the row's pieces give one meaning (it wins over the general note met in
 * the source), the general one when they give two. A sign without such a note keeps each meaning.
 */
function inRow(keys: string[]): string[] {
	const signs = new Map<string, string[]>();
	for (const k of new Set(keys)) {
		const t = SYMBOL_BY_KEY.get(k)!.token;
		signs.set(t, [...(signs.get(t) ?? []), k]);
	}
	return [...signs].flatMap(([t, ks]) => {
		const general = FALLBACK.get(t);
		if (!general) return ks;
		const precise = ks.filter((k) => k !== general);
		return precise.length === 1 ? precise : [general];
	});
}
/** The note true for every meaning of a sign, by the sign. */
const FALLBACK = new Map(SYMBOLS.filter((e) => e.fallback).map((e) => [e.token, e.key]));

/** A sentence's words, with its Lean pieces as written. */
const flatText = (s: Say): string =>
	s.map((p) => (p.t === 'math' ? p.f.text : p.t === 'code' ? p.s : p.s)).join('');

/**
 * A conclusion that uses the theorem it stands in (`exact isEven_two_mul n` in its own proof):
 * the theorem itself, for a smaller case, which is what an induction hypothesis says.
 */
function selfUse(x: StepReading, decl: Declaration): void {
	if (x.kind !== 'conclusion') return;
	const short = decl.name.split('.').pop()!;
	const k = x.say.findIndex(
		(p) => p.t === 'code' && (p.s === decl.name || p.s === short || decl.name.endsWith(`.${p.s}`))
	);
	// (a step done in every part carries its own lead first: "Conclusion. This is …")
	const pre = flatText(x.say.slice(0, k)).trim();
	if (k < 0 || (pre !== 'This is' && pre !== 'Conclusion. This is')) return;
	const head = pre === 'This is' ? [] : [text(' Conclusion.')];
	const rest = x.say.slice(k + 1);
	const u = rest.findIndex((p) => p.t === 'text' && p.s.startsWith(', used for '));
	const end = rest.findIndex((p, i) => i > u && p.t === 'text' && p.s.startsWith('.'));
	const args = u >= 0 && end > u ? rest.slice(u + 1, end) : [];
	x.say = [
		...head,
		text(' This is the theorem itself'),
		...(args.length ? [text(', for '), ...args] : []),
		text(', a smaller case: what an induction hypothesis says.')
	];
	x.why = x.why.filter((w) => w.full !== decl.name);
}

/**
 * An induction or a split whose every part is closed by the same steps (`induction n <;> · dsimp
 * only [V]; infer_instance`), read as one thought: "By induction on `n`; in each of the two
 * cases Lean simplifies … and finds …". Only when the steps after it are the copies the row
 * says once ("In each of the N parts:") and the last of them finishes.
 */
function oneThought(steps: StepReading[]): void {
	for (let i = 0; i < steps.length; i++) {
		const head = steps[i];
		if (head.kind !== 'induction') continue;
		const first = steps[i + 1];
		const lead = first ? flatText(first.lead) : '';
		const m = /^In each of the (\S+) parts:/u.exec(lead);
		if (!first || !m || first.row.range?.[0] !== head.row.range?.[0]) continue;
		let j = i + 1;
		while (j + 1 < steps.length && steps[j + 1].row.range?.[0] === head.row.range?.[0]) j++;
		const tail = steps.slice(i + 1, j + 1);
		// (the last may say it proves every part: the thought says it of each case)
		const proves = (c: Say) => /^This proves (?:both|all) /u.test(flatText(c));
		if (
			!tail.every((t) => t.kind === 'checks' && t.changed.every(proves)) ||
			!tail.at(-1)!.row.closes
		)
			continue;
		// each "Lean simplifies …" as "simplifies …", joined with "and"
		const verbs = tail.map((t, k) => {
			// the whole sentence, lead and words, without the "In each of the N parts:" said once
			const all: Say = [...t.lead, ...t.say].map((p) => ({ ...p }));
			if (k === 0) {
				const p0 = all[0] as { t: 'text'; s: string };
				p0.s = p0.s.slice(m[0].length);
			}
			const words = all.filter((p) => !(p.t === 'text' && !p.s.trim()));
			const f = words[0];
			if (f?.t !== 'text' || !/^\s*Lean /u.test(f.s)) return null;
			words[0] = text(f.s.replace(/^\s*Lean /u, ''));
			const last = words.at(-1);
			if (last?.t === 'text' && last.s.endsWith('.'))
				words[words.length - 1] = text(last.s.slice(0, -1));
			// a lead and its words meet at a space
			return words.flatMap((p, i) =>
				i &&
				p.t === 'text' &&
				!/^[\s,.;:]/u.test(p.s) &&
				words[i - 1].t === 'text' &&
				!/\s$/u.test((words[i - 1] as { s: string }).s)
					? [text(' '), p]
					: [p]
			);
		});
		if (verbs.some((v) => !v)) continue;
		const comma = verbs.some((x) => flatText(x!).includes(', '));
		const v = /^(?:induction|cases|rcases|match)\s+([^\s,]+)/u.exec(
			(head.row.lean ?? '').trim()
		)?.[1];
		if (!v) continue;
		head.lead = [text('By')];
		head.say = [
			text(' induction on '),
			code(v),
			text(`; in each of the ${m[1]} cases Lean `),
			...verbs.flatMap((x, k) => [
				...(k ? [text(k < verbs.length - 1 ? ', ' : comma ? ', and ' : ' and ')] : []),
				...x!
			]),
			text('.')
		];
		head.why = [...head.why, ...tail.flatMap((t) => t.why)];
		head.changed = head.changed.filter((c) => !proves(c));
		steps.splice(i + 1, tail.length);
	}
}

const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/** The glue between facts (`Iff.mpr`, `Eq.symm`): which way a fact is used, not a fact of its own. */
function glueOf(w: WhyFact): string | undefined {
	return (GLUE as Record<string, string>)[w.full] ?? (GLUE as Record<string, string>)[w.name];
}

/** What glue is applied to, as written: `name` in `name.mpr`, or the head of `(name …).mpr`. */
function glueReceiver(full: string, lean: string): string | undefined {
	const dot = escapeRe(full.split('.').pop()!);
	const m =
		new RegExp(
			`(?<![\\p{L}\\p{N}_.'])([\\p{L}_][\\p{L}\\p{N}_'.!?₀-₉]*?)\\.${dot}(?![\\p{L}\\p{N}_'])`,
			'u'
		).exec(lean) ??
		new RegExp(
			`\\(\\s*([\\p{L}_][\\p{L}\\p{N}_'.!?₀-₉]*)[^()]*(?:\\([^()]*\\)[^()]*)*\\)\\.${dot}(?![\\p{L}\\p{N}_'])`,
			'u'
		).exec(lean);
	return m?.[1];
}

/** Glue said of what it is applied to: "the first part of `hb`", "`h`, read from right to left". */
function glueSay(full: string, recv: string): Say {
	if (full === 'And.left') return [text('the first part of '), code(recv)];
	if (full === 'And.right') return [text('the second part of '), code(recv)];
	return [code(recv), text(`, ${(GLUE as Record<string, string>)[full]}`)];
}

/**
 * A sentence whose fact is glue (`This is `And.right`, used for `h``, `By `LT.lt.ne'``): said
 * of the fact it is applied to, and a tactic's word (`By apply hb.1`) is not part of the name.
 */
function glueHead(lead: Say, say: Say, lean: string): void {
	const by = flatText(lead).trim() === 'By';
	const k = say.findIndex(
		(p, i) =>
			p.t === 'code' &&
			((by && i <= 1) ||
				(i > 0 && say[i - 1].t === 'text' && /This is $/u.test((say[i - 1] as { s: string }).s)))
	);
	if (k < 0) return;
	const c = say[k] as { t: 'code'; s: string };
	// `apply hb.1`: the tactic's word is not the fact's
	c.s = c.s.replace(/^(?:apply|exact|refine|refine'|convert!?)\s+/u, '');
	const glue = (GLUE as Record<string, string>)[c.s];
	const part = glue ? null : /^([\p{L}_][\p{L}\p{N}_'.₀-₉]*?)\.(1|2|left|right)$/u.exec(c.s);
	let words: Say | null = null;
	if (part)
		words = [
			text(part[2] === '1' || part[2] === 'left' ? 'the first part of ' : 'the second part of '),
			code(part[1])
		];
	else if (glue) {
		const recv = glueReceiver(c.s, lean);
		if (recv) words = glueSay(c.s, recv);
	}
	if (!words) return;
	// with "used for …" up to the stop when it is the glue's own receiver
	let end = k + 1;
	while (say[end]?.t === 'text' && !(say[end] as { s: string }).s) end++;
	const next = say[end];
	if (glue && next?.t === 'text' && next.s === ', used for ' && say[end + 1]) end += 2;
	else end = k + 1;
	say.splice(k, end - k, ...words);
}

/** A hole Lean names (`?refine_3.refine_1`, `?hs`): a proof still to come, never a name on the page. */
const HOLE = /\?[\p{L}_][\p{L}\p{N}_'.₀-₉]*/gu;

/**
 * A sentence without hole names: a value whose last argument is a hole is the value "(its
 * condition is proved below)"; a hole inside a formula is a blank, `_`.
 */
function withoutHoles(say: Say): Say {
	if (!say.some((p) => p.t === 'math' && HOLE.test(p.f.text))) return say;
	return say.flatMap((p): Say => {
		HOLE.lastIndex = 0;
		if (p.t !== 'math' || !HOLE.test(p.f.text)) return [p];
		const t = p.f.text;
		const last = /^(.*\S)\s+\?[\p{L}_][\p{L}\p{N}_'.₀-₉]*$/u.exec(t);
		if (last && !HOLE.test(last[1].replace(HOLE, '')))
			return [math(last[1].replace(HOLE, '_')), text(' (its condition is proved below)')];
		return [math(t.replace(HOLE, '_'))];
	});
}

/** The names a term binds itself: `fun x h =>`, `fun ⟨xs, xt⟩ ↦`. */
function boundIn(t: string): Set<string> {
	return new Set(
		[...t.matchAll(/\b(?:fun|λ)\s+([^↦]*?)\s*(?:↦|=>)/gu)].flatMap(
			(m) => m[1].replace(/:[^)]*\)/gu, ')').match(/[\p{L}_][\p{L}\p{N}_'₀-₉]*/gu) ?? []
		)
	);
}

/** One name as written: `h`, `Nat.le_trans`, `hb.1` is not one. */
const ONE_NAME = /^[\p{L}_][\p{L}\p{N}_'!?₀-₉]*(?:\.[\p{L}_][\p{L}\p{N}_'!?₀-₉]*)*$/u;

/** A fact in a list as written, in words: a name, a name with glue (`h.symm`), a part (`h.1`). */
function itemSay(item: string): Say {
	const t = item.trim();
	if (ONE_NAME.test(t)) {
		const m = /^(.+)\.([^.]+)$/u.exec(t);
		const glue = m && Object.keys(GLUE).find((g) => g.endsWith(`.${m[2]}`));
		if (m && glue && !/^\p{Lu}/u.test(m[1]))
			return /^And\./u.test(glue)
				? glueSay(glue, m[1])
				: [code(m[1]), text(` ${(GLUE as Record<string, string>)[glue].replace(/^used /u, '')}`)];
		return [code(t)];
	}
	const part = /^(.+)\.(1|2)$/u.exec(t);
	if (part)
		return [
			text(part[2] === '1' ? 'the first part of ' : 'the second part of '),
			...itemSay(part[1].replace(/^\((.*)\)$/u, '$1'))
		];
	const app = splitApp(t);
	return app && ONE_NAME.test(app.head)
		? [
				code(app.head),
				...(app.args.length ? [text(' applied to '), ...list(app.args.map((a) => [code(a)]))] : [])
			]
		: [text('a term on this line')];
}

/**
 * A Why without its glue: `(h_iff …).mpr` is `h_iff`, read from right to left. The glue's line
 * goes. What it says is said on the line of the fact it is applied to, found in the Lean as
 * written (`X.mpr`, `(X …).mpr`); a fact of the proof so used (`h.symm`) gets a line of its own.
 * Glue whose fact the Lean does not show that way is left out, its words with it.
 */
function withoutGlue(why: WhyFact[], lean = ''): WhyFact[] {
	if (!why.some((w) => w.name && glueOf(w))) return why;
	const out = why.filter((w) => !(w.name && glueOf(w)));
	for (const w of why) {
		const phrase = w.name ? glueOf(w) : undefined;
		if (!phrase) continue;
		const recv = glueReceiver(w.full, lean);
		if (!recv) continue;
		const at = out.find(
			(x) => x.name && (x.name === recv || x.full === recv || x.full.endsWith(`.${recv}`))
		);
		const rest = (w.given ?? []).filter((g) => g !== recv);
		if (at) {
			if (!flatText(at.more).includes(phrase.replace(/^read/u, 'Read')))
				at.more = [...at.more, text(` Here it is ${phrase}.`)];
			if (rest.length) {
				if (/^Iff\.mpr?$/u.test(w.full)) at.after = [...(at.after ?? []), ...rest];
				else at.given = [...(at.given ?? []), ...rest];
			}
		} else if ((w.given ?? []).includes(recv))
			out.push({
				name: recv,
				full: recv,
				own: true,
				say: [],
				more: [text(`Here it is ${phrase}.`)],
				given: rest
			});
	}
	return out;
}

/** A Why line's words without its "Given f1 and f2." */
function withoutGiven(more: Say): Say {
	const i = more.findIndex((p) => p.t === 'text' && p.s === ' Given ');
	if (i < 0) return more;
	const j = more.findIndex((p, k) => k > i && p.t === 'text' && p.s.startsWith('.'));
	if (j < 0) return more;
	const rest = (more[j] as { s: string }).s.slice(1);
	return [...more.slice(0, i), ...(rest ? [text(rest)] : []), ...more.slice(j + 1)];
}

/** Past this many characters a statement is set as lines (the guard's limit). */
const LONG_SENTENCE = 400;

/** The kinds of step whose sentence states something proved, and so takes its reason. */
const REASONED = new Set<ReadKind>(['fact', 'claim', 'conclusion', 'contradiction']);

/** A name as Lean writes it, in a term. */
const IDENT = /[\p{L}_][\p{L}\p{N}_'!?₀-₉]*/gu;

/**
 * Where a step's sentence names a fact of its Why that is handed facts of the proof, and does
 * not say them, they follow its name: "By `LE.le.trans` from `hB`, `ut` and `au`, …".
 */
function givenAfterName(x: StepReading, known: Map<string, Formula>): void {
	const saidIn = () =>
		new Set([...x.lead, ...x.say].flatMap((q) => (q.t === 'code' ? (q.s.match(IDENT) ?? []) : [])));
	const insert = (k: number, given: string[]) => {
		const name = x.say[k];
		x.say = [
			...x.say.slice(0, k + 1),
			text(' from '),
			...list(given.map((g) => [code(g)])),
			...x.say.slice(k + 1)
		];
		// the same name in the reason: the facts it is handed follow it there too
		const j = x.reason?.findIndex((q) => q.t === 'code' && name.t === 'code' && q.s === name.s);
		if (x.reason && j !== undefined && j >= 0) {
			const next = x.reason[j + 1];
			if (!(next?.t === 'text' && /^(?:, used for| from)/u.test(next.s)))
				x.reason = [
					...x.reason.slice(0, j + 1),
					text(' from '),
					...list(given.map((g) => [code(g)])),
					...x.reason.slice(j + 1)
				];
		}
	};
	// (not where the sentence goes on with what the fact is used for)
	const free = (k: number) => {
		const next = x.say[k + 1];
		return !(next?.t === 'text' && /^(?:, used for| from)/u.test(next.s));
	};
	// (a name the step's own term binds, `fun h2 => …`, is no fact the proof knows)
	const bound = new Set(boundIn(x.row.lean ?? ''));
	// (only after "By `f`" or ", by `f`": "follows from `f`" goes on otherwise)
	const byAt = (k: number) => {
		const prev = x.say[k - 1];
		return k === 0
			? x.lead.some((q) => q.t === 'text' && q.s === 'By')
			: prev?.t === 'text' && /(?:^|\s)(?:By|by) $/u.test(prev.s);
	};
	for (const w of x.why) {
		if (!w.given?.length) continue;
		const said = saidIn();
		const fresh = [...new Set(w.given)].filter((g) => !said.has(g) && !bound.has(g));
		const k = x.say.findIndex((q) => q.t === 'code' && (q.s === w.name || q.s === w.full));
		if (fresh.length && k >= 0 && free(k) && byAt(k)) insert(k, fresh);
	}
	// "By `f`, …" where the Lean applies `f` itself (`apply f _ epos`): the proof's facts it is handed
	if (x.kind !== 'by' || !x.lead.some((q) => q.t === 'text' && q.s === 'By')) return;
	const k = x.say.findIndex((q) => q.t === 'code');
	if (k < 0 || !free(k)) return;
	const head = (x.say[k] as { s: string }).s;
	const term = (x.row.lean ?? '')
		.trim()
		.split('\n')[0]
		.replace(/^·\s*/u, '')
		.replace(/^(?:apply|refine|exact|convert!?)\s+/u, '')
		.split(/\s+using\s|;|<;>/u)[0];
	const first = /^\(*\s*([^\s()]+)/u.exec(term)?.[1] ?? '';
	const short = head.split('.').at(-1)!;
	if (first !== head && first !== short && !first.includes('.') && !term.includes(`).${short}`))
		return;
	const said = saidIn();
	const given = [...new Set(term.match(IDENT) ?? [])].filter(
		(g) => known.has(g) && !said.has(g) && !bound.has(g) && g !== head
	);
	if (given.length) insert(k, given);
}

/**
 * A step's short reason, in its first sentence: the facts of its Why, by name, outermost first,
 * each with the proof's own facts it is handed ("p is prime, by `minFac_prime` from `f1`").
 * More than three: the first two "and N more". A sentence that names one of them already
 * keeps its words. The Why then drops a line that only names a fact the sentence has named.
 */
function withReason(x: StepReading): void {
	// (a link of a calculation proved by a term, `_ < ε / 2 + ε / 2 := add_lt_add (hs n ngeNs) …`)
	const link = x.kind === 'calculation' && !!x.row.link;
	if ((!REASONED.has(x.kind) && !link) || !x.why.length) return;
	const named = new Set([...x.lead, ...x.say].flatMap((p) => (p.t === 'code' ? [p.s] : [])));
	const facts = x.why.filter((w) => w.name && !w.own);
	if (!facts.length || facts.some((w) => named.has(w.name) || named.has(w.full))) return;
	// the end of the first sentence: a stop in the words (not inside a formula or a name)
	const at = x.say.findIndex((p) => p.t === 'text' && /[.:](?:\s|$)/u.test(p.s));
	if (at < 0) return;
	const piece = x.say[at] as { t: 'text'; s: string };
	const cut = /[.:](?:\s|$)/u.exec(piece.s)!.index;
	if (piece.s[cut] === ':') return;
	// a name the step's own term binds (`fun x h => …`) is no fact the proof knows
	for (const n of boundIn(x.row.lean ?? '')) named.add(n);
	const { joined, shown } = reasonOf(facts, named);
	const before = piece.s.slice(0, cut);
	const after = piece.s.slice(cut);
	x.say = [
		...x.say.slice(0, at),
		...(before ? [text(before)] : []),
		text(', by '),
		...joined,
		text(after),
		...x.say.slice(at + 1)
	];
	// the reason: "By `minFac_prime` from `f1`.", or after what it already said, "Also by …"
	if (!reasonIsSay.has(x))
		x.reason = x.reason
			? [...x.reason, text(' Also by '), ...joined, text('.')]
			: [text('By '), ...joined, text('.')];
	shownSaid(x, shown);
}

/** Steps whose reason is their sentence's words after the step's word, as they finally stand. */
const reasonIsSay = new WeakSet<StepReading>();

/** The kinds of step read whole for their reason, with how many (for the report). */
export const reasonWhole = new Map<string, number>();

/**
 * A step's reason, once its sentence is final: its words after the step's word where it said so;
 * the whole sentence where the kind of step has no reason apart from its boxes.
 */
function settleReason(x: StepReading): void {
	if (reasonIsSay.has(x)) x.reason = alone(x.say);
	else if (x.reason === undefined) {
		const [first, ...rest] = x.say;
		const lead = flatText(x.lead);
		// (a lead that ends at a colon or a stop goes on after a space: "Field `size`: the value …")
		const gap =
			first?.t === 'text' && /[:.]$/u.test(lead) && !/^\s/u.test(first.s) ? [text(' ')] : [];
		x.reason = alone([...x.lead, ...gap, ...(first ? [first] : []), ...rest]);
		reasonWhole.set(x.kind, (reasonWhole.get(x.kind) ?? 0) + 1);
	}
	// (a tactic's word is not part of a fact's name: `By convert this` is by `this`)
	if (x.reason)
		x.reason = x.reason.map((q) =>
			q.t === 'code'
				? { ...q, s: q.s.replace(/^(?:apply|exact|refine|refine'|convert!?)\s+/u, '') }
				: q
		);
	if (x.reason && !flatText(x.reason).trim()) x.reason = null;
}

/** A reason that names more facts given with it: "p." → "p, with `pp`." */
function reasonAlso(reason: Say, given: string[]): Say {
	const last = reason.at(-1);
	if (last?.t !== 'text' || !last.s.endsWith('.')) return reason;
	const said = new Set(reason.flatMap((q) => (q.t === 'code' ? [q.s] : [])));
	const fresh = given.filter((g) => !said.has(g));
	if (!fresh.length) return reason;
	const head = last.s.slice(0, -1);
	return [
		...reason.slice(0, -1),
		...(head ? [text(head)] : []),
		text(', with '),
		...list(fresh.map((g) => [code(g)])),
		text('.')
	];
}

/** The Why lines a sentence now names: their "Given …" goes, and a line left with nothing goes. */
function shownSaid(x: { why: WhyFact[] }, shown: WhyFact[]): void {
	for (const w of shown) w.more = withoutGiven(w.more);
	x.why = x.why.filter(
		(w) =>
			!shown.includes(w) ||
			flatText(w.say).trim() ||
			flatText(w.lead ?? []).trim() ||
			flatText(w.more).trim()
	);
}

/** The facts of a Why as a short reason: "`a` from `h`, and `b`"; past three, two and "N more". */
function reasonOf(facts: WhyFact[], named: Set<string>): { joined: Say; shown: WhyFact[] } {
	const shown = facts.length > 3 ? facts.slice(0, 2) : facts;
	const items: Say[] = shown.flatMap((w) => {
		const from = (w.given ?? []).filter((g) => g && !named.has(g));
		return [
			[code(w.name), ...(from.length ? [text(' from '), ...list(from.map((g) => [code(g)]))] : [])],
			...(w.after ?? []).filter((a) => !named.has(a)).map((a) => [code(a)])
		];
	});
	if (facts.length > 3) items.push([text(`${COUNTS[facts.length - 2] ?? facts.length - 2} more`)]);
	// with a "from" in it, the last item stands after ", and", so that it is not read as handed
	const fromIn = items.some((it) => it.some((p) => p.t === 'text' && p.s === ' from '));
	const joined: Say =
		fromIn && items.length > 1
			? [
					...items.slice(0, -1).flatMap((it, i) => (i ? [text(', '), ...it] : it)),
					text(', and '),
					...items[items.length - 1]
				]
			: list(items);
	return { joined, shown };
}

/**
 * The known facts a tactic step's proof used, from Lean's record (`directFVars`
 * that are statements), in the order they stand in what is known before it.
 */
function usedFactsIn(
	data: LeanFile,
	r: Row
): { names: string[]; unnamed: number; unnamedSay: Formula[] } | undefined {
	if (r.origin !== 'tactic' || r.stepId == null) return undefined;
	const step = data.tacticSteps.find((t) => t.id === r.stepId);
	const ids = (step?.directFVars as string[] | undefined) ?? [];
	if (!step || !ids.length) return undefined;
	const order = data.goals[step.goalsBefore[0]]?.hyps ?? [];
	const facts = ids
		.filter((id) => data.hyps[id]?.isProp && !data.hyps[id].isImplementationDetail)
		.sort((a, b) => order.indexOf(a) - order.indexOf(b));
	if (!facts.length) return undefined;
	const names = facts
		.filter((id) => !data.hyps[id].inaccessible)
		.map((id) => data.hyps[id].userName);
	const unnamedSay = facts
		.filter((id) => data.hyps[id].inaccessible)
		.map((id) => ({ text: data.hyps[id].type, terms: data.hyps[id].typeTerms }));
	return { names, unnamed: facts.length - names.length, unnamedSay };
}

function factsAfter(model: ProofModel, r: Row): Map<string, Formula> | undefined {
	try {
		const g = boardAfter(model, r).goals[0];
		return g ? new Map(g.facts.filter((f) => !f.inst).map((f) => [f.name, f.type])) : undefined;
	} catch {
		return undefined;
	}
}

/** The local facts known just before a row, by name, from Lean's record of the state. */
function factsBefore(model: ProofModel, r: Row): Map<string, Formula> | undefined {
	try {
		const b = boardBefore(model, r);
		const g = b.goals[0];
		return g ? new Map(g.facts.filter((f) => !f.inst).map((f) => [f.name, f.type])) : undefined;
	} catch {
		return undefined;
	}
}

/** The binders of a statement's shape, all levels. */
function bindersOf(sk: Skeleton): { name: string; prop: boolean }[] {
	if (sk.k === 'forall' || sk.k === 'exists') return [...sk.binders, ...bindersOf(sk.body)];
	if (sk.k === 'implies') return bindersOf(sk.body);
	return [];
}

export interface ReadOptions {
	/** The file's id, for its guide's notes. */
	file: string;
	/** Fold the lines before the first declaration read into one row (a shelf file; not a chapter). */
	foldHeader?: boolean;
}

/** Offset in a block's text of a (line, column) of the file; the column counts code points. */
function offsetIn(b: Block, line: number, col: number): number {
	const lines = b.text.split('\n');
	let off = 0;
	for (let l = b.from; l < line && l - b.from < lines.length; l++)
		off += lines[l - b.from].length + 1;
	const here = lines[line - b.from] ?? '';
	return off + Array.from(here).slice(0, col).join('').length;
}

/** The arguments written after a name at `at` in `t`: atoms (names, `_`, numbers, bracketed groups), then a `<|` rest. */
/**
 * Whether the name that starts at `at` is itself an argument of a name before it
 * (`f g h`: `g` is), so that what follows it is not given to it.
 */
function isArgument(t: string, at: number): boolean {
	const before = t.slice(0, at).trimEnd();
	return (
		/[\p{L}\p{N}_'!?)⟩\]]$/u.test(before) &&
		!/(?:^|\s)(?:by|exact|from|then|else|apply|refine|calc|show|at|using|with|do|fun|·)$/u.test(
			before
		)
	);
}

function argsAfter(t: string, at: number): string[] {
	let i = at;
	const proj = /^\.(?:mpr|mp|1|2)\b/u.exec(t.slice(i));
	if (proj) i += proj[0].length;
	const out: string[] = [];
	for (;;) {
		const ws = /^\s*/u.exec(t.slice(i))![0];
		const j = i + ws.length;
		const c = t[j];
		if (c === '(' || c === '⟨') {
			let depth = 0;
			let k = j;
			for (; k < t.length; k++) {
				if ('(⟨['.includes(t[k])) depth++;
				else if (')⟩]'.includes(t[k]) && --depth === 0) break;
			}
			out.push(t.slice(j, k + 1));
			i = k + 1;
			continue;
		}
		const m = /^[^\s()⟨⟩[\],:<|]+/u.exec(t.slice(j));
		if (m && !/^(?:fun|by|at|with|using|from|then|else|have|show)$/u.test(m[0])) {
			out.push(m[0]);
			i = j + m[0].length;
			continue;
		}
		if (t.startsWith('<|', j))
			out.push(
				t
					.slice(j + 2)
					.trim()
					.split('\n')[0]
			);
		break;
	}
	return out;
}

/** Read a file: its blocks in order, runs of what the page does not read folded. */
export function readFile(data: LeanFile, models: ProofModel[], opts: ReadOptions): Item[] {
	const blocks = blocksOf(data, models);
	const painter = new Painter(data);
	const modelOf = new Map(models.map((m) => [m.decl.name, m]));
	const declOf = new Map<string, Declaration>(data.declarations.map((d) => [d.name, d]));
	const notes = guideOf(opts.file);
	setClassHeads(
		new Set(
			Object.entries(data.constants)
				.filter(([, c]) => c.kind === 'class')
				.map(([n]) => n)
		)
	);
	const metNames = new Set<string>();
	const metWords = new Set<string>();
	/** The symbols a note has been given for on this page, by their printed form. */
	const symbolTokens = new Set<string>();
	const fallbackSaid = new Set<string>();
	/** The pieces Lean tagged for a printed text, where the file prints that text with one set of pieces. */
	let pieceIndex: Map<string, Term[]> | null = null;
	/**
	 * The names a declaration's statement gives its conditions (see `Named`): a binder's name as
	 * the header writes it; a condition Lean prints as `P →` takes the next header name, in order,
	 * when Lean's record has a fact of that name and that printed type in the proof.
	 */
	const namedOf = (text: string, decl: Declaration): Named | undefined => {
		if (!decl.skeleton) return undefined;
		const header = headerBinders(text);
		// (a premise sliced from the statement may keep its brackets: `(∀ x ∈ s, Prime x) →`)
		const bare = (c: string) => printed(c).replace(/^\(([\s\S]*)\)$/u, '$1');
		const known = new Map<string, Set<string>>();
		const within = (r?: number[] | null) => !!r && r[0] >= decl.range[0] && r[0] <= decl.range[3];
		const add = (id: string) => {
			const h = data.hyps[id];
			if (!h?.isProp || h.isAuxDecl || h.isImplementationDetail) return;
			known.set(h.userName, (known.get(h.userName) ?? new Set()).add(bare(h.type)));
		};
		for (const t of data.termSteps) if (within(t.range)) for (const id of t.ctx ?? []) add(id);
		for (const t of data.tacticSteps)
			if (within(t.range))
				for (const g of t.goalsBefore) for (const id of data.goals[g]?.hyps ?? []) add(id);
		// the conditions along the statement's outer `∀ … →` chain, in the order they are said; each
		// takes the next name the header gives a condition (not an object's, not an instance's)
		const objects = new Set<string>();
		const conds: string[] = [];
		for (let at: Skeleton = decl.skeleton; ;) {
			if (at.k === 'forall') {
				for (const x of at.binders) {
					if (x.binder === 'instImplicit') continue;
					if (x.prop) conds.push(x.type);
					else {
						objects.add(x.name);
						if (x.bound) conds.push(x.bound);
					}
				}
				at = at.body;
			} else if (at.k === 'implies') {
				conds.push(...at.premises.map((x) => printedOf(x, decl.type) ?? ''));
				at = at.body;
			} else break;
		}
		const left = header.filter((h) => h.bracket !== '[' && !objects.has(h.name));
		// in order: a condition takes the header's next name when Lean knows that name with its
		// form; before the header's first, a `variable` the statement uses (Lean puts those first)
		// is named by the one fact Lean knows of that form
		const fits = (n: string | undefined, c: string) =>
			!!n && ownName(n) && !!c && !!known.get(n)?.has(bare(c));
		let j = 0;
		return {
			conds: conds.map((c) => {
				const k = left.findIndex((h, i) => i >= j && fits(h.name, c));
				if (k >= 0) {
					j = k + 1;
					return left[k].name;
				}
				if (j > 0) return undefined;
				const ns = [...known].filter(
					([n, ts]) => ownName(n) && ts.has(bare(c)) && !left.some((h) => h.name === n)
				);
				return c && ns.length === 1 ? ns[0][0] : undefined;
			})
		};
	};
	/** Whether the token at an offset of a block is painted as a name of the proof or the library, other than the word it spells. */
	const nameAt = (text: string, line: number, decl?: Declaration) => {
		const at = new Map<number, Piece>();
		let o = 0;
		painter.paint(text, line, decl).forEach((row, r) => {
			if (r > 0) o = text.indexOf('\n', o) + 1;
			for (const p of row) {
				o = text.indexOf(p.text, o);
				at.set(o, p);
				o += p.text.length;
			}
		});
		return (o2: number, word: string): boolean => {
			const p = at.get(o2);
			return (
				!!p &&
				p.text === word &&
				(p.paint === 'local' || ((p.paint === 'library' || p.paint === 'own') && p.full !== word))
			);
		};
	};
	const piecesOf = (t: string, decl?: Declaration): Term[] | undefined => {
		if (!pieceIndex) {
			pieceIndex = termIndex(data);
			for (const d of data.declarations)
				if (d.typeTerms?.length && !pieceIndex.has(d.type)) pieceIndex.set(d.type, d.typeTerms);
		}
		// else a part of the declaration's statement, where the statement holds that text once
		return (
			pieceIndex.get(t) ??
			(decl?.typeTerms ? pieceOf({ text: decl.type, terms: decl.typeTerms }, t).terms : undefined)
		);
	};
	/** The namespace every listed name of the file stands in, left off as the file does. */
	const ns = sharedNamespace(
		data,
		data.declarations.flatMap((d) => {
			const n = contentsName(data, d);
			return n === d.name ? [d.name] : [];
		})
	);
	/** The file's own names, which the namespace it stands in is left off (not a library's). */
	const ownNames = new Set(data.declarations.map((d) => d.name));
	/** The tactic words the file makes (`macro "triv" : tactic => …`), with their line and meaning. */
	const madeWords = new Map(
		data.declarations.flatMap((d) => {
			const w = madeWord(data, d);
			return w ? [[w.word, w] as const] : [];
		})
	);
	/** A step that is a word the file made: what it stands for, and where it was made. */
	/** The objects Lean named that a declaration's reading has said so far. */
	const madeMet = new Map<string, Set<string>>();
	/** Lean's record of each tactic step, by id. */
	const stepById = new Map(data.tacticSteps.map((t) => [t.id, t]));
	/** Whether the page has said why a fact without a name is called `this`. */
	let thisSaid = false;
	const madeWordStep = (x: StepReading) => {
		const lean = (x.row.lean ?? '').trim();
		const w = madeWords.get(lean);
		if (!w) return;
		x.kind = 'checks';
		x.lead = [text('Lean checks')];
		x.say = [
			text(' this with '),
			code(w.word),
			text(`, the word defined on line ${w.line} (`),
			code(w.means),
			text(').')
		];
	};
	const sourceLines = data.source.split('\n');
	/** The source written in a range on one line, as Lean's positions count it (characters). */
	const sourceAt = (g: number[]): string | null =>
		g[0] === g[3]
			? Array.from(sourceLines[g[0] - 1] ?? '')
					.slice(g[1], g[4])
					.join('')
					.trim()
			: null;
	const metCommands = new Set<string>();
	/** Rows inside a long rewrite's rules (`(by lia)`), said on the rule's own line. */
	const saidInside = new Set<Row>();
	/** Words said at the end of a row's sentence, for a row read inside it (`t <;> [a; b]`). */
	const tails = new Map<Row, Say>();
	/** The readings of a `t <;> [a; b]` list's steps written on lines of their own, after t's. */
	const owns = new Map<Row, StepReading[]>();
	/**
	 * A sentence that `t <;> u <;> …` joined its u's into: as it was before, the rows joined, how
	 * many of them were said part by part, and the parts.
	 */
	const joins = new Map<
		StepReading,
		{ base: Say; rows: Row[]; apart: number; each?: StepReading['each'] }
	>();
	const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
	/**
	 * A step of a `t <;> [a; b]` list written on its line, from Lean's record of it: the name it
	 * defines, the fact it adds, or what it leaves to prove. Read "In the first part: …".
	 */
	const ownSteps = (
		r: Row,
		own: { k: number; line: number; col: number; lean: string }[]
	): StepReading[] =>
		own.map((o) => {
			const st = data.tacticSteps.find(
				(t) => t.range?.[0] === o.line && t.range[1] === o.col && t.goalsBefore.length === 1
			);
			const before = st ? data.goals[st.goalsBefore[0]] : undefined;
			const after = st?.goalsAfter.map((g) => data.goals[g]).find(Boolean);
			const had = new Set(before?.hyps ?? []);
			const added = (after?.hyps ?? [])
				.filter((h) => !had.has(h))
				.map((h) => data.hyps[h])
				.filter(Boolean);
			const say: Say = [];
			for (const h of added) {
				if (h.isLet && h.value)
					say.push(
						text(say.length ? ', and define ' : ' define '),
						math({ text: h.userName }),
						text(' to be '),
						math({ text: h.value })
					);
				else
					say.push(
						text(say.length ? ', and now we know ' : ' now we know '),
						code(h.userName),
						text(': '),
						math({ text: h.type })
					);
			}
			if (!say.length && after) say.push(text(' left to prove: '), math({ text: after.type }));
			if (!say.length) say.push(text(' '), code(o.lean.split(/\s/u)[0]));
			const end = st?.range ?? null;
			const row: Row = {
				...r,
				id: `${r.id}.${o.k + 1}`,
				stepId: st?.id,
				tag: o.lean.split(/\s/u)[0],
				lean: o.lean,
				range: end
					? [o.line, o.col, end[2], end[3], end[4], end[5]]
					: [o.line, o.col, 0, o.line, o.col, 0],
				move: null,
				children: [],
				side: undefined,
				calc: undefined,
				link: undefined,
				armHead: undefined
			};
			return {
				row,
				kind: 'step',
				lead: [text(`In the ${ORD[o.k] ?? `${o.k + 1}th`} part:`)],
				say: [...say, text('.')],
				why: [],
				changed: []
			};
		});
	/**
	 * A part's place among the parts of the split that made it, from Lean's record: the goal the
	 * part works on (the first goal of its first step), the step that made that goal (as
	 * `openerOf` finds it), and the goals that step made. Without a record, among its parent's
	 * parts as written.
	 */
	/** The number a counted part is led with ("2" for "Part 2 of 2.", "2.1" for "Part 2.1."), if any. */
	const countedLabel = (
		model: ProofModel,
		at: { by: number; k: number } | undefined
	): string | undefined => {
		if (!at) return undefined;
		const row = splitsCached(model).find((x) => x.by === at.by)?.parts[at.k - 1]?.row;
		const lead = row ? leads.get(row) : undefined;
		const m = lead ? /^Part (\d+(?:\.\d+)*)(?: of \d+)?\.$/u.exec(flatText(lead).trim()) : null;
		return m?.[1];
	};
	const partOf = (r: Row): { k: number; n: number; by?: number } | undefined => {
		if (r.role !== 'header' || !currentModel) return undefined;
		const counted = partsByRecord(currentModel, r);
		if (counted) return counted;
		const parent = r.parentId ? currentModel.byId.get(r.parentId) : undefined;
		const sib = (parent ? parent.children : currentModel.rows).filter((x) => x.role === 'header');
		const k = sib.indexOf(r);
		return k >= 0 && sib.length > 1 ? { k: k + 1, n: sib.length } : { k: 0, n: 0 };
	};
	/** What a `refine ⟨…⟩` puts for each object of a "there is", from Lean's record (`Exists.intro`). */
	const witnessesOf = (r: Row): string[] | undefined => {
		const step = r.stepId != null ? data.tacticSteps.find((t) => t.id === r.stepId) : undefined;
		let node =
			step?.anatomy?.[0] != null
				? (data.anatomies[step.anatomy[0]] as unknown as AnatomyArg)
				: null;
		const out: string[] = [];
		while (node?.head === 'Exists.intro' && node.args) {
			const ex = node.args.filter((x) => x.binder === 'explicit');
			if (ex.length !== 2 || !ex[0].text) break;
			out.push(ex[0].text);
			node = ex[1];
		}
		return out.length ? out : undefined;
	};
	/** Lean's tags of the goals a tactic step leaves. */
	const tagsAfter = (r: Row): string[] => {
		const step = r.stepId != null ? data.tacticSteps.find((t) => t.id === r.stepId) : undefined;
		return (step?.goalsAfter ?? []).map(
			(id) => (data.goals[id] as { caseTag?: string } | undefined)?.caseTag ?? ''
		);
	};
	/**
	 * A tactic done in each of several parts (`t <;> u`, `all_goals u`): its first copy is read
	 * once for all of them; the others are said by it. To the first copy: how many parts, and the
	 * copies (to tell whether what is left after it is the same in each).
	 */
	const inEach = new Map<
		Row,
		{
			n: number;
			copies: Row[];
			lead: boolean;
			join?: Row;
			joinDone?: boolean;
			done?: boolean;
			of?: number;
		}
	>();
	/** A library fact's statement in words, as its Why line would say it. */
	const casesBoth = (t: Row, us: Row[]): Say | undefined => {
		const pat = /^cases\s+([^\s:]+)\s*:\s*([\s\S]+)$/u;
		const a = pat.exec(t.lean.trim());
		const b = us.length ? pat.exec(us[0].lean.trim()) : null;
		if (!a || !b || us.some((u) => u.lean.trim() !== us[0].lean.trim())) return undefined;
		// the goals the whole line leaves: the `<;>` step around t, in Lean's record
		let st = t.stepId != null ? data.tacticSteps.find((x) => x.id === t.stepId) : undefined;
		while (st && !/<;>/u.test(st.kind))
			st =
				st.parentTacticId != null
					? data.tacticSteps.find((x) => x.id === st!.parentTacticId)
					: undefined;
		const goals = st?.goalsAfter.map((g) => data.goals[g]).filter(Boolean) ?? [];
		if (goals.length < 2) return undefined;
		const fact = (g: (typeof goals)[number], name: string) =>
			[...g.hyps]
				.reverse()
				.map((h) => data.hyps[h])
				.find((h) => h?.userName === name);
		const n = COUNTS[goals.length] ?? String(goals.length);
		const ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
		const each =
			goals.length <= ord.length && goals.every((g) => fact(g, a[1]) && fact(g, b[1]))
				? goals
						.flatMap((g, k): Say => [
							text(k === 0 ? ' In the first part, ' : `; in the ${ord[k]}, `),
							code(a[1]),
							text(': '),
							math({ text: fact(g, a[1])!.type }),
							text(' and '),
							code(b[1]),
							text(': '),
							math({ text: fact(g, b[1])!.type })
						])
						.concat([text('.')])
				: [];
		return [
			text(' on '),
			math({ text: a[2].trim() }),
			text(', and in each case on '),
			math({ text: b[2].trim() }),
			text(`: ${n} parts in all, each proved below.`),
			...each
		];
	};
	const statementOf = (name: string): Say | undefined => {
		const full = data.constants[name] ? name : (painter.resolve(name, currentDecl) ?? name);
		const own = ownDecl.get(full);
		if (own) return ownFactSay(own);
		const c = data.constants[full];
		if (!c) return undefined;
		// a definition used as a rule: what it stands for, written out
		return c.kind === 'theorem'
			? factSay(c.type, c.kind, c.typeTerms)
			: [{ t: 'text', s: 'its definition, written out.' }];
	};
	/**
	 * The conditions a rewrite's rule is given (`fact (by lia)`, `fact (h.2 hq)`): what each says, from
	 * Lean's record of the rule, and how it is proved as written (a tactic, or a term).
	 */
	const checks = (rule: ChainReason): RuleCheck[] => {
		const at = rule.range;
		const full = rule.lemma?.full;
		if (!at || !full) return [];
		const node = data.tacticSteps.find(
			(t) =>
				t.range?.[2] === at[2] &&
				t.range?.[5] === at[5] &&
				(t.namedConstants as string[] | undefined)?.includes(full)
		);
		const top = node?.anatomy?.[0] != null ? data.anatomies[node.anatomy[0]] : undefined;
		const find = (n: unknown): AnatomyArg | null => {
			if (!n || typeof n !== 'object') return null;
			const x = n as AnatomyArg & { body?: unknown };
			if (x.head === full) return x;
			for (const c of [...(x.args ?? []), ...(x.body ? [x.body] : [])]) {
				const r = find(c);
				if (r) return r;
			}
			return null;
		};
		const app = find(top);
		if (!app?.args) {
			// the record does not open the rule (an `←` rule is `Eq.symm` of it): the proofs written
			// `by` inside it, each with what was left to prove where it stands
			const seen = new Set<string>();
			return data.tacticSteps.flatMap((t): RuleCheck[] => {
				if (t.kind !== 'Lean.Parser.Term.byTactic' || !t.range) return [];
				if (t.range[2] < at[2] || t.range[5] > at[5]) return [];
				const g = data.goals[t.goalsBefore[0]];
				if (!g || seen.has(g.mvarId)) return [];
				seen.add(g.mvarId);
				const by = data.tacticSteps.find((x) => x.parentId === t.id && x.kind === 'by');
				const seq = by && data.tacticSteps.find((x) => x.parentId === by.id);
				const how = seq?.range ? sourceAt(seq.range) : null;
				return how
					? [{ statement: { text: g.type, terms: goalTerms(g) }, how, checked: true }]
					: [];
			});
		}
		// the arguments as written, after the fact's name
		const words = splitWords(rule.text.trim().replace(/^\((.*)\)$/su, '$1')).slice(1);
		const out: RuleCheck[] = [];
		app.args
			.filter((x) => x.binder === 'explicit')
			.forEach((x, k) => {
				const w = words[k]
					?.trim()
					.replace(/^\((.*)\)$/su, '$1')
					.trim();
				if (!x.isProof || !x.prop || !w) return;
				const statement = {
					text: x.prop,
					terms: x.propAt != null ? data.props?.[x.propAt]?.terms : undefined
				};
				const by = /^(?:show\s+[\s\S]+?\s+)?by\s+([\s\S]+)$/u.exec(w);
				out.push(
					by
						? { statement, how: by[1].replace(/\s+/gu, ' '), checked: true }
						: { statement, how: w.replace(/\s+/gu, ' '), checked: false }
				);
			});
		return out;
	};
	/** The namespaces and sections open at this point, innermost last. */
	const scopes: { kind: string; name: string; line: number }[] = [];

	const isRead = (b: Block) => b.kind === 'statement' || b.kind === 'step';
	const declName = (b: Block) => DECL_NAME.exec(b.text)?.[1];
	const items: (Block | Fold)[] = [];
	const firstRead = blocks.findIndex(isRead);
	let start = 0;
	if (opts.foldHeader && firstRead > 0) {
		// the header ends before the first read declaration's own docstring
		let e = firstRead;
		while (e > 0 && blocks[e - 1].kind === 'doc') e--;
		if (e > 0) {
			const hb = blocks.slice(0, e);
			const parts: string[] = [];
			if (hb.some((x) => x.kind === 'comment' && /licen[cs]e|copyright/iu.test(x.text)))
				parts.push(S.headerLicence);
			if (hb.some((x) => x.kind === 'moduleDoc')) parts.push(S.headerIntro);
			if (hb.some((x) => x.kind === 'command' && /^(?:public\s+)?import\b/u.test(x.text)))
				parts.push(S.headerImports);
			if (hb.some((x) => x.kind === 'command' && /^(?:open|namespace)\b/u.test(x.text)))
				parts.push(S.headerOpens);
			const names = hb.filter((x) => x.kind === 'other').flatMap((x) => declName(x) ?? []);
			const from = hb[0].from;
			const to = hb[hb.length - 1].to;
			items.push({
				fold: true,
				kind: 'header',
				blocks: hb,
				inner: [],
				from,
				to,
				names,
				say: S.headerSay([from, to], parts, names.length)
			});
			start = e;
		}
	}
	// after it: runs of what the page does not read fold away, module docs inside them too
	for (let i = start; i < blocks.length;) {
		if (isRead(blocks[i])) {
			items.push(blocks[i++]);
			continue;
		}
		let j = i;
		while (j < blocks.length && !isRead(blocks[j])) j++;
		// a read declaration's docstring before it stays open
		let e = j;
		while (e > i && j < blocks.length && blocks[e - 1].kind === 'doc') e--;
		const run = blocks.slice(i, e);
		const others = run.filter((x) => x.kind === 'other');
		if (!others.length) items.push(...run);
		else {
			const from = run[0].from;
			const to = run[run.length - 1].to;
			const names = others.flatMap((x) => declName(x) ?? []);
			items.push({
				fold: true,
				kind: 'unread',
				blocks: run,
				inner: [],
				from,
				to,
				names,
				say: S.foldSay([from, to], names.length)
			});
		}
		items.push(...blocks.slice(e, j));
		i = j;
	}

	const capitalWord = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

	/** `@[deprecated …] alias a := b`: its attributes, the new name, the old. */
	const ALIAS = /^\s*(?:(@\[[^\]]*\])\s*)?(?:protected\s+|private\s+)?alias\s+(\S+)\s*:=\s*(\S+)/mu;

	/** Commands read every time they stand, for they set up something of their own each time. */
	const EVERY_TIME = new Set([
		'section',
		'namespace',
		'open',
		'open-in',
		'set_option-in',
		'mutual',
		'variable'
	]);

	/** A sentence after its lead: the space between them is the page's. */
	const trimLead = (say: Say): Say =>
		say[0]?.t === 'text' && /^\s/u.test(say[0].s)
			? [text(say[0].s.trimStart()), ...say.slice(1)].filter((p) => p.t !== 'text' || p.s)
			: say;
	/** A declaration that is not a proof, with its reading (null: none of its own, as a type's recursor). */
	const kindsCache = new Map<string, { reading: DeclReading | null } | null>();
	const kindsOf = (d: Declaration) => {
		if (!kindsCache.has(d.name)) {
			const reading = declReading(data, d);
			kindsCache.set(d.name, reading || !isProofPage(data, d) ? { reading } : null);
		}
		return kindsCache.get(d.name)!;
	};
	/** A line of a definition, a type or an instance that is not a step: a row made for it. */
	const partStep = (
		line: number,
		k: number,
		r: { kind: ReadKind; lead: Say; say: Say; reason?: Say | null }
	): StepReading => ({
		row: {
			id: `part:${line}:${k}`,
			origin: 'term',
			role: 'step',
			kind: 'part',
			tag: '',
			range: [line, 0, 0, line, 0, 0],
			lean: '',
			move: null,
			phrase: [],
			lines: [],
			cases: [],
			after: [],
			closes: false,
			facts: [],
			using: [],
			hints: []
		} as unknown as Row,
		part: true,
		kind: r.kind,
		lead: r.lead,
		say: trimLead(r.say),
		...(r.reason !== undefined ? { reason: r.reason } : {}),
		why: [],
		changed: []
	});
	/** Instances whose fields are said already. */
	const fieldsSaid = new Set<string>();
	/**
	 * The reading of the lines of a declaration that is not a proof: its arms, the head of a helper
	 * defined under `where`, its fields; of the steps read, only those of a proof that stands in it
	 * (after `decreasing_by`, a law proved `by …`).
	 */
	const notProofSteps = (b: Block, decl: Declaration, steps: StepReading[]): StepReading[] => {
		const from = b.kind === 'statement' ? b.from + 1 : b.from;
		const parts: StepReading[] = [];
		const lineOf = (s: StepReading) => s.row.range?.[0] ?? b.from;
		const helpers = data.declarations.filter(
			(x) =>
				x.name.startsWith(`${decl.name}.`) &&
				!x.generatedBy &&
				x.kind !== 'constructor' &&
				x.kind !== 'recursor' &&
				signOf(data, x) !== 'part'
		);
		for (const h of helpers) {
			const at = h.range[0];
			const first = sourceLines.slice(at - 1, h.range[3]).findIndex((l) => /\S/u.test(l)) + at;
			if (first >= b.from && first <= b.to) {
				const head = helperHead(data, h);
				if (head) parts.push(partStep(first, 0, head));
			}
		}
		for (const d of [decl, ...helpers])
			armsSay(data, d, from, b.to).forEach((a, k) =>
				parts.push(partStep(a.line, k + 1, { kind: 'define', lead: a.lead, say: a.say }))
			);
		// fields, each on the line that gives it (`size n := n`); else on the first line read after the head
		const fields = fieldSay(data, decl);
		if (fields.length && !fieldsSaid.has(decl.name)) {
			const placed = fields.map((f) => {
				const name = f.name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
				const re = new RegExp(`^\\s*${name}\\b[^:]*:=`, 'u');
				for (let l = from; l <= b.to; l++) if (re.test(sourceLines[l - 1] ?? '')) return l;
				return null;
			});
			if (placed.some((l) => l !== null) || b.to >= decl.range[3] || b.kind === 'step') {
				fieldsSaid.add(decl.name);
				fields.forEach((f, k) =>
					parts.push(partStep(placed[k] ?? Math.max(from, b.from), 10 + k, f.reading))
				);
			}
		}
		// of the steps, those of a proof (a law proved `by …`, the steps after `decreasing_by`)
		const kept = steps.filter((s) => !s.part && s.row.origin === 'tactic');
		return [...parts, ...kept]
			.map((s, i) => ({ s, i }))
			.sort(
				(x, y) => lineOf(x.s) - lineOf(y.s) || Number(!!y.s.part) - Number(!!x.s.part) || x.i - y.i
			)
			.map((x) => x.s);
	};

	/** The note of each symbol met for the first time in these formulas, on the block's notes. */
	const noteSymbols = (out: ReadBlock, sym: { keys: string[] }[]) => {
		for (const key of inRow(sym.flatMap((m) => m.keys))) {
			const e = SYMBOL_BY_KEY.get(key)!;
			// one note, not two: the word's note already explains it
			if (e.alsoWord) {
				if (metWords.has(e.alsoWord)) continue;
				metWords.add(e.alsoWord);
				const entry = (WORDS as Record<string, { plain: string }>)[e.alsoWord];
				if (entry) out.words.push({ word: e.alsoWord, plain: entry.plain });
				continue;
			}
			// one note a symbol: the note true for every meaning, where no meaning of it is said yet,
			// and no other after it (a symbol with no such note has a note for each meaning)
			if (e.fallback ? symbolTokens.has(e.token) : fallbackSaid.has(e.token)) continue;
			if (e.fallback) fallbackSaid.add(e.token);
			if (metWords.has(`symbol:${key}`)) continue;
			metWords.add(`symbol:${key}`);
			symbolTokens.add(e.token);
			out.words.push({ word: `symbol:${key}`, plain: e.note, symbol: key });
		}
	};
	const readBlock = (b: Block): ReadBlock => {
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
			const first = b.text.split('\n')[0];
			const c = commandSay(first);
			const w = first.trim().split(/\s+/u);
			const at = b.text.search(/\S/u);
			const from = at < 0 ? b.from : b.from + (b.text.slice(0, at).match(/\n/gu)?.length ?? 0);
			const ask = /^#/u.test(w[0]) ? askSay(data, from, b.text.trim()) : null;
			if (w[0] === 'namespace' || w[0] === 'section' || w[0] === 'mutual')
				scopes.push({ kind: w[0], name: w[0] === 'mutual' ? '' : (w[1] ?? ''), line: from });
			if (ask) out.command = ask;
			else if (w[0] === 'end') out.command = endSay(scopes.pop());
			else if (w[0] === 'variable' && variableSay(b.text)) out.command = variableSay(b.text)!;
			else if (c && (EVERY_TIME.has(c.key) || !metCommands.has(c.key))) {
				metCommands.add(c.key);
				out.command = c.say;
			}
		}
		if (b.kind === 'statement') {
			lastLeft = null;
			orCases.clear();
			wlogs.clear();
			casesMet.clear();
		}
		// Lean that is not a proof: read from Lean's record of what it is, never with a proof's words
		const kinds = decl ? kindsOf(decl) : null;
		if (decl && kinds) {
			if (b.kind === 'statement') {
				const start = [...(kinds.reading?.start ?? [])];
				const rec = recursionOf(data, decl);
				if (rec?.decreasing) {
					// the steps after `decreasing_by` prove what Lean asks: that the measure gets smaller
					const g = model?.mode === 'tactic' ? boardAtStart(model).goals[0] : undefined;
					start.push([
						text('Lean must be shown that it does get smaller.'),
						...(g ? [text(' '), ...leftSay(g.target, decl)] : [])
					]);
					lastLeft = g?.target.text ?? null;
				}
				for (const w of kinds.reading?.words ?? [])
					if (!metWords.has(w.word)) {
						metWords.add(w.word);
						out.words.push(w);
					}
				out.statement = kinds.reading
					? {
							kind: kinds.reading.kind,
							lead: kinds.reading.lead,
							say: trimLead(kinds.reading.say),
							start
						}
					: undefined;
				out.block = { ...b, bodyUnread: false };
			}
		} else if (b.kind === 'statement' && decl && ALIAS.test(b.text)) {
			// `alias a := b`: another name for a fact, kept for older files when it is marked deprecated
			const m = ALIAS.exec(b.text)!;
			out.statement = {
				kind: 'alias',
				lead: [text(`${KIND_WORDS.alias}.`)],
				say: [
					code(m[2]),
					text(' is another name for '),
					code(m[3]),
					text('.'),
					...(m[1] && /deprecated/u.test(m[1])
						? [
								text(' It is kept so that older Lean files still work; new ones should use '),
								code(m[3]),
								text('.')
							]
						: [])
				]
			};
			out.block = { ...b, bodyUnread: false };
		} else if (b.kind === 'statement' && decl) {
			// an instance that is a proof: its head as every other instance's ("For every natural number n, this gives …")
			const instHead =
				decl.kind === 'instance' ? declReading(data, { ...decl, isProof: false }) : null;
			// the names the author gave the conditions before the colon (`(hp : Odd p)`): the
			// statement says them, since the proof uses them
			const named = (): Named | undefined => namedOf(b.text, decl);
			const st = instHead
				? { kind: instHead.kind, lead: instHead.lead, say: trimLead(instHead.say) }
				: statementSay(decl, named());
			out.statement = { ...st };
			// a statement too long for one sentence: its conditions one under another
			const long =
				flatText(st.say).length > LONG_SENTENCE && decl.skeleton
					? statementLines(decl.skeleton, decl.type, named())
					: null;
			if (long) out.statement.say = [text(' '), ...long.say];
			if (model?.mode === 'tactic') {
				const start = boardAtStart(model);
				out.statement.start =
					(long && conditionsAbove(start, long, decl)) || startSay(start, decl, decl.type);
				lastLeft = start.goals[0]?.target.text ?? null;
			}
			if (long) {
				out.statement.start = [...long.lines, ...(out.statement.start ?? [])];
				out.statement.listed = long.lines.length;
			}
			if (b.bodyUnread) {
				const at = b.text.indexOf(':=');
				const body = at >= 0 ? b.text.slice(at + 2).replace(/--.*$/gmu, '') : '';
				// the names the statement binds: `(hp : …)`, `{a b : ℕ}`
				const binders = new Set(
					[...b.text.slice(0, Math.max(0, at)).matchAll(/[({[]\s*([^:(){}[\]]+?)\s*:/gu)].flatMap(
						(m) => m[1].split(/\s+/u)
					)
				);
				const pieces = painter.paint(body, b.from, decl, binders).flat();
				// every name in the term is the library's (as Lean resolved it) or the statement's own
				const named = (decl.namedConstants as string[] | undefined) ?? [];
				const all = pieces.every(
					(x) =>
						(x.paint !== 'name' || x.text === '_') &&
						(x.paint !== 'library' || (x.full && (named.includes(x.full) || x.full === 'rfl')))
				);
				// Lean's record of the body, when it has one: read statement by statement
				const rec = rootRecord(b.from, b.to, binders, body.trim());
				const p = rec
					? {
							kind: 'conclusion' as const,
							lead: [{ t: 'text' as const, s: 'Conclusion.' }],
							say: rec.say
						}
					: all && body.trim() && !/^by\b/u.test(body.trim())
						? termSay(body, termNames(decl, binders))
						: null;
				const proj = p ? null : projSay(b.from, b.to, body.trim());
				// a proof that is one of the statement's own facts (`:= h`, `:= @h`)
				const lone = /^@?([^\s()@]+)$/u.exec(body.trim())?.[1];
				const q = p ?? proj ?? (lone && binders.has(lone) ? localConclusion(lone) : null);
				if (q) {
					out.statement.proof = {
						kind: q.kind,
						lead: q.lead,
						say: unlong(q.say, b.from, decl),
						why: rec
							? rec.why
							: whyIn(
									body,
									b.from,
									[],
									binders,
									undefined,
									new Set(
										[
											...b.text
												.slice(0, Math.max(0, at))
												.matchAll(/\(\s*([^:()]+?)\s*:\s*([^()]*)\)/gu)
										]
											.filter((m) =>
												(decl.skeleton ? bindersOf(decl.skeleton) : []).some(
													(x) => x.name === m[1].trim() && x.prop
												)
											)
											.map((m) => m[1].trim())
									)
								)
					};
					out.block = { ...b, bodyUnread: false };
				}
			}
		}
		for (const r of b.rows) {
			if (saidInside.has(r)) continue;
			// `t <;> [a; b]`: the steps before the list are the `<;>` block inside it, read there; the
			// list, one step for each part, is said at the end of that line's sentence
			const focus = r.role === 'step' ? focusList(r) : undefined;
			if (focus) {
				tails.set(focus.host, focus.say);
				if (focus.own) owns.set(focus.host, ownSteps(r, focus.own));
				continue;
			}
			// `t <;> u` and `all_goals u`: the header says nothing of its own, u is read once for every part
			const each =
				r.role === 'header' && r.tag === '<;>'
					? r.children.slice(1)
					: r.role === 'header' && /^(?:all_goals|any_goals)$/u.test(r.tag)
						? r.children
						: null;
			if (each) {
				saidInside.add(r);
				if (each.length > 1) {
					const all = (x: Row): Row[] => [
						x,
						...x.children.flatMap(all),
						...(x.side ?? []).flatMap(all)
					];
					// (a part's bar on a line above it, as Lean's record places a lane of `t <;> u`, is no
					// case written in the Lean: the parts are named where they are taken up, below)
					for (const x of each) if (x.armHead) saidInside.add(x.armHead);
					// a part's header (`·`, a tag) says nothing: its first step carries the count
					for (const h of each) if (h.role === 'header') saidInside.add(h);
					let lanes = each.map((h) => (h.role === 'header' ? h.children.flatMap(all) : [h]));
					// `a <;> b <;> c` is one block whose rows are each later step once per goal it ran on
					// (`change`, `change`, `simp`, `simp`, …): the parts are the goals, not the rows
					if (r.tag === '<;>' && each.every((x) => x.role !== 'header')) {
						const groups: Row[][] = [];
						for (const x of each) {
							const g = groups.find((y) => y[0].range?.[2] === x.range?.[2] && y[0].tag === x.tag);
							if (g) g.push(x);
							else groups.push([x]);
						}
						// (`simp <;> ring_nf <;> omega` on the one goal simp leaves: one part, two steps)
						const n = groups[0].length;
						if (groups.every((g) => g.length === n))
							lanes = Array.from({ length: n }, (_, k) => groups.map((g) => g[k]));
					}
					if (lanes.length < 2) continue;
					const [mine, ...rest] = lanes;
					const copies = new Map<Row, Row[]>();
					for (const lane of rest)
						for (const x of lane) {
							saidInside.add(x);
							const k = mine.find((m) => m.range?.[2] === x.range?.[2] && m.tag === x.tag);
							if (k) copies.set(k, [...(copies.get(k) ?? []), x]);
						}
					// `all_goals` on a line of its own: the count stands there
					// (`t <;> u` says it on u's line, unless Lean's record starts it on a line of its own,
					// as a calculation's `_ ≤ … := by` above `gcongr <;> simp`)
					const apart =
						r.range?.[0] !== mine[0]?.range?.[0] &&
						(r.tag !== '<;>' || r.range?.[0] !== r.children[0]?.range?.[0]);
					// `t <;> u` on one line: u is said in t's sentence, one sentence beside the line; and
					// where the line proves every part, as Lean's record of it shows, it says so
					const t0 = r.tag === '<;>' ? r.children[0] : undefined;
					const join = t0 && t0.range?.[0] === mine[0]?.range?.[0] ? t0 : undefined;
					const rec =
						r.stepId != null ? data.tacticSteps.find((x) => x.id === r.stepId) : undefined;
					const mvs = (ks: string[]) => ks.map((k) => data.goals[k]?.mvarId);
					const done = !!rec && mvs(rec.goalsAfter).every((m) => mvs(rec.goalsBefore).includes(m));
					// the parts, by Lean's record: the goals t leaves, or the goals `all_goals` runs on
					const rec0 =
						t0?.stepId != null ? data.tacticSteps.find((x) => x.id === t0.stepId) : undefined;
					const of = r.tag === '<;>' ? rec0?.goalsAfter.length : rec?.goalsBefore.length;
					mine.forEach((m, i) =>
						inEach.set(m, {
							n: lanes.length,
							copies: copies.get(m) ?? [],
							lead: i === 0 && !apart,
							of,
							...(join && m.range?.[0] === join.range?.[0] ? { join, joinDone: done } : {}),
							...(i === mine.length - 1 && done ? { done: true } : {})
						})
					);
					// a calculation's `_ ≤ … := by` whose proof is `t <;> u`: the line is that step of the
					// calculation, and `t <;> u` is said on its own line below
					if (apart && r.link)
						out.steps.push({
							row: r,
							kind: 'calculation',
							lead: [text(`Step ${r.link.k} of ${r.link.of}.`)],
							say: [
								text(' '),
								math(r.link.relation),
								text(
									`. ${r.children.every((x) => x.range?.[0] === r.range?.[0]) ? S.reasonAfter : S.reasonBelow}`
								)
							],
							why: [],
							changed: []
						});
					else if (apart) {
						const n = COUNTS[lanes.length] ?? String(lanes.length);
						out.steps.push({
							row: r,
							kind: 'step',
							lead: [text(`In each of the ${n} parts`)],
							say: [
								text(
									mine.length > 1
										? ', the same steps, read once below.'
										: ', the same step, read once below.'
								)
							],
							why: [],
							changed: [],
							each: { rows: lanes.map((l) => l[0]), of }
						});
					}
				}
				continue;
			}
			const facts = model ? factsBefore(model, r) : undefined;
			// a known "or" split: its cases are said by their place, each with what it knows
			if (r.move === 'split') {
				const or = orSplit(r.lean, facts, r.origin === 'tactic' ? termsOf(r) : undefined);
				const parts = model ? partsAfter(model, r) : [];
				if (or) {
					const same = parts.length > 0 && parts.every((c) => c.text === parts[0].text);
					// the names the split gives the alternatives: `with h | h`
					const names = (/\swith\s+(.+)$/u.exec(r.lean.trim())?.[1] ?? '')
						.split('|')
						.map((x) => x.trim());
					// Lean's tags for the alternatives of an "or": inl, inr; inl, inr.inl, inr.inr; …
					const pre = r.caseTag ? `${r.caseTag}.` : '';
					for (let i = 0; i < or.n; i++) {
						const tag: string[] = [
							...Array<string>(i).fill('inr'),
							...(i < or.n - 1 ? ['inl'] : [])
						];
						const nm = names[i];
						orCases.set(pre + tag.join('.'), {
							at: i,
							...(r.origin === 'tactic' && r.stepId != null ? { by: r.stepId } : {}),
							said: same,
							...(or.alts &&
							nm &&
							/^[\p{L}_][\p{L}\p{N}_'!?₀-₉]*$/u.test(nm) &&
							nm !== '_' &&
							nm !== 'rfl'
								? { knows: { name: nm, type: or.alts[i] } }
								: {})
						});
					}
				}
			}
			// `by_cases h : P`: two cases, tagged `pos` and `neg` by Lean, knowing h: P and h: ¬P
			const bc = /^by_cases\s+(?:([^\s:]+)\s*:\s*)?/u.exec(r.lean.trim());
			if (bc && model) {
				const name = bc[1] ?? 'h';
				let goals: { facts: { name: string; type: Formula }[] }[] = [];
				try {
					goals = boardAfter(model, r).goals;
				} catch {
					goals = [];
				}
				// Lean tags them `pos` and `neg` whatever case they are in
				const typeIn = (at: number) => goals[at]?.facts.findLast((x) => x.name === name)?.type.text;
				const p = typeIn(0);
				['pos', 'neg'].forEach((tag, at) => {
					const type = typeIn(at);
					const not = at === 1 && p ? { not: p } : {};
					orCases.set(tag, {
						at,
						said: false,
						...(r.stepId != null ? { by: r.stepId } : {}),
						...(type ? { knows: { name, type, ...not } } : {})
					});
				});
			}
			// `wlog h : P`: the part Lean asks for first (tagged `isFalse`) proves why P may be assumed
			const wl = /^wlog\s+([^\s:]+)\s*:\s*([\s\S]+?)(?:\s+generalizing\b[\s\S]*)?$/u.exec(
				r.lean.trim()
			);
			if (wl)
				wlogs.set(`${r.caseTag ? `${r.caseTag}.` : ''}isFalse`, { name: wl[1], p: wl[2].trim() });
			// where a calculation stands: its steps are counted for a step proved by lines under it
			let calcStep: { k: number; of: number } | undefined;
			if (r.calc) calc = { id: r.id, of: r.calc.links, k: 0 };
			else if (calc && r.role === 'header' && r.tag === 'by' && r.parentId === calc.id) {
				calc.k = r.link?.k ?? calc.k + 1;
				calcStep = { k: calc.k, of: calc.of };
			} else if (r.link && calc) calc.k = r.link.k;
			// the split the row's goal is a part of: a name Lean gave the goal is read as a case or a
			// direction only where that split gave it (and an "or"'s case only where it is that "or"'s)
			const named = model && r.caseTag ? nameOfSplit(model, r) : undefined;
			const given = !named || named.given;
			const ocOwn = r.caseTag ? orCases.get(r.caseTag) : undefined;
			const ocFits = !!ocOwn && given && (!named || ocOwn.by == null || ocOwn.by === named.by);
			const cases =
				ocOwn && !ocFits ? new Map([...orCases].filter(([t]) => t !== r.caseTag)) : orCases;
			// an induction on a natural number: its cases are `zero` and `succ`
			const nat =
				given &&
				model &&
				(r.caseTag === 'zero' ||
					r.caseTag === 'succ' ||
					(r.move === 'split' && /^induction\b/u.test(r.lean.trim()))) &&
				flatRows(model).some((x) => x.caseTag === 'zero') &&
				flatRows(model).some((x) => x.caseTag === 'succ')
					? {
							first:
								r.role === 'step' &&
								!!r.caseTag &&
								!casesMet.has(r.caseTag) &&
								!flatRows(model).some((x) => x.role === 'header' && x.caseTag === r.caseTag)
						}
					: undefined;
			// the first row of an "or"'s case that has no header of its own
			const orFirst =
				!!model &&
				r.role === 'step' &&
				!!r.caseTag &&
				ocFits &&
				!inEach.has(r) &&
				!casesMet.has(r.caseTag) &&
				!flatRows(model).some((x) => x.role === 'header' && x.caseTag === r.caseTag);
			if (r.caseTag) casesMet.add(r.caseTag);
			const lone = /^exact\s+([^\s()]+)$/u.exec(r.lean.trim())?.[1];
			const po = partOf(r);
			const ctx: StepContext = {
				decl,
				facts,
				orCases: cases,
				calcStep,
				nat,
				anatomy: anatomyOf(r),
				terms: r.origin === 'tactic' ? termsOf(r) : undefined,
				known: model ? factsAfter(model, r) : undefined,
				local: (n) => painter.isLocal(n) && !painter.resolve(n, decl),
				used: usedFactsIn(data, r),
				built: r.origin === 'tactic' ? builtBy(r) : undefined,
				statementOf,
				checks,
				tagsAfter: tagsAfter(r),
				witnesses: witnessesOf(r),
				partOf: po,
				...(given ? {} : { tagGiven: false }),
				...(model ? goalsAround(model, r) : {}),
				addedEach: model ? addedEach(model, r) : undefined
			};
			const s =
				lone && r.closes && painter.isLocal(lone) && !painter.resolve(lone, decl)
					? localConclusion(lone)
					: stepSay(r, model ? partsAfter(model, r) : [], ctx);
			// `rcases h with a | b`, `obtain a | b := …`: every alternative, with its facts
			const alts = model ? eitherSay(newEach(model, r)) : undefined;
			// (unless the sentence names them already: "either 511 < n or n ≤ 511")
			if (alts && !/\beither\b|in the first, /iu.test(flatText(s.say)))
				s.say = [...s.say, text(' Either '), ...alts.slice(1), text('.')];
			// a long rewrite says the proofs written inside its rules on its own lines: they have no rows
			if (s.lines)
				(function drop(rs: Row[]) {
					for (const x of rs) {
						saidInside.add(x);
						drop(x.side ?? []);
						drop(x.children);
					}
				})(r.side ?? []);
			// a term after `exact`, `refine` or `have … :=`: Lean's record of it, statement by statement
			const rec = valueRecord(r, (n) => painter.isLocal(n) && !painter.resolve(n, decl));
			// the sentence names the outermost fact (a conclusion) or the fact alone; the Why block derives it
			const derived = rec && /^(?:conclusion|fact|claim)$/u.test(s.kind) ? rec : null;
			if (derived && s.kind === 'conclusion') s.say = derived.say;
			// a term that rewrites with `▸` or fills in arguments with `..` is no chain of facts to read
			// one by one: the facts it is built from, as for a long term
			const plain = /^(?:exact\s+)?([\s\S]*(?:\s▸\s|\s\.\.(?:\s|$))[\s\S]*)$/u.exec(r.lean.trim());
			if (!derived && s.kind === 'conclusion' && plain && !/^(?:by|fun|λ|⟨)/u.test(plain[1]))
				s.say = unlong(
					[text(' This is '), code(plain[1].replace(/\s+/gu, ' ')), text('.')],
					r.range![0],
					decl,
					0
				);
			// the row's own text in the block: from where it starts to where the next row starts
			const k = b.rows.indexOf(r);
			// (a next row on a later line owns its whole line: `Classical.by_contradiction fun h =>` is
			// read with the `fun` that starts after it, not with the row above)
			const next = b.rows[k + 1];
			const prev = b.rows[k - 1];
			const own = b.text.slice(
				offsetIn(b, r.range![0], prev && prev.range![0] < r.range![0] ? 0 : r.range![1]),
				next
					? offsetIn(b, next.range![0], next.range![0] > r.range![0] ? 0 : next.range![1])
					: undefined
			);
			const w = (
				derived
					? derived.why
					: whyIn(own, r.range![0], s.kind === 'contradiction' ? [] : (r.from ?? []), undefined, r)
			).filter(
				(f) => s.linesSay !== 'all' && !s.linesSay?.some((n) => n === f.name || n === f.full)
			);
			const wh = r.role === 'header' && r.caseTag ? wlogs.get(r.caseTag) : undefined;
			if (wh) {
				s.kind = 'part';
				s.lead = [{ t: 'text', s: 'Why that is enough.' }];
				s.say = [
					{ t: 'text', s: ' Suppose the statement holds whenever ' },
					{ t: 'math', f: { text: wh.p } },
					{ t: 'text', s: ' does. Here it does not (' },
					{ t: 'code', s: wh.name },
					{ t: 'text', s: ').' },
					...(r.label
						? [
								{ t: 'text' as const, s: ' Left to prove: ' },
								...goalWords(r.label, decl),
								{ t: 'text' as const, s: '.' }
							]
						: [])
				];
				s.saidGoal = true;
				s.saidAdded = true;
				s.reason = null;
			}
			// a part whose role Lean's record tells: a side condition, a claim's proof, … (the main
			// line, the proof going on, has no lead)
			const role =
				model && !wh && po?.by != null && po.k > 0 && s.kind === 'part'
					? roleOf(model, { k: po.k, by: po.by })
					: undefined;
			if (role) {
				const lead = roleLead(role);
				// (a header on the main line, `on_goal 1 =>`, says nothing: its steps are the proof going on)
				if (!lead) continue;
				s.lead = lead;
				if (role.role === 'side') s.say = [];
			}
			const oc = r.caseTag ? cases.get(r.caseTag) : undefined;
			if (oc && orFirst) {
				const w = orCaseLead(oc);
				s.say = [...w.knows, { t: 'text', s: ' ' }, ...s.lead, ...s.say];
				s.lead = w.lead;
				s.kind = 'part';
				s.reason = null;
			}
			if (nat?.first && (r.caseTag === 'zero' || r.caseTag === 'succ')) {
				// the case's goal: Lean's record of the state just before the row's own step
				let g: Formula | undefined;
				let known: { name: string; type: Formula }[] = [];
				try {
					const bd =
						r.stepId != null
							? boardAtStep(model!, r, { step: r.stepId, side: 'before' }).goals[0]
							: undefined;
					g = bd?.target;
					known = bd?.facts ?? [];
				} catch {
					g = undefined;
				}
				// the step's arm, `| succ k ih =>`, written on a line above the row: its names
				let arm: RegExpExecArray | null = null;
				for (let l = r.range![0]; l > Math.max(0, r.range![0] - 4) && !arm; l--)
					arm = /^\s*\|\s*succ\s+(\S+)\s+(\S+)\s*=>/u.exec(sourceLines[l - 1] ?? '');
				const ihType = arm ? known.find((x) => x.name === arm[2])?.type : undefined;
				if (r.caseTag === 'succ') {
					if (!arm || !ihType) {
						// no arm written: nothing more is said than the row's own sentence
					} else {
						s.say = [
							{ t: 'text', s: ' We know ' },
							{ t: 'math', f: { text: arm[1] } },
							{ t: 'text', s: ' and ' },
							{ t: 'code', s: arm[2] },
							{ t: 'text', s: ': ' },
							...goalWords(ihType, decl),
							{ t: 'text', s: ` (${S.inductionHypothesis}).` },
							...(g
								? [
										{ t: 'text' as const, s: ' Left to prove: ' },
										...goalWords(g, decl),
										{ t: 'text' as const, s: '. ' }
									]
								: [{ t: 'text' as const, s: ' ' }]),
							...s.lead,
							...s.say
						];
						s.lead = [{ t: 'text', s: `Step from ${arm[1]} to ${arm[1]} + 1.` }];
						s.kind = 'part';
						s.reason = null;
					}
				}
			}
			if (nat?.first && r.caseTag === 'zero') {
				let g: Formula | undefined;
				try {
					g =
						r.stepId != null
							? boardAtStep(model!, r, { step: r.stepId, side: 'before' }).goals[0]?.target
							: undefined;
				} catch {
					g = undefined;
				}
				s.say = [
					...(g
						? [
								{ t: 'text' as const, s: ' Left to prove: ' },
								...goalWords(g, decl),
								{ t: 'text' as const, s: '. ' }
							]
						: [{ t: 'text' as const, s: ' ' }]),
					...s.lead,
					...s.say
				];
				s.lead = [{ t: 'text', s: `${S.caseZero}.` }];
				s.kind = 'part';
				s.reason = null;
			}
			const changed = changedSay(r, s, decl);
			// the step that makes parts says so: a rewrite's or an `apply`'s side conditions by name,
			// as Lean has them; otherwise how many things it leaves
			const made = model && r.role === 'step' && !inEach.has(r) ? partsMade(model, r) : undefined;
			let generic: Say[number] | undefined;
			if (made && !ANNOUNCED.test(flatText([...s.lead, ...s.say, ...changed.flat()]))) {
				const sides = made.roles?.filter((x) => x?.role === 'side') ?? [];
				const n = COUNTS[made.n] ?? String(made.n);
				s.say = [
					...s.say,
					...(sides.length
						? [
								text(
									sides.length === 1
										? ' This leaves a side condition to prove, below: '
										: ` This leaves ${COUNTS[sides.length] ?? sides.length} side conditions to prove, below: `
								),
								...list(sides.map((x) => [math({ text: x?.role === 'side' ? x.goal : '' })])),
								text('.')
							]
						: // (a pattern with `|` splits on an "or" it takes apart)
							/^(?:rintro|obtain|rcases)\b[^|]*\|/u.test(r.lean.trim())
							? [text(` The “or” gives ${n} cases, each proved below.`)]
							: [(generic = text(` This leaves ${n} things to prove, each proved below.`))])
				];
			}
			// a claim proved by one fact given a proof of a negation: say what is now enough, from Lean's record
			if (
				(s.kind === 'claim' || s.kind === 'fact') &&
				r.origin === 'term' &&
				r.facts.length === 1 &&
				r.stepId != null
			) {
				const app = data.termSteps.find(
					(t) => t.parentId === r.stepId && t.kind === 'Lean.Parser.Term.app'
				);
				const arg = app
					? data.termSteps.find(
							(t) =>
								t.parentId === app.id &&
								!!t.expectedType &&
								(t.expectedType.startsWith('¬') || t.expectedType === 'False')
						)
					: undefined;
				// the proof's first move: for a claim, a sentence of its own row, where the claim is
				if (arg?.expectedType && s.kind === 'claim') {
					s.say = [...s.say, text(' '), ...enoughSay(arg.expectedType, r.facts[0].name)];
					s.reason = enoughSay(arg.expectedType, r.facts[0].name);
				} else if (arg?.expectedType) changed.push(enoughSay(arg.expectedType));
			}
			// a tactic step that leaves one goal: say what is left, from Lean's record of the state after it
			// (only when it changed: the reader has what was last said in mind)
			if (model && r.origin === 'tactic' && r.role === 'step' && !r.closes && !r.after.length) {
				try {
					const g = boardAfter(model, r).goals;
					if (g.length === 1) {
						const t = g[0].target.text;
						if (!s.saidGoal && t !== lastLeft) changed.push(leftSay(g[0].target, decl));
						lastLeft = t;
					}
				} catch {
					// no record of the state: nothing is said
				}
			}
			// a step done in every part: said once, with the count; what is left only when the same in each
			const one = inEach.get(r);
			// what the step says in each part, from each part's own record: a sentence said once for
			// every part says only what is the same in all of them
			const perPart =
				one && model && one.copies.length
					? [r, ...one.copies].map((x) => {
							const leftless = (cs: Say[]) =>
								cs.filter((c) => !(c[0]?.t === 'text' && /^Left to prove/u.test(c[0].s)));
							if (x === r)
								return [
									...s.lead,
									...s.say,
									...leftless(changed).flatMap((c) => [text(' '), ...c])
								];
							const cx: StepContext = {
								...ctx,
								facts: factsBefore(model, x),
								anatomy: anatomyOf(x),
								terms: x.origin === 'tactic' ? termsOf(x) : undefined,
								known: factsAfter(model, x),
								used: usedFactsIn(data, x),
								built: x.origin === 'tactic' ? builtBy(x) : undefined,
								tagsAfter: tagsAfter(x),
								witnesses: witnessesOf(x),
								...goalsAround(model, x),
								addedEach: addedEach(model, x)
							};
							const sx = stepSay(x, partsAfter(model, x), cx);
							return [
								...sx.lead,
								...sx.say,
								...leftless(changedSay(x, sx, decl)).flatMap((c) => [text(' '), ...c])
							];
						})
					: undefined;
			// (as shown: a goal Lean left to fill in, `?H_base.inr.inl.a`, is shown `_` in every part)
			const shown = (x: Say) => flatText(x).replace(/\?[\p{L}\p{N}_.'₀-₉]+/gu, '_');
			const differs = !!perPart && perPart.some((x) => shown(x) !== shown(perPart[0]));
			if (one) {
				if (model) {
					const left = (x: Row) => {
						try {
							return boardAfter(model, x).goals[0]?.target.text ?? '';
						} catch {
							return null;
						}
					};
					if (one.copies.some((x) => left(x) !== left(r)))
						changed.splice(
							0,
							changed.length,
							...changed.filter((c) => !(c[0]?.t === 'text' && /^Left to prove/u.test(c[0].s)))
						);
				}
				if (one.lead) {
					const n = COUNTS[one.n] ?? String(one.n);
					s.say = [text(' '), ...s.lead, ...s.say].map((p) =>
						p.t === 'text' ? text(p.s.replace(/: they are the same(?= \()/u, '')) : p
					);
					s.lead = [text(`In each of the ${n} parts:`)];
				}
				// what differs from part to part is said part by part, never the first part's as all
				if (differs && perPart) {
					const n = COUNTS[one.n] ?? String(one.n);
					const ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
					// (a step in some of the parts only: `repeat` that stops early in one)
					const head = one.lead
						? text(`In each of the ${n} parts, the same step.`)
						: perPart.length < one.n
							? text(
									`In ${COUNTS[perPart.length] ?? perPart.length} of the ${n} parts, the same step.`
								)
							: text('The same step in each part.');
					const trim = (x: Say): Say =>
						x[0]?.t === 'text' ? [text(x[0].s.replace(/^\s+/u, '')), ...x.slice(1)] : x;
					if (perPart.length <= ord.length && perPart.every((x) => flatText(x).length <= 200)) {
						s.lead = [head];
						// (parts whose sentence is word for word the same are said together)
						const groups: { at: number[]; say: Say }[] = [];
						perPart.forEach((x, k) => {
							const g = groups.find((y) => shown(y.say) === shown(x));
							if (g) g.at.push(k);
							else groups.push({ at: [k], say: x });
						});
						const which = (at: number[]) => {
							const w = at.map((k) => ord[k]);
							return w.length === 1 ? w[0] : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
						};
						s.say = groups.flatMap((g) => [text(` In the ${which(g.at)}: `), ...trim(g.say)]);
					} else {
						// many parts, or long: what all of them say, to the last sentence they share
						const a = perPart[0];
						let k = 0;
						while (
							k < a.length &&
							perPart.every((x) => JSON.stringify(x[k]) === JSON.stringify(a[k]))
						)
							k++;
						// (cut where a sentence ends, never inside one: not after a list's number, "below: 1.")
						let cut = 0;
						for (let i = 0; i < k; i++) {
							const p = a[i];
							if (
								p.t === 'text' &&
								/(?:^|[^\d.])\.\s*$/u.test(p.s) &&
								!/(?:^|[:.\s])\d+\.\s*$/u.test(p.s)
							)
								cut = i + 1;
						}
						// a sentence that opens a list the parts fill in differently is said without its list
						const opener =
							/^\s*What is left to prove splits into (two|three|four|five|six|\d+) parts\b/u.exec(
								flatText(a.slice(cut, k))
							);
						s.lead = [head];
						s.say = [
							...(cut ? [text(' '), ...trim(a.slice(0, cut))] : []),
							...(opener
								? [text(` What is left to prove splits into ${opener[1]} parts in each.`)]
								: []),
							text(' What it gives differs from part to part, as each part’s state shows.')
						];
					}
					changed.splice(0, changed.length);
				}
				if (one.done)
					changed.push([
						text(
							one.n === 2
								? 'This proves both parts.'
								: `This proves all ${COUNTS[one.n] ?? one.n} parts.`
						)
					]);
			}
			// the first step of a part that has no header of its own carries the part's count
			// (a case of an "or" or of an induction said so above is led already)
			const found = model && !one && s.kind !== 'part' ? untitledOf(model).get(r) : undefined;
			const urole =
				found?.by != null && !found.wlog ? roleOf(model!, { k: found.k, by: found.by }) : undefined;
			const ulead = urole ? roleLead(urole) : undefined;
			// (the main line has none: it is the proof going on)
			const untitled = urole && !ulead ? undefined : found;
			if (untitled) {
				s.say = [text(' '), ...s.lead, ...s.say];
				s.lead = ulead ?? untitledLead(r, untitled, ctx);
			}
			// a counted part inside a counted part is numbered under it ("Part 2.1."): Lean says so
			// by indentation, the sentences by the number
			const counted = /^Part (\d+) of \d+\.$/u.exec(flatText(s.lead).trim());
			const mySplit = po?.by != null && po.k > 0 ? po : untitled?.by != null ? untitled : undefined;
			if (model && counted && mySplit?.by != null) {
				const above = countedLabel(model, enclosingPart(model, mySplit.by));
				if (above) s.lead = [text(`Part ${above}.${counted[1]}.`)];
			}
			leads.set(r, s.lead);
			// and the step that splits a counted part says which
			if (made && !made.roles && r.stepId != null) {
				const above = countedLabel(model!, enclosingPart(model!, r.stepId));
				const into = made.n === 2 ? 'in two' : `into ${COUNTS[made.n] ?? made.n} parts`;
				if (above)
					s.say = [
						...s.say.filter((p) => p !== generic),
						text(` This splits part ${above} ${into}${generic ? ', each proved below' : ''}.`)
					];
			}
			// (the part's first step stands for the part, in the picture too)
			leadKinds.set(r, one?.lead ? 'in each' : untitled ? 'part' : s.kind);
			const at = r.range![0];
			const st: StepReading = {
				row: r,
				kind: s.kind,
				lead: unlong(s.lead, at, decl),
				say: unlong(s.say, at, decl),
				why: w,
				changed: changed.map((c) => unlong(c, at, decl))
			};
			if (one && (one.lead || one.copies.length))
				st.each = { rows: [r, ...one.copies], of: one.of };
			if (s.reason === 'say') reasonIsSay.add(st);
			else if (s.reason !== undefined) st.reason = s.reason && unlong(s.reason, at, decl);
			// u of `t <;> u` on t's line: one sentence with t's
			// (an induction so done is one thought of its own, below)
			const host = one?.join ? out.steps.findLast((x) => x.row === one.join) : undefined;
			if (host && host.kind !== 'induction') {
				const j = joins.get(host) ?? { base: [...host.say], rows: [], apart: 0, each: st.each };
				j.rows.push(r);
				if (differs) j.apart++;
				joins.set(host, j);
				host.say = [
					// (parts the line proves are not "proved below")
					...(one!.joinDone
						? host.say.map((p) =>
								p.t === 'text' ? text(p.s.replace(/, each proved below(?=[:.])/u, '')) : p
							)
						: host.say),
					...host.changed.flatMap((c) => [text(' '), ...c]),
					text(' '),
					// (a part closed by a fact: "In each, this is `size_le`.", not "Conclusion." mid-line)
					...(st.lead.length === 1 &&
					st.lead[0].t === 'text' &&
					st.lead[0].s === 'Conclusion.' &&
					st.say[0]?.t === 'text' &&
					st.say[0].s.startsWith(' This ')
						? [text(`In each, this ${st.say[0].s.slice(6)}`), ...st.say.slice(1)]
						: [...st.lead, ...st.say])
				];
				host.changed = st.changed;
				host.each = st.each;
				host.why = [...host.why, ...st.why.filter((f) => !host.why.some((g) => g.name === f.name))];
				continue;
			}
			out.steps.push(st);
		}
		for (const [host, j] of joins) {
			// `cases hp : p 0 <;> cases hq : q 0`: cases on one, and in each on the other; the parts in
			// all, by Lean's record, each with what its two facts say
			const both = casesBoth(host.row, j.rows);
			if (both) {
				host.lead = [text('Cases')];
				host.say = both;
				host.changed = [];
				host.each = undefined;
				continue;
			}
			// a line whose joined steps differ from part to part more than once: the shape of the
			// line, and what each part comes to is left to its state
			if (j.apart < 2 || !j.each) continue;
			const n = COUNTS[j.each.rows.length] ?? String(j.each.rows.length);
			host.say = [
				...j.base,
				text(` Then, in each of the ${n} parts, the same steps: `),
				...list(j.rows.map((x) => [code(x.lean.trim())])),
				text('. What they leave differs from part to part, as each part’s state shows.')
			];
			host.changed = [];
			host.each = j.each;
		}
		joins.clear();
		for (const [host, say] of tails) {
			const at = out.steps.findLastIndex((x) => x.row === host);
			if (at < 0) continue;
			const st = out.steps[at];
			st.say = [...st.say, ...say];
			const mine = owns.get(host);
			if (mine) out.steps.splice(at + 1, 0, ...mine);
		}
		tails.clear();
		owns.clear();
		if (decl && kinds) out.steps = notProofSteps(b, decl, out.steps);
		// the value of a definition is said in its head: a line of it alone is not unread
		const valueLine = !!(decl && kinds && b.kind === 'step');
		// an arm of a definition by cases (`| n + 1 => …`), as Lean records its equations:
		// "For n + 1, the value is sumTo n + (n + 1)."
		const eqs = (decl?.info as { equations?: EquationInfo[] } | undefined)?.equations;
		if (b.kind === 'step' && eqs && !kinds && decl?.isProof === true) {
			// a theorem proved by cases in its header: each arm a case, then its steps
			const arms: StepReading[] = [];
			eqs.forEach((eq, k) => {
				if (eq.range[0] < b.from || eq.range[0] > b.to) return;
				const pat = eq.patterns.map((p) => sourceAt(p)).filter((x): x is string => !!x);
				const rhs = eq.rhs ? sourceAt(eq.rhs) : null;
				if (!pat.length) return;
				const by = /^by\b/u.test(rhs ?? '') || (!rhs && !!eq.rhs);
				const first = eq.rhs
					? data.tacticSteps.find(
							(t) =>
								t.range &&
								t.range[2] >= eq.rhs![2] &&
								t.range[5] <= eq.rhs![5] &&
								t.goalsBefore.length
						)
					: undefined;
				const g = first ? data.goals[first.goalsBefore[0]] : undefined;
				arms.push(
					partStep(eq.range[0], 100 + k, {
						kind: 'part',
						lead: [text('Case '), ...list(pat.map((x) => [math(x)])), text('.')],
						say: by
							? g
								? leftSay({ text: g.type, terms: goalTerms(g) }, decl)
								: [text('Proved by the steps below.')]
							: rhs === 'rfl'
								? [text('Lean checks this by working out both sides (rfl).')]
								: [text('Proved by '), code(rhs ?? ''), text('.')],
						// (the case's goal is its box; how it is proved, its reason)
						reason: by
							? g
								? null
								: [text('Proved by the steps below.')]
							: rhs === 'rfl'
								? [text('Lean checks this by working out both sides (rfl).')]
								: [text('Proved by '), code(rhs ?? ''), text('.')]
					})
				);
				if (by && g) lastLeft = g.type;
			});
			if (arms.length) {
				const firstStep = (s: StepReading) => s.row.range?.[0] ?? 0;
				const covered = (s: StepReading) =>
					eqs.some(
						(eq) =>
							eq.rhs &&
							!/^by\b/u.test(sourceAt(eq.rhs) ?? 'by') &&
							s.row.range &&
							s.row.range[2] >= eq.rhs[2] &&
							s.row.range[5] <= eq.rhs[5]
					);
				out.steps = [...arms, ...out.steps.filter((s) => !covered(s))].sort(
					(x, y) => firstStep(x) - firstStep(y) || Number(!!y.part) - Number(!!x.part)
				);
			}
		} else if (b.kind === 'step' && b.rows.length && eqs && !kinds) {
			const eq = eqs.find((e) => e.range[0] >= b.from && e.range[0] <= b.to);
			const pat = eq?.patterns.length === 1 ? sourceAt(eq.patterns[0]) : null;
			const rhs = eq?.rhs ? sourceAt(eq.rhs) : null;
			if (pat && rhs) {
				const r = b.rows[0];
				const lead: Say = [
					{ t: 'text', s: 'For ' },
					{ t: 'math', f: { text: pat } }
				];
				leads.set(r, lead);
				out.steps = [
					{
						row: r,
						kind: 'define',
						lead,
						say: [
							{ t: 'text', s: ', the value is ' },
							{ t: 'math', f: { text: rhs } },
							{ t: 'text', s: '.' }
						],
						why: out.steps.flatMap((x) => x.why),
						changed: []
					}
				];
			}
		}
		// a line of attributes alone (`@[simp]`, `@[expose] public section`): labels for what follows
		const labels = b.kind === 'other' ? labelsOnly(b.text) : null;
		if (labels) {
			const names = labels.map((n) => [code(`@[${n}]`)]);
			out.command = [
				text(names.length > 1 ? 'Labels for what follows: ' : 'A label for what follows: '),
				...list(names),
				text('.')
			];
		}
		out.unread =
			(b.kind === 'other' && !labels) || (b.kind === 'step' && !out.steps.length && !valueLine);

		// an attribute, in any block of code (one not read yet too)
		if (b.kind !== 'comment' && b.kind !== 'doc' && b.kind !== 'moduleDoc') {
			// an attribute, where first met: its own note, or the note on attributes once a page
			for (const a of attributesIn(b.text).flatMap((x) => x.names)) {
				const note = (ATTRS as Record<string, string>)[a];
				const key = note ? `@[${a}]` : '@[…]';
				if (metWords.has(key)) continue;
				metWords.add(key);
				out.words.push({ word: key, plain: note ?? ATTRS.fallback });
			}
		}
		// what is met here for the first time: library descriptions, Lean words
		if (
			b.kind !== 'comment' &&
			b.kind !== 'doc' &&
			b.kind !== 'moduleDoc' &&
			(b.kind !== 'other' || labels)
		) {
			// a description of a name that is not a fact (a definition, a type), where it is first met in a declaration
			const fulls =
				b.kind === 'command'
					? []
					: painter
							.paint(b.text, b.from, decl)
							.flat()
							.flatMap((p) => (p.paint === 'library' && p.full ? [p.full] : []));
			for (const f of fulls) {
				if (metNames.has(f)) continue;
				metNames.add(f);
				const c = data.constants[f];
				if (c?.doc && c.module && c.kind !== 'theorem' && !LOGIC.has(f))
					out.docs.push({ full: f, library: libraryOf(c.module), doc: firstSentence(c.doc) });
			}
			for (const w of wordsIn(b.text, nameAt(b.text, b.from, decl))) {
				if (metWords.has(w)) continue;
				metWords.add(w);
				const entry = (WORDS as Record<string, { plain: string }>)[w];
				out.words.push({ word: w, plain: entry.plain });
			}
			// a symbol, where it is first met: in the block's Lean or in a formula its reading prints
			const sym = [
				...printedFormulas(out).map((f) =>
					symbolsPrinted(f.terms?.length ? f : { text: f.text, terms: piecesOf(f.text, decl) })
				),
				symbolsInSource(codeOnly(b.text), data.source)
			];
			out.symbolsUnshown = sym.flatMap((m) => m.unshown);
			noteSymbols(out, sym);
			for (const t of tokenize(b.text))
				if (t.kind === 'comment' || t.kind === 'doc') out.comments.push(t.text);
		}
		// a step's short reason: the facts that prove it, by name, in its own sentence
		for (const x of out.steps) x.why = withoutGlue(x.why, x.row.lean ?? '');
		if (out.statement?.proof)
			out.statement.proof.why = withoutGlue(out.statement.proof.why, b.text);
		// a `conv` that says its check (`equals 2 ^ 9 => norm_num1`): the check's own row says it again
		const convChecks = out.steps.flatMap((x) => convSay(x) ?? []);
		if (convChecks.length)
			out.steps = out.steps.filter(
				(x) =>
					!(
						x.kind === 'checks' &&
						x.row.stepId != null &&
						convChecks.some(
							(c) =>
								c.inside.has(x.row.stepId!) &&
								(x.row.lean ?? '').trim().replace(/\s+/gu, ' ') === c.check
						)
					)
			);
		for (const x of out.steps) {
			x.lead = withoutHoles(x.lead);
			x.say = withoutHoles(x.say);
			x.changed = x.changed.map(withoutHoles);
		}
		for (const x of out.steps) glueHead(x.lead, x.say, x.row.lean ?? '');
		for (const x of out.steps) thisIsName(x, x.row.range?.[0] ?? b.from, decl, x.row.lean);
		if (out.statement?.proof) thisIsName(out.statement.proof, b.from, decl);
		if (out.statement?.proof) glueHead(out.statement.proof.lead, out.statement.proof.say, b.text);
		for (const x of out.steps) withReason(x);
		// the first fact stated without a name: why it is called `this`, once a page
		for (const x of out.steps)
			if (
				!thisSaid &&
				(x.kind === 'fact' || x.kind === 'claim') &&
				x.lead.some((p) => p.t === 'code' && p.s === 'this')
			) {
				thisSaid = true;
				x.say.push(
					text(' A fact stated without a name is called '),
					code('this'),
					text(' by Lean, and the steps after it use it by that name.')
				);
			}
		if (decl) for (const x of out.steps) selfUse(x, decl);
		for (const x of out.steps) madeWordStep(x);
		oneThought(out.steps);
		// an object Lean named (`n✝`) used before the reading said what it is: said where first used
		if (b.decl && model) {
			const met = madeMet.get(b.decl) ?? new Set<string>();
			madeMet.set(b.decl, met);
			for (const x of out.steps) {
				const said = [x.lead, x.say, ...x.changed].flat();
				const names = new Set(
					said.flatMap((p) =>
						p.t === 'math' ? [...p.f.text.matchAll(MADE_NAME)].map((m) => m[0]) : []
					)
				);
				if (!names.size) continue;
				const board = boardBefore(model, x.row);
				const before = board.closed ? [] : board.goals.flatMap((g) => g.objects);
				// new to the reader: not said yet, or made by this very step (a second `cases` makes a new `n✝`)
				const fresh = [...names].filter(
					(n) =>
						!met.has(n) ||
						(x.row.role === 'step' && before.length > 0 && !before.some((l) => l.name === n))
				);
				names.forEach((n) => met.add(n));
				// a sentence that says them itself ("Take any natural number the proof gives no name")
				if (!fresh.length || said.some((p) => p.t === 'text' && p.s.includes('gives no name')))
					continue;
				const objects = [...boardAfter(model, x.row).goals.flatMap((g) => g.objects), ...before];
				const made = fresh.flatMap((n) => {
					const o = objects.find((l) => l.name === n);
					return o ? [{ name: n, type: o.type }] : [];
				});
				if (made.length) x.say.push(...madeIntro(made));
			}
		}
		// a name in the file's namespace, as the file writes it (`Le3.step` for `Kinds.Le3.step`)
		if (ns) {
			const strip = (say: Say) => {
				for (const p of say)
					if (p.t === 'code' && p.s.startsWith(ns) && p.s.length > ns.length && ownNames.has(p.s))
						p.s = p.s.slice(ns.length);
			};
			for (const x of out.steps) {
				strip(x.lead);
				strip(x.say);
				x.changed.forEach(strip);
				for (const w of x.why)
					if (w.name.startsWith(ns) && ownNames.has(w.name)) w.name = w.name.slice(ns.length);
			}
			if (out.statement?.proof) {
				strip(out.statement.proof.say);
				for (const w of out.statement.proof.why)
					if (w.name.startsWith(ns) && ownNames.has(w.name)) w.name = w.name.slice(ns.length);
			}
		}
		// a check inside a term (`lt_of_lt_of_le (by norm_num1) x_large`): what it checks, from Lean's
		// record of where its block starts; checks of the same kind on one line said in one sentence
		{
			const inTerm = (x: StepReading) => {
				let t = x.row.stepId != null ? stepById.get(x.row.stepId) : undefined;
				const goal = t?.goalsBefore?.[0];
				while (t && t.parentId != null) {
					t = stepById.get(t.parentId);
					if (t?.kind === 'Lean.Parser.Term.byTactic') {
						// (a proof's own `:= by` is no check inside a term)
						if (t.parentId == null) return undefined;
						const g = goal ? data.goals[goal] : undefined;
						return g ? { text: g.type, terms: g.targetTerms } : undefined;
					}
				}
				return undefined;
			};
			const merged: StepReading[] = [];
			for (const x of out.steps) {
				const goal = x.kind === 'checks' ? inTerm(x) : undefined;
				const first = x.say[0];
				if (!goal || first?.t !== 'text' || !first.s.startsWith(' this ')) {
					merged.push(x);
					continue;
				}
				const tail = first.s.slice(' this'.length);
				const last = merged[merged.length - 1] as
					(StepReading & { checked?: Formula[] }) | undefined;
				const rest = JSON.stringify([tail, x.say.slice(1)]);
				if (
					last?.checked &&
					last.row.range?.[0] === x.row.range?.[0] &&
					JSON.stringify([
						(last as { tail?: string }).tail,
						(last as { restSay?: Say }).restSay
					]) === rest
				) {
					last.checked.push(goal);
					last.say = [
						text(' '),
						...list(last.checked.map((f) => [math(f)])),
						text(tail),
						...x.say.slice(1)
					];
					for (const w of x.why) if (!last.why.some((y) => y.full === w.full)) last.why.push(w);
					continue;
				}
				const y = Object.assign(x, { checked: [goal], tail, restSay: x.say.slice(1) });
				y.say = [text(' '), math(goal), text(tail), ...x.say.slice(1)];
				merged.push(y);
			}
			for (const x of merged) {
				const y = x as StepReading & { checked?: unknown; tail?: unknown; restSay?: unknown };
				delete y.checked;
				delete y.tail;
				delete y.restSay;
			}
			out.steps = merged;
		}
		// the same sentence again on the same line (`(by norm_num1)` three times): said once, with the count
		{
			const key = (x: StepReading) =>
				JSON.stringify([x.row.range?.[0], x.lead, x.say, x.changed, x.kind]);
			const merged: StepReading[] = [];
			let times = 1;
			const close = () => {
				const last = merged[merged.length - 1];
				if (last && times > 1) {
					const word =
						times === 2 ? 'Twice' : `${capitalWord(COUNTS[times] ?? String(times))} times`;
					last.say = [text(' '), ...last.lead, ...last.say];
					last.lead = [text(`${word}:`)];
				}
				times = 1;
			};
			for (const x of out.steps) {
				const last = merged[merged.length - 1];
				if (last && !x.part && key(last) === key(x)) {
					times++;
					for (const w of x.why) if (!last.why.some((y) => y.full === w.full)) last.why.push(w);
					continue;
				}
				close();
				merged.push(x);
			}
			close();
			out.steps = merged;
		}
		// a fact Lean gives no name: the first time in a declaration, why it has none
		if (b.decl && !unnamedNoted.has(b.decl)) {
			const says = [
				...(out.statement?.start ?? []),
				...out.steps.flatMap((x) => [x.say, ...x.changed])
			];
			for (const say of says) {
				const k = say.findIndex((p) => p.t === 'text' && p.s === UNNAMED);
				if (k < 0) continue;
				say[k] = text(UNNAMED_FIRST);
				unnamedNoted.add(b.decl);
				break;
			}
		}
		for (const x of out.steps) {
			const names = x.changed.map(namesLine);
			if (names.some(Boolean)) x.names = names;
		}
		// a fact whose proof is a fact of the proof itself: the sentence says which, and how
		for (const x of out.steps) {
			ownValue(x);
			partsGiven(x);
			givenAfterName(x, knownAt(x.row));
		}
		for (const x of out.steps) settleReason(x);
		// a name the sentences use before any of them says what it means: said last, with its notes
		const added = sayUnsaid(out, b);
		if (added.length)
			noteSymbols(
				out,
				added.map((f) =>
					symbolsPrinted(f.terms?.length ? f : { text: f.text, terms: piecesOf(f.text, decl) })
				)
			);
		return out;
	};
	/** Declarations whose reading has said why a fact has no name. */
	const unnamedNoted = new Set<string>();

	/**
	 * The library's facts written in a piece of Lean, in the order written, each
	 * with what it is given (the proof's own facts among its arguments) and,
	 * where Lean recorded what a nested proof shows, that. Then the facts the
	 * row's record names that the text does not show.
	 */
	function whyIn(
		t: string,
		line: number,
		from: Formula[],
		extra?: Set<string>,
		r?: Row,
		propBinders?: Set<string>
	): WhyFact[] {
		const decl = currentDecl;
		const painted = painter.paint(t, line, decl, extra);
		const occ: { name: string; said?: string; full: string; at: number; local?: string }[] = [];
		let at = 0;
		painted.forEach((row, r) => {
			// the line break between two painted lines is in `t`, not in the pieces
			if (r > 0) at += 1;
			row.forEach((p, i) => {
				const prev = i > 0 ? row[i - 1] : undefined;
				// a word written against its bracket is Lean's syntax (`congr($h x)`), not the theorem `congr`
				const syntax = row[i + 1]?.text.startsWith('(');
				if ((p.paint === 'library' || p.paint === 'own') && p.full && !syntax) {
					occ.push({
						name: p.text.replace(/^\./u, ''),
						// a fact reached through a dot (`hp.two_le`) is said by its full name
						...(p.text.startsWith('.') ? { said: p.full } : {}),
						full: p.full,
						at: at + p.text.length,
						local: prev?.paint === 'local' && p.text.startsWith('.') ? prev.text : undefined
					});
				}
				at += p.text.length;
			});
		});
		const isLocal = (a: string) => painter.isLocal(a) || !!extra?.has(a);
		// what a fact is given: the proof's own facts (propositions), not its objects
		const isFact = (a: string) => painter.isFactName(a) || !!propBinders?.has(a);
		const facts = occ.filter(
			(o) => data.constants[o.full]?.kind === 'theorem' && o.full !== decl?.name
		);
		// what a nested proof fed to the first fact shows, from Lean's record (`from`), paired one to one
		const here = new Map<number, Formula>();
		if (facts.length && from.length) {
			const head = facts[0];
			const fed = argsAfter(t, head.at).filter((a) => {
				const first = /^[(⟨]?\s*([^\s()⟨⟩]+)/u.exec(a)?.[1];
				return first && !isLocal(first) && painter.resolve(first, decl);
			});
			if (fed.length === from.length)
				fed.forEach((a, i) => {
					const where = t.indexOf(a, head.at);
					const o = facts.find((f) => f.at - f.name.length >= where);
					if (o) here.set(facts.indexOf(o), from[i]);
				});
		}
		const seen = new Set<string>();
		const out: WhyFact[] = [];
		facts.forEach((o, i) => {
			if (seen.has(o.full)) return;
			seen.add(o.full);
			const c = data.constants[o.full];
			// a fact reached through a fact of the proof applied in place (`(hR0 x).trans_le H`)
			const recv = (() => {
				const at = t.lastIndexOf(o.name, o.at);
				if (at < 2 || t[at - 1] !== '.' || t[at - 2] !== ')') return [];
				let depth = 0;
				for (let k = at - 2; k >= 0; k--) {
					if (t[k] === ')') depth++;
					else if (t[k] === '(' && --depth === 0) {
						const words = t.slice(k + 1, at - 2).match(IDENT) ?? [];
						return !!words[0] && isFact(words[0]) && isLocal(words[0])
							? words.filter((w) => isFact(w) && isLocal(w))
							: [];
					}
				}
				return [];
			})();
			// (`hav.2.mono`: the fact is `hav`, a part of it is used)
			const local = o.local?.replace(/(?:\.(?:1|2|mp|mpr|left|right))+$/u, '');
			const given = [
				...(local && isFact(local) ? [local] : []),
				...recv,
				...(isArgument(t, t.lastIndexOf(o.name, o.at))
					? []
					: argsAfter(t, o.at).flatMap((a) => {
							if (isFact(a)) return [a];
							// a fact of the proof applied in place (`(hs n ngeNs)`): it and the facts it is handed
							const words = a.match(IDENT) ?? [];
							return /^\(/u.test(a) && !!words[0] && isFact(words[0]) && isLocal(words[0])
								? words.filter((w) => isFact(w) && isLocal(w))
								: [];
						}))
			];
			const h = here.get(i);
			// an "if and only if" used in one direction (`.2`, `.mpr`): from which statement to which
			const dir = r
				? termsOf(r)
						.map((x) => x.a)
						.find(
							(a) =>
								(a.head === 'Iff.mpr' || a.head === 'Iff.mp') &&
								a.args.length >= 3 &&
								(a.args[2].text ?? '').replace(/^\(/u, '').startsWith(o.name)
						)
				: undefined;
			const way: Say = dir
				? [
						{
							t: 'text',
							s: ` ${dir.head === 'Iff.mpr' ? 'Read from right to left' : 'Read from left to right'}: from `
						},
						{
							t: 'math',
							f: { text: (dir.head === 'Iff.mpr' ? dir.args[1] : dir.args[0]).text ?? '' }
						},
						{ t: 'text', s: ' to ' },
						{
							t: 'math',
							f: { text: (dir.head === 'Iff.mpr' ? dir.args[0] : dir.args[1]).text ?? '' }
						},
						{ t: 'text', s: '.' }
					]
				: [];
			out.push({
				name: o.said ?? o.name,
				full: o.full,
				say: ownDecl.get(o.full)
					? ownFactSay(ownDecl.get(o.full)!)
					: factSay(c.type, c.kind, c.typeTerms),
				more: [...givenSay(given), ...way, ...(h ? hereSay(h) : [])],
				given
			});
		});
		// (the facts of a row's term, when the term goes on in rows of its own below, are theirs)
		for (const f of [
			...(r?.children.length ? [] : (r?.facts ?? [])),
			...(r?.hintRules ?? []).flatMap((x) => (x ? [x] : []))
		]) {
			const c = data.constants[f.full];
			if (!c || seen.has(f.full) || c.kind !== 'theorem' || f.full === decl?.name) continue;
			seen.add(f.full);
			out.push({
				name: f.name,
				full: f.full,
				say: ownDecl.get(f.full)
					? ownFactSay(ownDecl.get(f.full)!)
					: factSay(c.type, c.kind, c.typeTerms),
				more: []
			});
		}
		return out;
	}

	let currentDecl: Declaration | undefined;
	let currentModel: ProofModel | undefined;
	/** The theorems of this file, by name, for saying them as their own Theorem lines do. */
	const ownDecl = new Map(
		data.declarations.filter((d) => d.skeleton && d.kind === 'theorem').map((d) => [d.name, d])
	);
	/** What is left to prove as the reading last said it (the goal's text), in the declaration being read. */
	let lastLeft: string | null = null;
	/** The cases of the known "or"s split in the declaration being read, by case tag. */
	const orCases = new Map<string, OrCase>();
	/** The parts that prove why a `wlog` may assume what it assumes: case tag to the assumption. */
	const wlogs = new Map<string, { name: string; p: string }>();
	/** The calculation being read: its row, its number of steps and the last step met. */
	let calc: { id: string; of: number; k: number } | null = null;
	/** How the names in a term are looked up, for reading it as a chain of facts. */
	const termNames = (decl: Declaration, own?: Set<string>): TermNames => {
		const named = (decl.namedConstants as string[] | undefined) ?? [];
		return {
			isFact: (w) => !!painter.resolve(w, decl) || /\./u.test(w),
			dotted: (w) => {
				const dot = w.indexOf('.');
				if (
					dot <= 0 ||
					painter.resolve(w, decl) ||
					!(painter.isLocal(w.slice(0, dot)) || own?.has(w.slice(0, dot)))
				)
					return null;
				const rest = w.slice(dot + 1);
				if (/^(?:1|2|mp|mpr|left|right)$/u.test(rest)) return null;
				const full = named.filter((n) => n.endsWith(`.${rest}`));
				return full.length === 1 ? { full: full[0], recv: w.slice(0, dot) } : null;
			}
		};
	};
	/** Lean's record of a term: its statement, its arguments', a `fun`'s binders. */
	const record = (i: number | undefined): TermRecord | undefined => {
		const a = i != null ? data.anatomies[i] : undefined;
		if (!a) return undefined;
		const lb = a.lambdaBinders as { name: string; type: string; isProof: boolean }[] | undefined;
		return {
			prop: a.prop,
			text: a.text,
			head: a.head,
			args: a.args.map((x) => ({ text: x.text, prop: x.prop })),
			...(lb ? { binders: lb } : {})
		};
	};
	/**
	 * A term too long to quote in a sentence (over 60 characters) is said by the
	 * facts it is built from, in the order they stand in it, or, with none, by
	 * the local names in it; the Lean on its line shows the rest (round 8, 2).
	 */
	const unlong = (say: Say, line: number, decl?: Declaration, limit = LONG): Say => {
		if (!say.some((p) => p.t === 'code' && Array.from(p.s).length > limit)) return say;
		const out: Say = [];
		for (const p of say) {
			if (p.t !== 'code' || Array.from(p.s).length <= limit) {
				out.push(p);
				continue;
			}
			const pieces = painter.paint(p.s, line, decl).flat();
			const uniq = (xs: string[]) => [...new Set(xs)];
			const isFact = (full?: string) =>
				!full ||
				!data.constants[full]?.kind ||
				data.constants[full].kind === 'theorem' ||
				(declOf.has(full) && declOf.get(full)?.kind !== 'def');
			const facts = uniq(
				pieces.flatMap((x) => {
					if (x.paint === 'library' || x.paint === 'own')
						// a fact reached by a dot (`h.trans_le`) is named in full: `LE.le.trans_le`
						return isFact(x.full) ? [x.text.startsWith('.') && x.full ? x.full : x.text] : [];
					// a fact with a field after it (`strictConcaveOn_log_Ioi.concaveOn.subset`): its first name
					if (x.paint === 'name' && x.text.includes('.')) {
						const parts = x.text.split('.');
						for (let k = parts.length - 1; k > 0; k--) {
							const head = parts.slice(0, k).join('.');
							const full = painter.resolve(head, decl);
							if (full) return isFact(full) ? [head] : [];
						}
					}
					return [];
				})
			);
			const locals = uniq(pieces.filter((x) => x.paint === 'local').map((x) => x.text));
			// a fact the sentence has named already ("This is `sub_eq_zero`, used for …") is not named again
			const quoted = new Set(out.flatMap((x) => (x.t === 'code' ? [x.s] : [])));
			const fresh = facts.filter((n) => !quoted.has(n));
			const names = fresh.length ? fresh : facts.length ? facts : locals;
			const named: Say =
				names.length > 4
					? [
							code(names[0]),
							text(', '),
							code(names[1]),
							text(', '),
							code(names[2]),
							text(` and ${names.length - 3} more ${facts.length ? 'facts' : 'names'}`)
						]
					: names.length
						? list(names.map((n) => [code(n)]))
						: [text('what it is written with')];
			const prev = out.at(-1);
			const before = prev?.t === 'text' ? prev.s : '';
			if (/This is $/u.test(before) && facts.length) {
				// "This follows from A, B and C, put together as the Lean on this line does."
				out[out.length - 1] = text(before.replace(/This is $/u, 'This follows from '));
				out.push(...named, text(', put together as the Lean on this line does'));
			} else if (/\bwith $/u.test(before) && facts.length && p.s.startsWith(facts[0])) {
				// a rule with its arguments: "with `measure_biUnion`, given the arguments on this line"
				out.push(code(facts[0]), text(', given the arguments on this line'));
			} else
				out.push(
					text(
						/used for $/u.test(before)
							? 'the term on this line, which is built from '
							: 'the term on this line, built from '
					),
					...named
				);
		}
		return out;
	};
	/**
	 * A `conv` block: Lean moves to one part of what is left to prove and works there. The part is
	 * Lean's record of the state after the moves (`enter [1, 1]`, `in 512`, `rhs`); the work is the
	 * block's `rw [...]`, or an `equals X => …` that puts X in the part's place.
	 */
	const convSay = (x: StepReading): { inside: Set<number>; check: string } | void => {
		const t =
			x.row.stepId != null ? data.tacticSteps.find((s) => s.id === x.row.stepId) : undefined;
		if (!t || !/Conv\.conv(?:LHS|RHS)?$|Conv\.convRHS|Conv\.convLHS/u.test(t.kind)) return;
		const inside = new Set<number>([t.id]);
		const all = data.tacticSteps.filter((s) => {
			if (s.parentId != null && inside.has(s.parentId)) {
				inside.add(s.id);
				return true;
			}
			return false;
		});
		const nav = all.filter((s) =>
			/Conv\.(?:enter|arg|lhs|rhs|pattern|ext|congr|fun|left|right)$/u.test(s.kind)
		);
		const moved =
			nav.at(-1)?.goalsAfter?.[0] ??
			(/RHS|LHS/u.test(t.kind) ? all[0]?.goalsBefore?.[0] : undefined);
		const part = moved ? (data.goals[moved]?.type as string | undefined) : undefined;
		if (!part) return;
		const r = x.row.range;
		const src = r
			? data.source
					.split('\n')
					.slice(r[0] - 1, r[3])
					.join('\n')
			: (x.row.lean ?? '');
		const tail = x.say.findIndex((p) => p.t === 'text' && /Left to prove: $/u.test(p.s));
		const rest = tail >= 0 ? [text(' Left to prove: '), ...x.say.slice(tail + 1)] : [text('.')];
		const eq = /\bequals\s+([\s\S]+?)\s*=>\s*([\s\S]+)$/u.exec(src);
		const rw = /\brw\s*\[([\s\S]*?)\]/u.exec(src);
		if (eq) {
			x.lead = [text('Replace')];
			x.say = [
				text(' the part '),
				math(part),
				text(' of what is left to prove by '),
				math(eq[1].trim()),
				text(' ('),
				code('conv'),
				text('); Lean checks that the two are equal ('),
				code(eq[2].trim().replace(/\s+/gu, ' ')),
				text(').'),
				...(tail >= 0 ? rest : [])
			];
			x.reason = [
				text('Only that part changes ('),
				code('conv'),
				text('); Lean checks that the two are equal ('),
				code(eq[2].trim().replace(/\s+/gu, ' ')),
				text(').')
			];
			return { inside, check: eq[2].trim().replace(/\s+/gu, ' ') };
		} else if (rw) {
			const rules = splitTopLevel(rw[1], ',')
				.map((q) => q.trim())
				.filter(Boolean);
			x.lead = [text('Rewrite')];
			x.say = [
				text(' only the part '),
				math(part),
				text(' of what is left to prove ('),
				code('conv'),
				text('), with '),
				...list(
					rules.map((q) =>
						/^←/u.test(q)
							? [code(q.replace(/^←\s*/u, '')), text(', read from right to left')]
							: [code(q)]
					)
				),
				text('.'),
				...(tail >= 0 ? rest : [])
			];
			x.reason = [
				text('Only that part changes ('),
				code('conv'),
				text('), with '),
				...list(
					rules.map((q) =>
						/^←/u.test(q)
							? [code(q.replace(/^←\s*/u, '')), text(', read from right to left')]
							: [code(q)]
					)
				),
				text('.')
			];
		}
	};
	/**
	 * After "This is" stands one name. A list closed one fact each (`exacts [a, b]`), a part
	 * (`(h i).1`), or a term (`(mul_right_inj' h).mp h'`) take other words: "The two parts left
	 * are each closed by one fact, in order: …", "This is the first part of `h`, used for `i`.",
	 * "This follows from `mul_right_inj'` from `h`, and `h'`."
	 */
	const thisIsName = (
		x: { say: Say; why: WhyFact[] },
		line: number,
		decl: Declaration | undefined,
		lean?: string
	): void => {
		const say = x.say;
		const k = say.findIndex(
			(p, i) =>
				p.t === 'code' &&
				i > 0 &&
				say[i - 1].t === 'text' &&
				/This is $/u.test((say[i - 1] as { s: string }).s)
		);
		if (k < 0) return;
		const c = say[k] as { t: 'code'; s: string };
		if (ONE_NAME.test(c.s) && !/^(?:exacts|convert!?|apply|refine|exact)$/u.test(c.s)) return;
		// the sentence's end: the first stop in the words after the term
		let j = k + 1;
		while (
			j < say.length &&
			!(say[j].t === 'text' && /\.(?:\s|$)/u.test((say[j] as { s: string }).s))
		)
			j++;
		const stop = say[j] as { t: 'text'; s: string } | undefined;
		const tail = stop ? stop.s.slice(/\.(?:\s|$)/u.exec(stop.s)!.index) : '.';
		const between = say.slice(k + 1, j);
		const prev = say[k - 1] as { t: 'text'; s: string };
		const lead = prev.s.replace(/This is $/u, '');
		let words: Say;
		const list1 = between.find((p) => p.t === 'code' && /^\[[\s\S]*\]$/u.test(p.s)) as
			{ s: string } | undefined;
		if (c.s === 'exacts' && list1) {
			const items = splitTopLevel(list1.s.slice(1, -1), ',').map((t) => itemSay(t));
			const n = items.length;
			words = [
				text(
					`${lead}${n === 1 ? 'The part left is closed by one fact: ' : `The ${COUNTS[n] ?? n} parts left are each closed by one fact, in order: `}`
				),
				...items.flatMap((it, i) =>
					i ? [text(i < n - 1 ? '; ' : n === 2 ? ' and ' : '; and '), ...it] : it
				)
			];
		} else {
			const part = /^\(?([\s\S]+?)\)?\.(1|2)$/u.exec(c.s);
			const app = part ? splitApp(part[1]) : null;
			if (part && app && ONE_NAME.test(app.head))
				words = [
					text(`${lead}This is the ${part[2] === '1' ? 'first' : 'second'} part of `),
					code(app.head),
					...(app.args.length ? [text(', used for '), ...list(app.args.map((a) => [code(a)]))] : [])
				];
			else {
				const facts = x.why.filter((w) => w.name);
				if (facts.length) {
					// the facts it was used for, as written, that the Why does not hold (`coeffs_support`)
					const used = between.flatMap((p) =>
						p.t === 'code' &&
						ONE_NAME.test(p.s) &&
						!facts.some((w) => w.name === p.s || (w.given ?? []).includes(p.s))
							? [p.s]
							: []
					);
					const { joined, shown } = reasonOf(
						[...facts, ...used.map((n) => ({ name: n, full: n, say: [], more: [], own: true }))],
						new Set()
					);
					words = [text(`${lead}This follows from `), ...joined];
					shownSaid(x, shown);
				} else {
					// the facts the Lean on the line is built from, as written: the proof's own facts and the
					// library's theorems (glue left out); not an object (`f`), nor a name the term binds itself
					const term =
						lean?.replace(/^\s*(?:apply|exacts?|refine'?|convert!?|use)\s+/u, '').trim() ?? c.s;
					const bound = boundIn(term);
					const from: string[] = [];
					const painted = painter.paint(term, line, decl).flat();
					for (const [i, p] of painted.entries()) {
						// a word written against its bracket is Lean's syntax (`congr($h x)`), not a fact applied
						if (painted[i + 1]?.text.startsWith('(')) continue;
						const name = p.text.startsWith('.') && p.full ? p.full : p.text;
						const fact =
							p.paint === 'local'
								? !bound.has(p.text) && painter.isFactName(p.text)
								: (p.paint === 'library' || p.paint === 'own') &&
									!!p.full &&
									!(GLUE as Record<string, string>)[p.full] &&
									(data.constants[p.full]?.kind === 'theorem' ||
										ownDecl.get(p.full)?.kind === 'theorem');
						if (fact && !from.includes(name)) from.push(name);
					}
					words = from.length
						? [text(`${lead}This follows from `), ...list(from.map((n) => [code(n)]))]
						: [text(`${lead}The Lean on this line builds it directly`)];
				}
			}
		}
		say.splice(k - 1, j - k + 2, ...words, text(tail));
	};
	/** What Lean put in each `_` written inside a range (offsets), in the order written. */
	const blanksIn = (from: number, to: number): Blank[] =>
		(data.placeholders ?? [])
			.filter((x) => x.filled && x.range[2] >= from && x.range[5] <= to)
			.sort((a, x) => a.range[2] - x.range[2])
			.map((x) => ({
				text: x.term?.text ?? null,
				type: x.type,
				typeTerms: x.typeTerms,
				isProof: x.isProof
			}));
	/** A local's name, as the proof writes it. */
	const nameOf = (ref: string) => {
		const h = data.hyps[ref];
		return h && !h.inaccessible ? h.userName : undefined;
	};
	/** The dot said once in a file: `h₁.trans h₂` is `LE.le.trans h₁ h₂`. */
	let dotSaid = false;
	/** A term's record read statement by statement, or null (see `record.ts`). */
	/** A term read from Lean's record: the sentence names its outermost fact, the Why block derives it. */
	type Derived = { say: Say; why: WhyFact[] };
	const recordOf = (
		t: TermStep,
		written: string,
		locals: (n: string) => boolean
	): Derived | null => {
		const a = t.anatomy != null ? data.anatomies[t.anatomy] : undefined;
		if (!a || !t.range) return null;
		const steps = recordSteps(a, nameOf, blanksIn(t.range[2], t.range[5]), (i) =>
			i != null ? data.props?.[i]?.terms : undefined
		);
		if (!steps) return null;
		const decl = currentDecl;
		// each fact by the name the file writes for it (`succ_lt_succ`); a fact reached by a dot by
		// its full name, as the dot's own line says it; one the file does not write, as Lean names it
		const pieces = painter.paint(written, t.range[0], decl).flat();
		const nameFor = (full: string, top: boolean): { name: string; written: boolean } => {
			const i = pieces.findIndex(
				(x) => (x.paint === 'library' || x.paint === 'own') && x.full === full
			);
			if (i < 0) return { name: full, written: false };
			const p = pieces[i];
			if (!p.text.startsWith('.')) return { name: p.text, written: true };
			// `hp.not_isSquare` as written; the full name where the dot's own line says what the dot means
			const recv = pieces[i - 1];
			return {
				name: (top && dot) || recv?.paint !== 'local' ? full : `${recv.text}${p.text}`,
				written: true
			};
		};
		const dm =
			/^([\p{L}_][\p{L}\p{N}_'₀-₉]*)\.([\p{L}_][\p{L}\p{N}_'₀-₉.]*)(?:\s+([\s\S]*))?$/u.exec(
				written
			);
		const dot =
			!dotSaid && dm && locals(dm[1]) && steps[0].head.endsWith(`.${dm[2]}`)
				? { recv: dm[1], plain: `${steps[0].head} ${dm[1]}${dm[3] ? ` ${dm[3].trim()}` : ''}` }
				: undefined;
		if (dot) dotSaid = true;
		const why: WhyFact[] = steps.map((st) => {
			const full = st.asWritten ? (painter.resolve(st.head, decl) ?? st.head) : st.head;
			const c = data.constants[full];
			const { name, written: w } = st.asWritten
				? { name: st.head, written: true }
				: nameFor(st.head, st.depth === 0);
			const general = ownDecl.get(full)
				? ownFactSay(ownDecl.get(full)!)
				: c
					? factSay(c.type, c.kind, c.typeTerms)
					: [];
			// a part whose fact, given its arguments, is the very statement of the line: said once
			const plain =
				st.depth > 0 &&
				!st.way &&
				!!c &&
				!factParts(
					oneLine({ text: c.type, terms: c.typeTerms }).text,
					cutCheck(oneLine({ text: c.type, terms: c.typeTerms }))
				).ifs.length;
			return {
				name,
				full,
				depth: st.depth,
				given: st.given.map(flatText),
				...(st.statement ? { lead: [math(st.statement), text(', by ')] } : {}),
				say: plain ? [] : general,
				more: [
					...(plain || !general.length ? [text('.')] : []),
					...(st.given.length ? [text(' Given '), ...list(st.given), text('.')] : []),
					...(st.dir
						? [
								text(
									` ${st.way.startsWith(', read from right') ? 'Read from right to left' : 'Read from left to right'}: from `
								),
								math(st.dir.from),
								text(' to '),
								math(st.dir.to),
								text('.')
							]
						: st.way
							? [text(` ${st.way.slice(2, 3).toUpperCase()}${st.way.slice(3)}.`)]
							: []),
					...blanksSay(st.blanks),
					...(w ? [] : [text(' Lean used '), code(name), text(' here.')])
				]
			};
		});
		if (dot)
			why.push({
				name: '',
				full: '',
				depth: 0,
				say: [
					text('Written with a dot, '),
					code(dot.recv),
					text(' comes first: '),
					code(written),
					text(' is '),
					code(dot.plain),
					text('.')
				],
				more: []
			});
		// a fact written with a dot on a local (`hs.prop i hx hy`): the local is in its name, and what
		// the name is given is written after it
		let top = steps[0];
		const dotted = /^([^.\s]+)\.\S+$/u.exec(why[0].name);
		const args = dm?.[3]?.trim().split(/\s+/u) ?? [];
		if (
			dotted &&
			why[0].name !== why[0].full &&
			dm?.[1] === dotted[1] &&
			args.every((a) => /^[\p{L}_][\p{L}\p{N}_'₀-₉]*$/u.test(a))
		)
			top = {
				...top,
				used: [
					...top.used.filter((u) => !(u.length === 1 && u[0].t === 'code' && u[0].s === dotted[1])),
					...args.map((a) => [code(a)])
				]
			};
		return { say: recordSentence(top, why[0].name), why };
	};
	/**
	 * A tactic step is the one written (`id`), or a step Lean made in expanding it: `have h : T := t`
	 * is a macro, and its term is recorded under the `refine` the macro became.
	 */
	const tacticById = new Map(data.tacticSteps.map((x) => [x.id, x]));
	const expandsFrom = (at: number | null | undefined, id: number): boolean => {
		for (let x = at; x != null;) {
			if (x === id) return true;
			const st = tacticById.get(x);
			if (!st || st.original !== false) return false;
			x = st.parentId;
		}
		return false;
	};
	/**
	 * The record of the term a row gives as its proof: after `exact`, `refine` or
	 * `have … :=` (a term `have` or a tactic one). Null when there is none, or it is
	 * not an application of facts at most three deep (`record.ts`).
	 */
	const valueRecord = (r: Row, locals: (n: string) => boolean): Derived | null => {
		if (r.stepId == null || !r.range) return null;
		const lean = r.lean;
		const kw = /^(?:exact|refine)\s+/u.exec(lean);
		const have = /^have\b[^\n]*?:=\s*/u.exec(lean);
		const at = kw ? kw[0].length : have ? have[0].length : -1;
		if (at < 0) return null;
		const written = lean.slice(at).trim();
		if (!written || /^(?:by\b|fun\b|λ|⟨|rfl\b)/u.test(written)) return null;
		// where the term starts, by line and column (the data's offsets count bytes)
		const before = lean.slice(0, at).split('\n');
		const line = r.range[0] + before.length - 1;
		const col =
			before.length > 1
				? Array.from(before.at(-1)!).length
				: r.range[1] + Array.from(before[0]).length;
		const t = data.termSteps
			.filter(
				(x) =>
					(r.origin === 'term'
						? x.parentId === r.stepId
						: expandsFrom(x.parentTacticId, r.stepId!)) &&
					x.isProof &&
					x.range &&
					x.range[0] === line &&
					x.range[1] === col
			)
			.sort((a, x) => x.range![5] - a.range![5])[0];
		return t ? recordOf(t, written.replace(/\s+/gu, ' '), locals) : null;
	};
	/** The record of a declaration's body written as one term (a root step with no parent). */
	const rootRecord = (from: number, to: number, locals: Set<string>, written: string) => {
		const t = data.termSteps.find(
			(x) =>
				x.parentId == null &&
				x.parentTacticId == null &&
				x.isProof &&
				x.range &&
				x.range[0] >= from &&
				x.range[0] <= to
		);
		// `rfl` is said as Lean checks it
		if (!t || /^(?:rfl|Eq\.refl\b)/u.test(written)) return null;
		return recordOf(t, written.replace(/\s+/gu, ' '), (n) => locals.has(n));
	};
	/**
	 * A proof that is one fact reached through dots (`(dualBases_e_ε _).basis.finiteDimensional_of_finite`),
	 * which Lean records as the fact (`Module.Basis.finiteDimensional_of_finite`) applied to what
	 * stands before its dot: "This is X, used for Y", the receiver as written.
	 */
	const projSay = (from: number, to: number, written: string) => {
		const t = data.termSteps.find(
			(x) =>
				x.parentId == null &&
				x.parentTacticId == null &&
				x.isProof &&
				x.kind === 'Lean.Parser.Term.proj' &&
				x.range &&
				x.range[0] >= from &&
				x.range[0] <= to
		);
		const head = t?.headConst as string | undefined;
		const w = written.replace(/\s+/gu, ' ');
		const m = /^([\s\S]+)\.([\p{L}_][\p{L}\p{N}_'!?₀-₉]*)$/u.exec(w);
		if (!t || !head || !m || !head.endsWith(`.${m[2]}`)) return null;
		return {
			kind: 'conclusion' as const,
			lead: [text('Conclusion.')],
			say: [text(' This is '), code(head), text(', used for '), code(m[1]), text('.')]
		};
	};
	/** Lean's record of a term-proof row's own term. */
	const anatomyOf = (r: Row) =>
		r.origin === 'term' && r.stepId != null
			? record(data.termSteps.find((x) => x.id === r.stepId)?.anatomy)
			: undefined;
	/** Lean's record of the term a tactic step built (`left`: `Or.inl ?_`). */
	const builtBy = (r: Row) =>
		r.stepId != null
			? record(data.tacticSteps.find((t) => t.id === r.stepId)?.anatomy?.[0])
			: undefined;
	/** Lean's records of the terms written inside a row, outermost first. */
	const termsOf = (r: Row) => {
		const g = r.range;
		if (!g) return [];
		return data.termSteps
			.filter((t) => t.range && t.range[2] >= g[2] && t.range[5] <= g[5])
			.sort((a, b) => a.range![2] - b.range![2] || b.range![5] - a.range![5])
			.flatMap((t) => {
				const a = record(t.anatomy);
				return a ? [{ kind: t.kind, a }] : [];
			});
	};
	/** The case tags met in the declaration being read. */
	const casesMet = new Set<string>();
	// the facts Lean's record knows at a row, before it, by name (the first of each name)
	const termById = new Map(data.termSteps.map((t) => [t.id, t]));
	const knownAt = (r: Row): Map<string, Formula> => {
		const ids =
			r.stepId === undefined
				? []
				: r.origin === 'tactic'
					? (tacticById.get(r.stepId)?.goalsBefore ?? []).flatMap((g) => data.goals[g]?.hyps ?? [])
					: (termById.get(r.stepId)?.ctx ?? []);
		const out = new Map<string, Formula>();
		for (const id of ids) {
			const h = data.hyps[id];
			if (!h?.isProp || h.isAuxDecl || h.isImplementationDetail || out.has(h.userName)) continue;
			out.set(h.userName, { text: h.type, terms: h.typeTerms });
		}
		return out;
	};
	/**
	 * A fact the step states whose proof is one the proof already has, as the Lean writes it
	 * (`have h₆ : … := h₄`, `:= hx.1`, `:= h₀ 20 (by norm_num)`): its sentence ends by saying so
	 * ("…, which is `h₄`.", "…, the first part of `hx`.", "…, from `h₀` at 20."). Only a name
	 * Lean's record knows there as a fact; an argument that is no fact is what it is used for.
	 */
	const ownValue = (x: StepReading) => {
		if (x.kind !== 'fact') return;
		const lean = (x.row.lean ?? '').trim().replace(/^·\s*/u, '');
		const at = lean.indexOf(':=');
		if (!/^have\b/u.test(lean) || at < 0) return;
		const value = lean.slice(at + 2).trim();
		// (a check written as an argument, `(by norm_num)`, has its own row)
		if (/\n|\bby\b|\bfun\b|[<|$]/u.test(value.replace(/\(\s*by\b[^()]*\)/gu, ''))) return;
		const words = splitTopLevel(value, ' ').filter(Boolean);
		const m = /^([\p{L}_][\p{L}\p{N}_'!?₀-₉]*)((?:\.[12])*)$/u.exec(words[0] ?? '');
		const known = knownAt(x.row);
		if (!m || !known.has(m[1])) return;
		const last = x.say.at(-1);
		if (last?.t !== 'text' || !last.s.endsWith('.')) return;
		if (x.say.some((q) => q.t === 'text' && /, by /u.test(q.s))) return;
		const parts = m[2].split('.').filter(Boolean);
		const args = words.slice(1).filter((a) => !/^\(\s*by\b/u.test(a));
		const bare = (a: string) => a.replace(/^\((.*)\)$/su, '$1');
		const facts = args.filter((a) => known.has(a));
		const objects = args.filter((a) => !known.has(a) && /^[^(⟨]/u.test(a));
		if (parts.length && args.length) return;
		if (args.length !== facts.length + objects.length) return;
		const said: Say = !args.length
			? [
					text(parts.length ? ', ' : ', which is '),
					...parts
						.slice()
						.reverse()
						.flatMap((q, i) => [
							text(`${i ? ' of ' : ''}the ${q === '1' ? 'first' : 'second'} part`)
						]),
					...(parts.length ? [text(' of ')] : []),
					code(m[1])
				]
			: [
					text(', from '),
					code(m[1]),
					...(objects.length
						? [text(' at '), ...list(objects.map((o) => [math({ text: bare(o) })]))]
						: []),
					...(facts.length
						? [text(objects.length ? ', with ' : ' with '), ...list(facts.map((f) => [code(f)]))]
						: [])
				];
		x.say = [
			...x.say.slice(0, -1),
			...(last.s.length > 1 ? [text(last.s.slice(0, -1))] : []),
			...said,
			text('.')
		];
		// the reason: "From `h₁` at 16.", "This is `h`.", "The first part of `h`."
		if (!x.reason) {
			const [first, ...rest] = said;
			const head =
				first.t === 'text'
					? first.s.replace(/^, (which is )?/u, (_, w) => (w ? 'This is ' : ''))
					: '';
			x.reason = alone([text(head), ...rest, text('.')]);
		}
	};
	/**
	 * Facts of the proof handed in as parts of what is chosen (`use p, pp`, `refine ⟨p, ?_, pp⟩`,
	 * `exact ⟨h _ xs, xu⟩`), named in the sentence after its first: "Given here: p is prime, which
	 * is `pp`." Only a part written as a fact's bare name, of a fact Lean's record knows there.
	 */
	const partsGiven = (x: StepReading) => {
		const lean = (x.row.lean ?? '').trim().replace(/^·\s*/u, '');
		const inner =
			/^use\s+([\s\S]+?),?$/u.exec(lean)?.[1] ??
			/^(?:refine|exact)\s+⟨([\s\S]*)⟩$/u.exec(lean)?.[1];
		if (!inner) return;
		const known = knownAt(x.row);
		const said = new Set([...x.lead, ...x.say].flatMap((q) => (q.t === 'code' ? [q.s] : [])));
		const given = [...new Set(splitTopLevel(inner, ',').map((a) => a.trim()))].filter(
			(a) => known.has(a) && !said.has(a)
		);
		if (!given.length) return;
		const k = x.say.findIndex((q) => q.t === 'text' && /\.(?:\s|$)/u.test(q.s));
		if (k < 0) return;
		const piece = x.say[k] as { t: 'text'; s: string };
		const cut = /\.(?:\s|$)/u.exec(piece.s)!.index + 1;
		const sentence: Say = [
			text(' Given here: '),
			// (each part holds a comma: they are joined by ", and")
			...given.flatMap((g, i) => [
				...(i ? [text(given.length > 2 && i < given.length - 1 ? ', ' : ', and ')] : []),
				...prop(known.get(g)!),
				text(', which is '),
				code(g)
			]),
			text('.')
		];
		x.say = [
			...x.say.slice(0, k),
			text(piece.s.slice(0, cut)),
			...sentence,
			...(piece.s.slice(cut) ? [text(piece.s.slice(cut))] : []),
			...x.say.slice(k + 1)
		];
		// the reason names them too: "p, with `pp`."
		if (x.reason) x.reason = reasonAlso(x.reason, given);
	};
	/**
	 * The facts each goal after a row has that Lean's record does not know before it: one list a
	 * goal (`rintro ⟨x, xs | xt⟩` makes two). Only from the record: the board before a row is the
	 * one after the row written above it, which may be another branch.
	 */
	const addedEach = (
		model: ProofModel,
		r: Row
	): { name: string; type: Formula }[][] | undefined => {
		if (r.stepId === undefined || r.origin !== 'tactic') return undefined;
		const known = knownAt(r);
		try {
			return boardAfter(model, r).goals.map((g) =>
				g.facts
					.filter((f) => !f.inst && !known.has(f.name))
					.map((f) => ({ name: f.name, type: f.type }))
			);
		} catch {
			return undefined;
		}
	};
	/**
	 * At "Steps", a fact a sentence uses is one a sentence shown there introduced. Where none did
	 * (a fact a pattern, a `fun` or an induction named on another line), the sentence ends by
	 * saying it, from Lean's record of what is known there: "Here `hx` says x ∈ s."
	 */
	let saidDecl: string | undefined;
	const said = new Set<string>();
	const sayUnsaid = (out: ReadBlock, b: Block) => {
		const added: Formula[] = [];
		// a comment between two steps belongs to no declaration and keeps what is said
		if (!b.decl) return added;
		if (b.decl !== saidDecl) {
			said.clear();
			saidDecl = b.decl;
		}
		const codes = (x: Say) => x.flatMap((p) => (p.t === 'code' ? [p.s] : []));
		const st = out.statement;
		if (st) {
			for (const c of codes([...st.lead, ...st.say])) said.add(c);
			for (const x of (st.start ?? []).slice(0, st.listed ?? 0))
				for (const c of codes(x)) said.add(c);
			if (st.proof) for (const c of codes([...st.proof.lead, ...st.proof.say])) said.add(c);
		}
		for (const x of out.steps) {
			const shown = [...x.lead, ...x.say];
			const lines = x.changed.filter((_, i) => x.names?.[i]);
			const facts = knownAt(x.row);
			const own = new Set([...introducedIn(shown), ...lines.flatMap(introducedIn)]);
			const missing = [...new Set(codes(shown))].filter(
				(c) => !said.has(c) && !own.has(c) && facts.has(c)
			);
			// one sentence: "Here `hp` says p 0 = false, and `hq` says q 0 = false."
			// (a sentence said for several parts says what the fact is in each, where that differs:
			// "`hp` says p 0 = false in the first and second parts, and p 0 = true in the third and fourth")
			const each = x.each && x.each.rows.length > 1 ? x.each.rows.map(knownAt) : undefined;
			const says = missing.map((c) => partsSay(each?.map((m) => m.get(c)) ?? [facts.get(c)]));
			// (statements said part by part are kept apart by semicolons)
			const apart = says.some((y) => y.length > 1);
			missing.forEach((c, i) => {
				x.say = [
					...x.say,
					text(
						i === 0
							? ' Here '
							: apart
								? '; '
								: missing.length > 2 && i < missing.length - 1
									? ', '
									: ', and '
					),
					code(c),
					text(' says '),
					...says[i]
				];
				added.push(facts.get(c)!);
			});
			if (missing.length) x.say = [...x.say, text('.')];
			for (const c of [...codes([...x.lead, ...x.say]), ...lines.flatMap(codes)]) said.add(c);
		}
		return added;
	};
	const readOne = (b: Block) => {
		currentDecl = b.decl ? declOf.get(b.decl) : undefined;
		currentModel = b.decl ? modelOf.get(b.decl) : undefined;
		return readBlock(b);
	};
	return items.map((it): Item => {
		if (!('fold' in it)) return readOne(it);
		if (it.kind === 'header') {
			// folded away: what is met in it is still to be met on the page
			const met = [metNames, metWords, metCommands, symbolTokens, fallbackSaid];
			const kept = met.map((x) => new Set(x));
			it.inner = it.blocks.map(readOne);
			for (const [k, set] of met.entries()) {
				set.clear();
				for (const x of kept[k]) set.add(x);
			}
		}
		return it;
	});
}
