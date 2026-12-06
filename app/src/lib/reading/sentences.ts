/**
 * Every word the side-by-side page can show (`design/side-by-side.md`, "The
 * words"). The page's labels are in `S`; the readings of statements, steps
 * and lines are made here from the data, with the mathematics left as
 * Lean prints it (typeset by `Formula`) and Lean's own text in the code face.
 *
 * Nothing else on the page writes English. A reading never guesses: where the
 * data does not say what a step does, the reading says the step's Lean word
 * and what changed, and nothing more.
 */
import type { Formula } from '#lib/derive/index.js';
import { sliceFormula, type ChainReason } from '#lib/derive/chain.js';
import type { Board, Row, Skeleton, SkeletonBinder, Term } from '#lib/derive/index.js';

/** A piece of a sentence. */
export type Part =
	| { t: 'text'; s: string }
	/**
	 * Mathematics, as Lean prints it: typeset by `Formula`. `not`: the formula is
	 * `¬ not`; typeset, it is said "not does not hold" (as typed, as Lean prints it).
	 */
	| { t: 'math'; f: Formula; not?: Formula }
	/** Lean's own text, in the code face. */
	| { t: 'code'; s: string };

export type Say = Part[];

/** The kinds of reading, each with one icon (kinds.ts) and one word. */
export type ReadKind =
	| 'theorem'
	| 'field'
	| 'law'
	| 'definition'
	| 'alias'
	| 'example'
	| 'instance'
	| 'type'
	| 'declaration'
	| 'define'
	| 'fact'
	| 'claim'
	| 'take'
	| 'suppose'
	| 'from'
	| 'choose'
	| 'rewrite'
	| 'by'
	| 'conclusion'
	| 'opposite'
	| 'contradiction'
	| 'cases'
	| 'side'
	| 'part'
	| 'induction'
	| 'calculation'
	| 'checks'
	| 'restate'
	| 'enough'
	| 'unproved'
	| 'step'
	| 'command'
	| 'comment'
	| 'moduleDoc'
	| 'doc'
	| 'unread'
	| 'other';

/** The word for each kind: on the icon sheet, and where a kind is named on its own. */
export const KIND_WORDS: Record<ReadKind, string> = {
	theorem: 'Theorem',
	field: 'Field',
	law: 'Law',
	definition: 'Definition',
	alias: 'Another name',
	example: 'Example',
	instance: 'Instance',
	type: 'New type',
	declaration: 'Declaration',
	define: 'Define',
	fact: 'Fact',
	claim: 'Claim',
	take: 'Take',
	suppose: 'Suppose',
	from: 'From',
	choose: 'Choose',
	rewrite: 'Rewrite',
	by: 'By',
	conclusion: 'Conclusion',
	opposite: 'Suppose the opposite',
	contradiction: 'Contradiction',
	cases: 'Cases',
	side: 'One side of an “or”',
	part: 'Part',
	induction: 'Induction',
	calculation: 'Calculation',
	checks: 'Lean checks',
	restate: 'Left to prove, said again',
	enough: 'It is enough',
	unproved: 'Not proved',
	step: 'A step',
	command: 'Setting',
	comment: 'The author’s words',
	moduleDoc: 'The author’s introduction',
	doc: 'The author’s description',
	unread: 'Not read yet',
	other: 'Not read yet'
};

/** The page's labels and fixed sentences. */
export const S = {
	pageTitle: (title: string) => `${title}: Lean and its reading`,
	contents: 'In this file',
	contentsAbout: 'This page is about',
	/** Said to a screen reader after the page's own theorem in the contents list. */
	contentsMain: ', this page’s theorem',
	contentsKey: 'What the icons in this list mean',
	contentsNone: 'This file has no declarations the page can read yet.',
	// the file as a map (the view "Lean and picture")
	mapLabel: 'A map of this file',
	mapRows: 'Each row is one declaration of this file, in the order the file states them.',
	mapLines:
		'A line runs down from a result to every later row whose proof uses it, with a dot where it turns off to that row.',
	mapBars: 'The bar beside a name shows the number of steps in its proof.',
	mapEnds:
		'A name in bold is where the lines end: a theorem that rests on earlier results of this file and that nothing later in the file uses.',
	mapSteps: (n: number) => (n === 1 ? '1 step' : `${n} steps`),
	mapRun: (counts: [string, number][]) =>
		counts
			.map(([k, n]) => {
				const w = k.toLowerCase();
				return n === 1 ? `1 ${w}` : `${n} ${w.endsWith('s') ? `${w}es` : `${w}s`}`;
			})
			.join(', '),
	// the bar
	view: 'View',
	viewSide: 'Side by side',
	viewReading: 'Reading only',
	viewLean: 'Lean only',
	viewPicture: 'Lean and picture',
	detail: 'Detail',
	levelSteps: 'Steps',
	levelReasons: 'Steps and reasons',
	levelAll: 'Everything',
	/** At "Steps", a row's one control: it opens the row's reasons, what changed, its notes and "Known here". */
	explainRow: 'Explain',
	explainRowLabel: 'Explain this step',
	symbols: 'Symbols',
	typeset: 'Typeset',
	asTyped: 'As typed',
	theme: 'Theme',
	themeSystem: 'As the system',
	themeLight: 'Light',
	themeDark: 'Dark',
	back: 'Back to the welcome page',
	backShort: 'Welcome page',
	doesNotHold: 'does not hold',
	aContradiction: 'a contradiction',
	rightToLeft: 'read from right to left',
	itsReason: 'Its reason:',
	caseZero: 'Case 0',
	stepNext: 'The step from a number to the next',
	inductionHypothesis: 'the induction hypothesis',
	natCases: 'Two cases: 0, and the step from a number to the next.',
	reasonBelow: 'Its reason is the proof written under it.',
	reasonAfter: 'Its reason is the proof written after it, on this line.',
	claimBelow: 'It is proved on the lines below.',
	claimFirst: 'It is proved first, on the lines below; then the proof goes on with it.',
	bothSidesSame: 'Both sides are the same, so nothing is left to prove.',
	// on a narrow screen the four groups are behind one button
	settings: 'Reading settings',
	settingsOpen: 'Reading settings, shown: press to hide them',
	settingsClosed: 'Reading settings, hidden: press to show them',
	// a block
	noReading: 'No reading for this piece yet.',
	why: 'Why',
	whyMore: (n: number) => `and ${n} more`,
	whyLess: 'Show fewer',
	// a row's notes, in three groups after "Why"
	/** The label of a library's descriptions: they are the library's own words, not ours. */
	notesLibrary: (lib: string) => `${lib} says`,
	notesWords: 'Lean words',
	notesSymbols: 'Symbols',
	known: 'Known here',
	knownGoal: 'Left to prove',
	knownFacts: 'What we know',
	knownObjects: 'What the proof is talking about',
	knownNone: 'Nothing yet.',
	knownClosed: 'Nothing is left to prove here: this step finishes this part.',
	knownUnavailable: 'Lean recorded no state for this point.',
	authorsWords: 'The author’s words',
	authorsIntro: 'The author’s introduction to the file',
	authorsDescription: 'The author’s description',
	guideNote: 'Guide’s note',
	statementOpen: (name: string) => `Show what ${name} says`,
	statementClose: (name: string) => `Hide what ${name} says`,
	fromLibrary: (lib: string) => `From ${lib}.`,
	fromThisFile: 'Declared in this file.',
	// a run of declarations the page does not read
	foldSay: (lines: [number, number], n: number) =>
		n === 0
			? `Lines ${lines[0]} to ${lines[1]} of the file are not read on this page.`
			: `Lines ${lines[0]} to ${lines[1]} of the file are not read on this page: ${n === 1 ? 'one more declaration' : `${n} more declarations`}.`,
	/** The lines before the first declaration the page reads, with what they hold. */
	headerSay: (lines: [number, number], parts: string[], n: number) => {
		const all = [
			...parts,
			...(n
				? [
						n === 1
							? 'one declaration not read on this page'
							: `${n} declarations not read on this page`
					]
				: [])
		];
		const what =
			all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0];
		return `Lines ${lines[0]} to ${lines[1]} are the file’s header${what ? `: ${what}` : ''}.`;
	},
	headerLicence: 'its licence',
	headerIntro: 'the author’s introduction',
	headerImports: 'the files it builds on',
	headerOpens: 'the names it opens',
	foldNames: 'Among them:',
	foldMoreNames: (n: number) => `and ${n} more.`,
	foldOpen: (n: number) => `Show these ${n} lines`,
	foldClose: 'Fold these lines away',
	unreadBody:
		'The proof of this statement is not read yet: Lean’s data for this file records no steps for it.',
	unproved: 'Lean accepts this file, but marks this proof as missing.',
	// the welcome page
	// the welcome page
	homeTitle: 'vlean: Lean proofs, with a reading beside every line',
	homeWhat:
		'Lean is a language in which a computer checks mathematical proofs. The proofs are exact, and they are hard to read.',
	homeHow:
		'vlean puts a reading beside every line: what the line does, what the facts it names say, and what is left to prove.',
	homeExample:
		'A small proof, as this site shows it. On the left, Lean. On the right, its reading. Where a line has more to say, Explain beside it opens the rest.',
	homeExampleNarrow:
		'A small proof, as this site shows it: each line of Lean, and under it, its reading. Where a line has more to say, Explain under it opens the rest.',
	homeExamplePicture: 'Under the proof, a picture of how it moves.',
	homeLearn: 'Learn to read Lean',
	homeLearnSay: 'A short tutorial in plain words. Nothing to install, and no programming needed.',
	homeRead: 'Read a famous proof',
	homeReadSay:
		'Euclid, Cantor and others from Lean’s library of mathematics, each with its reading.',
	homeProofs: 'Famous proofs, from small to large',
	homeLines: (n: number) => `${n} lines of Lean`,
	homeMore: 'More to read',
	homeBenchmarks: 'Three proofs the design is tried on',
	homeSolutions: 'solutions',
	homeFree: 'vlean is free and open: MIT licence, made for the love of mathematics.',
	homeSource: 'The source is on GitHub.',
	homeOld: 'The earlier version of this site is still here.',
	oldNotice: 'This is the earlier version of the site.',
	oldNoticeLink: 'The new one is here.',
	// the tutorial
	learnTitle: 'Learn to read Lean',
	/** Chapter 1's own words, from its last section. */
	learnAbout:
		'The chapters are short. Each one has real Lean in it, checked by Lean, with its reading beside it.',
	chapterNumber: (n: number) => `Chapter ${n}`,
	/** A chapter that is written and checked by Lean, and held back (design/side-by-side.md). */
	notWritten: 'Written. It opens here once its reading has been checked.',
	footChecked: (version: string) =>
		`This chapter is a Lean file. Lean ${version} checked it without an error.`,
	footWhole: 'See the whole file, with the lines this page leaves out',
	previous: 'Previous chapter:',
	next: 'Next chapter:',
	nextUnwritten: (n: number, title: string) =>
		`Chapter ${n}, ${title}, is written. It opens here once its reading has been checked.`,
	/** After the last chapter: the way on, to the proofs the tutorial was written for. */
	afterLast: 'You have read every chapter. Next:',
	afterLastLink: 'read a famous proof',
	contentsLink: 'All chapters',
	showReading: 'Show the reading',
	hideReading: 'Hide the reading',
	// libraries
	mathlib: 'Mathlib',
	leanLib: 'Lean’s library',
	batteries: 'Batteries'
} as const;

// ---------------------------------------------------------------- helpers

export const text = (s: string): Part => ({ t: 'text', s });
export const math = (s: string | Formula): Part => ({
	t: 'math',
	f: typeof s === 'string' ? { text: s } : s
});
export const code = (s: string): Part => ({ t: 'code', s });

/** `a`, `a and b`, `a, b and c`, each item already parts. */
export function list(items: Say[], and = 'and'): Say {
	// a list of nothing leaves a sentence with a hole: under test it is a failure
	if (!items.length && typeof process !== 'undefined' && process.env?.VITEST)
		throw new Error('A list of nothing was said.');
	const out: Say = [];
	items.forEach((it, i) => {
		if (i && i === items.length - 1) out.push(text(` ${and} `));
		else if (i) out.push(text(', '));
		out.push(...it);
	});
	return out;
}

/** Split `h : P` at its first top-level ` : `; null when it has none. */
function nameAndType(s: string): [string, string] | null {
	let depth = 0;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if ('([{⟨'.includes(c)) depth++;
		else if (')]}⟩'.includes(c)) depth--;
		else if (depth === 0 && s.startsWith(' : ', i)) return [s.slice(0, i), s.slice(i + 3)];
	}
	return null;
}

/** Split at a separator outside brackets. */
/** A term's words at its top level: `f (a b) c` is f, (a b) and c. */
export function splitWords(s: string): string[] {
	return splitTop(s, ' ').filter(Boolean);
}

function splitTop(s: string, sep: string): string[] {
	const out: string[] = [];
	let depth = 0;
	// inside the bars of a norm or a size, `‖α → β‖`, nothing is at the top
	let bars = false;
	let from = 0;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if ('([{⟨'.includes(c)) depth++;
		else if (')]}⟩'.includes(c)) depth--;
		else if (c === '‖') bars = !bars;
		else if (depth === 0 && !bars && s.startsWith(sep, i)) {
			out.push(s.slice(from, i));
			from = i + sep.length;
			i += sep.length - 1;
		}
	}
	out.push(s.slice(from));
	return out;
}

/**
 * Predicates said in words: `Prime p` is "p is prime". Ours, one table, read
 * aloud like every string. The first word is said of one object, the second
 * of a negated one.
 */
const PREDICATES: Record<string, [string, string]> = {
	'Nat.Prime': ['is prime', 'is not prime'],
	Prime: ['is prime', 'is not prime'],
	Even: ['is even', 'is not even'],
	Odd: ['is odd', 'is not odd'],
	Irrational: ['is irrational', 'is not irrational'],
	'Function.Surjective': ['is surjective', 'is not surjective'],
	Surjective: ['is surjective', 'is not surjective'],
	'Function.Injective': ['is injective', 'is not injective'],
	Injective: ['is injective', 'is not injective'],
	'Function.Bijective': ['is a bijection', 'is not a bijection'],
	Bijective: ['is a bijection', 'is not a bijection'],
	IsSquare: ['is a perfect square', 'is not a perfect square'],
	Squarefree: ['is squarefree', 'is not squarefree'],
	'Set.Finite': ['is finite', 'is not finite'],
	'Set.Infinite': ['is infinite', 'is not infinite']
};
/** Predicates of two objects. */
const PREDICATES2: Record<string, [string, string]> = {
	'Nat.Coprime': ['are coprime', 'are not coprime'],
	Coprime: ['are coprime', 'are not coprime']
};

/** An argument without its outer brackets, when they hold all of it. */
function bare(a: string): string {
	if (!a.startsWith('(') || !a.endsWith(')')) return a;
	// `(a + b) * (c + d)` starts and ends with a bracket, but they are not one pair
	let depth = 0;
	for (let i = 0; i < a.length - 1; i++) {
		if ('([{⟨'.includes(a[i])) depth++;
		else if (')]}⟩'.includes(a[i])) depth--;
		if (depth === 0) return a;
	}
	return a.slice(1, -1);
}

const BINDER = /^(?:[∀∃λ∑∏⋃⋂]|fun\s)/u;
/** A binder whose body runs to the end of the statement (a sum's does not: `∑ i, f i = s`). */
const OPEN_BINDER = /^(?:[∀∃λ]|fun\s)/u;
const RELATIONS = [' = ', ' ≠ ', ' < ', ' > ', ' ≤ ', ' ≥ ', ' ∈ ', ' ∉ ', ' ⊆ ', ' ∣ ', ' ≡ '];

/**
 * Whether a `¬` at the head of a statement covers all that follows it. Lean's `¬`
 * binds tighter than ∧, ∨, → and ↔: `¬a ∧ b` is "not a, and b", and to say "a ∧ b
 * does not hold" of it would be false. It covers the whole when none of those four
 * stands at the top level, or when a binder (whose body runs to the end) comes first.
 */
export function notCoversAll(body: string): boolean {
	let depth = 0;
	for (let i = 0; i < body.length; i++) {
		const c = body[i];
		if ('([{⟨'.includes(c)) depth++;
		else if (')]}⟩'.includes(c)) depth--;
		else if (depth === 0) {
			const wordStart = i === 0 || /[\s(]/u.test(body[i - 1]);
			if (wordStart && BINDER.test(body.slice(i, i + 4))) return true;
			if ([' ∧ ', ' ∨ ', ' → ', ' ↔ '].some((k) => body.startsWith(k, i))) return false;
		}
	}
	return true;
}

/** The relation sign of a statement that has exactly one at its top level and no binder there; else none. */
function soleRelation(b: string): string | null {
	let depth = 0;
	let found: string | null = null;
	for (let i = 0; i < b.length; i++) {
		const c = b[i];
		if ('([{⟨'.includes(c)) depth++;
		else if (')]}⟩'.includes(c)) depth--;
		else if (depth === 0) {
			const wordStart = i === 0 || /[\s(]/u.test(b[i - 1]);
			if (wordStart && BINDER.test(b.slice(i, i + 4))) return null;
			const rel = RELATIONS.find((k) => b.startsWith(k, i));
			if (rel) {
				if (found) return null;
				found = rel;
			}
		}
	}
	return found;
}

/** A statement as words when it is a predicate of the table ("p is prime"), else as Lean prints it. */
export function prop(s: string | Formula, check?: CutCheck): Say {
	const f = typeof s === 'string' ? { text: s } : s;
	const t = f.text.trim();
	const ok = check ?? cutCheck(f);
	const neg = t.startsWith('¬') && notCoversAll(t.slice(1).trim()) && ok([t.slice(1).trim()]);
	const body = neg ? t.slice(1).trim() : t;
	const words = splitTop(body, ' ').filter(Boolean);
	const k = neg ? 1 : 0;
	if (words.length === 2 && PREDICATES[words[0]])
		return [math(bare(words[1])), text(` ${PREDICATES[words[0]][k]}`)];
	if (words.length === 3 && PREDICATES2[words[0]])
		return [
			math(bare(words[1])),
			text(' and '),
			math(bare(words[2])),
			text(` ${PREDICATES2[words[0]][k]}`)
		];
	// Lean's dotted printing: `s.Infinite`, `a.Coprime b`
	const dot = /^(.+)\.(Finite|Infinite|Coprime)$/u.exec(words[0] ?? '');
	if (dot && words.length === 1 && dot[2] !== 'Coprime')
		return [math(bare(dot[1])), text(` ${PREDICATES[`Set.${dot[2]}`][k]}`)];
	if (dot && words.length === 2 && dot[2] === 'Coprime')
		return [
			math(bare(dot[1])),
			text(' and '),
			math(bare(words[1])),
			text(` ${PREDICATES2.Coprime[k]}`)
		];
	if (neg) {
		// Lean's own signs for a negated membership and equation; any other "not" in words
		const b = bare(body);
		// only where that sign is the statement's one relation: in `a = ∑ i ∈ s, f i` the ∈ is the sum's
		const rel = soleRelation(b);
		if (rel === ' ∈ ') return [math(splitTop(b, rel).join(' ∉ '))];
		if (rel === ' = ') return [math(splitTop(b, rel).join(' ≠ '))];
		return [{ t: 'math', f: { text: t }, not: { text: b } }];
	}
	return [math(f)];
}

/** `h : P` as "h: P" (name in code, statement in words or typeset); a bare statement as itself. */
function fact(s: string | Formula): Say {
	const f = typeof s === 'string' ? { text: s } : s;
	const nt = nameAndType(f.text);
	if (!nt) return prop(f);
	// a name Lean made (`h✝`) is no name a proof can use: the statement alone
	if (MADE.test(nt[0])) return [...prop(nt[1]), text(UNNAMED)];
	return [code(nt[0]), text(': '), ...prop(nt[1])];
}

/** A name Lean made up: shown with ✝ (or †), never written by the author. */
export const MADE = /[✝†]/u;
/** Said after a fact Lean gives no name; the first time in a declaration, the reading says why. */
export const UNNAMED = ' (without a name)';
export const UNNAMED_FIRST = ' (Lean gives this fact no name a proof can use)';

/** The classes in the file's table (`Nat.AtLeastTwo`): a fact of one Lean made is its own bookkeeping. */
let classHeads = new Set<string>();
export function setClassHeads(heads: Set<string>) {
	classHeads = heads;
}

/**
 * The facts a sentence lists: a fact Lean made whose statement is a class it looks up by itself
 * (`pf✝: Nat.AtLeastTwo 2`, how a numeral is read) is left out.
 */
export function shownFacts<T extends { name: string; type: Formula | string }>(ls: T[]): T[] {
	return ls.filter((l) => {
		if (!MADE.test(l.name)) return true;
		const t = typeof l.type === 'string' ? l.type : l.type.text;
		const head = /^@?([\p{L}_][\p{L}\p{N}_'.]*)/u.exec(t.trim())?.[1] ?? '';
		return !classHeads.has(head);
	});
}

/** Types a reader knows by a name: ℕ is "natural number". */
export const TYPE_WORDS: Record<string, [string, string]> = {
	ℕ: ['natural number', 'natural numbers'],
	ℤ: ['integer', 'integers'],
	ℚ: ['rational number', 'rational numbers'],
	ℝ: ['real number', 'real numbers'],
	ℂ: ['complex number', 'complex numbers'],
	Prop: ['statement', 'statements']
};

/**
 * Objects of one type in words: "natural number n", "natural numbers a and b",
 * "type α", or, for a type with no name of ours, "n of type T".
 */
export function objectsOf(ns: string[], type: string): Say {
	// objects Lean named, not the author: counted, with how Lean shows them
	const made = ns.filter((n) => MADE.test(n));
	if (made.length) {
		const own = ns.filter((n) => !MADE.test(n));
		const w = TYPE_WORDS[type.trim()];
		const many = made.length > 1;
		const kind = /^(?:Type|Sort)\b/u.test(type)
			? [text(many ? 'types' : 'type')]
			: w
				? [text(w[many ? 1 : 0])]
				: [text(many ? 'values of type ' : 'value of type '), math(type)];
		const these: Say = [
			text(many ? `${COUNTS[made.length] ?? made.length} ` : ''),
			...kind,
			text(` the proof gives no name (Lean shows ${many ? 'them' : 'it'} as `),
			...list(made.map((n) => [math(n)])),
			text(')')
		];
		return own.length ? [...objectsOf(own, type), text(', and '), ...these] : these;
	}
	const each = list(ns.map((n) => [math(n)]));
	if (/^(?:Type|Sort)\b/u.test(type)) return [text(ns.length > 1 ? 'types ' : 'type '), ...each];
	const w = TYPE_WORDS[type.trim()];
	if (w) return [text(`${w[ns.length > 1 ? 1 : 0]} `), ...each];
	return [...each, text(' of type '), math(type)];
}

/** An object `x : T` in words. */
function object(s: string): Say {
	const nt = nameAndType(s);
	if (!nt) return [math(s)];
	return objectsOf(nt[0].split(/\s+/u).filter(Boolean), nt[1]);
}

/**
 * Objects Lean named that a sentence uses before the reading has said what they are:
 * " Here n† is a natural number the proof gives no name." The type is Lean's record of it.
 */
export function madeIntro(made: { name: string; type: Formula }[]): Say {
	if (!made.length) return [];
	const one = (m: { name: string; type: Formula }): Say => {
		const t = m.type.text.trim();
		const w = TYPE_WORDS[t]?.[0];
		const kind: Say = /^(?:Type|Sort)\b/u.test(t)
			? [text('a type')]
			: w
				? [text(`${/^[aeiou]/u.test(w) ? 'an' : 'a'} ${w}`)]
				: [text('a value of type '), math(m.type)];
		return [math(m.name), text(' is '), ...kind];
	};
	return [
		text(' Here '),
		...list(made.map(one)),
		text(made.length > 1 ? ', which the proof gives no names.' : ', which the proof gives no name.')
	];
}

/** "a natural number", "an integer", "a type": the article for one object of a type. */
function article(type: string): string {
	const w = TYPE_WORDS[type.trim()]?.[0];
	return w && /^[aeiou]/u.test(w) ? 'an ' : 'a ';
}

const exprs = (r: Row) => r.phrase.flatMap((s) => (s.k === 'expr' ? [s.f] : []));
const codes = (r: Row) => r.phrase.flatMap((s) => (s.k === 'code' ? [s.s] : []));
const names = (r: Row) => r.phrase.flatMap((s) => (s.k === 'name' ? [s.s] : []));
const end = (say: Say): Say => [...say, text('.')];

// ---------------------------------------------------------------- statements

/** How a declaration is named, by its kind as the data records it. */
function declKind(kind: string): ReadKind {
	if (kind === 'theorem' || kind === 'lemma') return 'theorem';
	if (kind === 'def' || kind === 'definition' || kind === 'abbrev' || kind === 'opaque')
		return 'definition';
	if (kind === 'example') return 'example';
	if (kind === 'instance') return 'instance';
	if (kind === 'structure' || kind === 'inductive' || kind === 'class') return 'type';
	return 'declaration';
}

/**
 * A binder of a statement: "every n : ℕ", "every type α with Preorder α". An
 * instance that speaks of one type named before is said with it; one that
 * speaks of no single type is a given: "given Fact (Nat.Prime p)".
 */
function binderWords(
	bs: SkeletonBinder[],
	named?: Named
): { objects: Say[]; ifs: Say[]; givens: Say[]; ifNames: (string | undefined)[] } {
	const objects: { say: Say; withs: Say[]; types: string[] }[] = [];
	const ifs: Say[] = [];
	// the name a condition is known by in the proof, where the author wrote one (`(hp : Odd p)`)
	const ifNames: (string | undefined)[] = [];
	const givens: Say[] = [];
	let i = 0;
	while (i < bs.length) {
		const b = bs[i];
		if (b.binder === 'instImplicit') {
			const words = new Set(b.type.split(/[\s()]+/u).filter(Boolean));
			const of = objects.filter((o) => o.types.some((t) => words.has(t)));
			if (of.length === 1 && of[0].types.length === 1) of[0].withs.push([math(b.type)]);
			else givens.push([math(b.type)]);
			i++;
			continue;
		}
		if (b.prop) {
			ifs.push(prop(b.type));
			ifNames.push(named?.conds.shift());
			i++;
			continue;
		}
		// objects of one type in a row: "every m, n : ℕ"
		let j = i;
		while (
			j < bs.length &&
			!bs[j].prop &&
			!bs[j].bound &&
			bs[j].binder !== 'instImplicit' &&
			bs[j].type === b.type
		)
			j++;
		// a bounded binder (`∀ a < 3,`, `∀ x ∈ s,`) stands alone: its bound is a condition
		if (b.bound) j = i + 1;
		const group = bs.slice(i, j).map((x) => x.name);
		objects.push({
			say: [text(group.length > 1 ? 'all ' : 'every '), ...objectsOf(group, b.type)],
			withs: [],
			types: /^(?:Type|Sort)\b/u.test(b.type) ? group : []
		});
		if (b.bound) {
			ifs.push(prop(b.bound));
			ifNames.push(named?.conds.shift());
		}
		i = j;
	}
	return {
		objects: objects.map((o, k) =>
			o.withs.length
				? [
						...o.say,
						text(' with '),
						...list(o.withs),
						...(k === objects.length - 2 ? [text(',')] : [])
					]
				: o.say
		),
		ifs,
		givens,
		ifNames
	};
}

/**
 * The names the author gave a statement's conditions, for its own reading: one for each condition
 * along its outer `∀ … →` chain, in order (a binder that is a proposition, a bound `∀ a ∈ t`, a
 * `P →`), none where Lean's record does not agree. Read once, front to back.
 */
export interface Named {
	/** The name of each condition along the statement's outer chain, in the order said. */
	conds: (string | undefined)[];
}

/** A name the author wrote: not `_`, not one Lean made (`h✝`, `inst`). */
export function ownName(n: string): boolean {
	return !!n && n !== '_' && !/[✝†]/u.test(n) && !/^inst/u.test(n);
}

/** A condition with the name the proof knows it by: "p is odd (`hp`)". */
function withName(c: Say, name?: string): Say {
	return name ? [...c, text(' ('), code(name), text(')')] : c;
}

/** A proposition in words, from its shape; the leaves as Lean prints them. */
export function propWords(sk: Skeleton, src = '', named?: Named): Say {
	const sub = (x: Skeleton) => propWords(x, src);
	switch (sk.k) {
		case 'leaf':
			return prop(sk.text);
		case 'not': {
			if (sk.arg.k === 'leaf') return prop(`¬${sk.arg.text}`);
			// a negation of more than a predicate: as Lean prints it
			const r = (sk as { range?: [number, number] }).range;
			return r && src
				? [math(src.slice(r[0], r[1]))]
				: [math('¬'), text(' ('), ...sub(sk.arg), text(')')];
		}
		case 'and':
			return list(sk.args.map(sub));
		case 'or':
			return list(sk.args.map(sub), 'or');
		case 'iff':
			return [...sub(sk.args[0]), text(' exactly when '), ...sub(sk.args[1])];
		case 'implies': {
			const ps = sk.premises.map((x) => withName(sub(x), named?.conds.shift()));
			return [
				text('if '),
				...list(ps),
				text(', then '),
				...(named ? propWords(sk.body, src, named) : sub(sk.body))
			];
		}
		case 'forall': {
			// (the declaration's own binders carry their names; a body's own `∀` does not)
			const { objects, ifs, givens, ifNames } = binderWords(sk.binders, named);
			const out: Say = [];
			if (objects.length) out.push(text('for '), ...list(objects), text(', '));
			if (givens.length) out.push(text('given '), ...list(givens), text(', '));
			if (ifs.length)
				out.push(text('if '), ...list(ifs.map((c, k) => withName(c, ifNames[k]))), text(', then '));
			return [...out, ...(named ? propWords(sk.body, src, named) : sub(sk.body))];
		}
		case 'exists': {
			const shown = sk.binders.filter((b) => !b.prop);
			const props = sk.binders.filter((b) => b.prop);
			const body = sub(sk.body);
			return [
				text('there is '),
				...list(
					shown.map((b) =>
						TYPE_WORDS[b.type.trim()] || /^(?:Type|Sort)\b/u.test(b.type)
							? [text(article(b.type)), ...objectsOf([b.name], b.type)]
							: [math(`${b.name} : ${b.type}`)]
					)
				),
				text(' such that '),
				...(props.length || shown.some((b) => b.bound)
					? [
							...list([
								...shown.filter((b) => b.bound).map((b) => prop(b.bound!)),
								...props.map((b) => prop(b.type))
							]),
							text(' and ')
						]
					: []),
				...body
			];
		}
	}
}

/**
 * A statement too long for one sentence (its conditions nested in one another): the objects,
 * then "if all of these hold:", the conditions one under another, then what follows. Null when
 * it has fewer than three conditions. The binders inside a condition stay in it.
 */
export function statementLines(
	sk: Skeleton,
	src = '',
	named?: Named
): {
	say: Say;
	lines: Say[];
	names: (string | undefined)[];
	types: (string | undefined)[];
	then: Skeleton;
} | null {
	const objects: Say[] = [];
	const givens: Say[] = [];
	const conds: Say[] = [];
	const names: (string | undefined)[] = [];
	const types: (string | undefined)[] = [];
	let at: Skeleton = sk;
	for (;;) {
		if (at.k === 'forall') {
			const w = binderWords(at.binders, named);
			objects.push(...w.objects);
			givens.push(...w.givens);
			conds.push(...w.ifs);
			names.push(...w.ifNames);
			types.push(
				...at.binders.flatMap((b) =>
					b.binder === 'instImplicit' ? [] : b.prop ? [b.type] : b.bound ? [undefined] : []
				)
			);
			at = at.body;
		} else if (at.k === 'implies') {
			conds.push(...at.premises.map((x) => propWords(x, src)));
			names.push(...at.premises.map(() => named?.conds.shift()));
			types.push(
				...at.premises.map((x) => {
					if (x.k === 'leaf') return x.text;
					const r = (x as { range?: [number, number] }).range;
					return r ? Array.from(src).slice(r[0], r[1]).join('') : undefined;
				})
			);
			at = at.body;
		} else break;
	}
	if (conds.length < 3) return null;
	const say: Say = capital([
		...(objects.length ? [text('for '), ...list(objects), text(', ')] : []),
		...(givens.length ? [text('given '), ...list(givens), text(', ')] : []),
		text('if all of these hold:')
	]);
	return {
		say,
		lines: [
			// "1. `hB`: For every a …": the name the proof knows the condition by stands before it
			...conds.map((c, i) => {
				const n = names[i];
				return end([text(`${i + 1}. `), ...(n ? [code(n), text(': ')] : []), ...capital(c)]);
			}),
			end(capital([text('then '), ...propWords(at, src)]))
		],
		names,
		types,
		then: at
	};
}

/** Capital at the start of a sentence. */
function capital(say: Say): Say {
	const [first, ...rest] = say;
	if (first?.t !== 'text' || !first.s) return say;
	return [text(first.s[0].toUpperCase() + first.s.slice(1)), ...rest];
}

/** The reading of a declaration's statement. */
export function statementSay(
	d: {
		name: string;
		kind: string;
		type: string;
		skeleton?: Skeleton;
	},
	named?: Named
): { kind: ReadKind; lead: Say; say: Say } {
	const kind = declKind(d.kind);
	const short = d.name.split('.').pop()!;
	if (kind === 'theorem' || kind === 'example') {
		const lead = [text(`${KIND_WORDS[kind]}.`)];
		const say = d.skeleton ? end(capital(propWords(d.skeleton, d.type, named))) : end(prop(d.type));
		return { kind, lead, say };
	}
	if (kind === 'definition') {
		// a function between types a reader knows by a name: "takes a natural number and gives a natural number"
		const ts = splitTop(d.type, ' → ').map((x) => x.trim());
		const one = (t: string) => `${article(t)}${TYPE_WORDS[t][0]}`;
		if (ts.length >= 2 && ts.every((t) => TYPE_WORDS[t] && t !== 'Prop'))
			return {
				kind,
				lead: [text(`${KIND_WORDS[kind]}.`)],
				say: [
					code(short),
					text(
						` takes ${ts.slice(0, -1).map(one).join(' and ')} and gives ${one(ts[ts.length - 1])}.`
					)
				]
			};
		return {
			kind,
			lead: [text(`${KIND_WORDS[kind]}.`)],
			say: [code(short), text(' is defined here. Its type is '), math(d.type), text('.')]
		};
	}
	if (kind === 'type')
		return {
			kind,
			lead: [text(`${KIND_WORDS[kind]}.`)],
			say: [code(short), text(' is a new type, made here, of type '), math(d.type), text('.')]
		};
	if (kind === 'instance')
		return {
			kind,
			lead: [text(`${KIND_WORDS[kind]}.`)],
			say: [
				text('This gives '),
				math(d.type),
				text('. Lean finds it on its own wherever it is needed.')
			]
		};
	return {
		kind,
		lead: [text(`${KIND_WORDS[kind]}.`)],
		say: [code(short), text(' : '), math(d.type)]
	};
}

// ---------------------------------------------------------------- library facts

/**
 * What a library fact says, from Lean's statement of it: the variables
 * (`∀ …,`) left out, the conditions before its arrows read as "if", the rest
 * as "then". A statement with no arrow is itself.
 */
/**
 * Whether parts cut from a statement keep to Lean's pieces of it: they stand in it in this
 * order, and no piece of Lean's crosses the ends of any (`‖α → β‖` is no "if ‖α, then …").
 * Without pieces, or for a part that does not stand in it as written, any cut is kept.
 */
export type CutCheck = (parts: string[]) => boolean;
const anyCut: CutCheck = () => true;
export function cutCheck(whole: Formula): CutCheck {
	const terms = whole.terms;
	if (!terms?.length) return anyCut;
	const cps = Array.from(whole.text);
	const crossed = (a: number, b: number) =>
		terms.some((t) => (t.s < a && t.e > a && t.e < b) || (t.s > a && t.s < b && t.e > b));
	const starts = (want: string[], from: number) => {
		const out: number[] = [];
		for (let i = from; i + want.length <= cps.length; i++)
			if (!want.some((c, k) => cps[i + k] !== c)) out.push(i);
		return out;
	};
	const placed = (parts: string[][], from: number): boolean =>
		!parts.length ||
		starts(parts[0], from).some(
			(i) => !crossed(i, i + parts[0].length) && placed(parts.slice(1), i + parts[0].length)
		);
	return (parts) => {
		const ps = parts.map((x) => Array.from(x.trim())).filter((x) => x.length);
		if (ps.some((x) => !starts(x, 0).length)) return true;
		return placed(ps, 0);
	};
}

/** A statement written over several lines, on one: its pieces moved with it. */
export function oneLine(f: Formula): Formula {
	if (!/\n/u.test(f.text)) return f;
	const cps = Array.from(f.text);
	const at: number[] = [];
	let out = '';
	let n = 0;
	for (let i = 0; i < cps.length; i++) {
		at[i] = n;
		if (
			/\s/u.test(cps[i]) &&
			(cps[i] === '\n' || /\s/u.test(cps[i - 1] ?? '') || cps[i + 1] === '\n')
		) {
			// a line break and the spaces around it: one space
			let j = i;
			while (j < cps.length && /\s/u.test(cps[j])) at[j++] = n;
			out += ' ';
			n++;
			i = j - 1;
			continue;
		}
		out += cps[i];
		n++;
	}
	at[cps.length] = n;
	return {
		...f,
		text: out,
		terms: f.terms?.map((t) => ({ ...t, s: at[t.s] ?? t.s, e: at[t.e] ?? t.e }))
	};
}

/**
 * A library statement cut into its conditions and what follows from them: `∀ x, A → B → C` is
 * "if A and B, then C". A cut is made only where Lean's pieces allow it (`check`).
 */
export function factParts(type: string, check: CutCheck = anyCut): { ifs: string[]; then: string } {
	let s = type.trim();
	const ifs: string[] = [];
	for (;;) {
		while (s.startsWith('∀')) {
			const parts = splitTop(s, ',');
			if (parts.length < 2) break;
			const body = parts.slice(1).join(',').trim();
			if (!check([body])) break;
			s = body;
		}
		const arrows = splitTop(s, ' → ').map((a) => a.trim());
		// a binder's body runs to the end: `A → ∀ x, B → C` has A, and then ∀ x, B → C
		const k = arrows.findIndex((a) => OPEN_BINDER.test(a));
		const cut = k > 0 ? [...arrows.slice(0, k), arrows.slice(k).join(' → ')] : arrows;
		if (cut.length === 1 || k === 0 || !check(cut)) break;
		ifs.push(...cut.slice(0, -1));
		s = cut[cut.length - 1];
		if (!s.startsWith('∀')) break;
	}
	return { ifs, then: s };
}

/** A fact's statement, after its name and a colon: "if A and B, then C." or "C." */
export function factSay(type: string, kind?: string, terms?: Term[]): Say {
	const whole = oneLine({ text: type, terms });
	if (kind && kind !== 'theorem') return pieced(end([math(whole)]), whole);
	const check = cutCheck(whole);
	const { ifs, then } = factParts(whole.text, check);
	if (!ifs.length) return pieced(end(logicWords(then, check)), whole);
	return pieced(
		end([
			text('if '),
			...list(ifs.map((i) => keepOpen(i) ?? logicWords(i, check))),
			text(', then '),
			...logicWords(then, check)
		]),
		whole
	);
}

/**
 * A statement's "or", "and", "if and only if" in words, as a sentence says them
 * (`propWords`): `a < b ∨ b ≤ a` is "a < b or b ≤ a". A binder's body is not cut.
 */
/**
 * A part of a list that begins with a binder (∀, ∃, `fun`) and has its brackets, said with
 * them: a part that is not the last of its sentence ("(∀ a' < a, …) and …"), whose binder would
 * otherwise seem to reach over what follows. Null for any other part.
 */
function keepOpen(x: string): Say | null {
	const t = x.trim();
	const b = bare(t);
	return b !== t && OPEN_BINDER.test(b) ? [math(t)] : null;
}

function logicWords(t: string, check: CutCheck = anyCut, inList = false): Say {
	const s = bare(t.trim());
	const sub = (x: string, last = true) => (last ? null : keepOpen(x)) ?? logicWords(x, check);
	const item = (x: string, i: number, all: string[]) =>
		(i < all.length - 1 ? keepOpen(x) : null) ?? logicWords(x, check, true);
	// `∃ a b, P`: "there are a and b such that P", when Lean's pieces have P whole (not as one of
	// a list, where "there is x such that p x and b" would not say where the "such that" ends)
	const ex = inList
		? null
		: /^∃\s+([\p{L}_][\p{L}\p{N}_'₀-₉]*(?:\s+[\p{L}_][\p{L}\p{N}_'₀-₉]*)*),\s+([\s\S]+)$/u.exec(s);
	if (ex && check([ex[2]])) {
		const ns = ex[1].split(/\s+/u);
		return [
			text(ns.length > 1 ? 'there are ' : 'there is '),
			...list(ns.map((n) => [math(n)])),
			text(' such that '),
			...sub(ex[2])
		];
	}
	if (OPEN_BINDER.test(s)) return prop(s, check);
	const iff = splitTop(s, ' ↔ ');
	if (iff.length === 2 && check(iff))
		return [...sub(iff[0], false), text(' exactly when '), ...sub(iff[1])];
	const or = splitTop(s, ' ∨ ');
	if (or.length > 1 && check(or)) return list(or.map(item), 'or');
	const and = splitTop(s, ' ∧ ');
	if (and.length > 1 && check(and)) return list(and.map(item));
	return prop(bare(s), check);
}

/**
 * The formulas of a sentence said from a statement, given Lean's pieces of that statement: each
 * formula that stands in it as written takes the pieces that fall inside it. Lean gives a library
 * statement pieces when it holds a power, a root, a division, …; one without is drawn from its text.
 */
function pieced(say: Say, whole: Formula): Say {
	if (!whole.terms?.length) return say;
	const cps = Array.from(whole.text);
	const give = (f: Formula): Formula => {
		// a part with a binder (`∀ i ∈ s, f i ≤ g i`) is drawn from its text (see side/pieces.ts)
		if (f.terms?.length || /[∀∃λ]|\bfun\b/u.test(f.text)) return f;
		const want = Array.from(f.text);
		for (let i = 0; i + want.length <= cps.length; i++) {
			if (want.some((c, k) => cps[i + k] !== c)) continue;
			const [a, b] = [i, i + want.length];
			// only a whole part of the statement: no piece of Lean's crosses its ends
			if (
				whole.terms!.some((t) => (t.s < a && t.e > a && t.e < b) || (t.s > a && t.s < b && t.e > b))
			)
				return f;
			const cut = sliceFormula(whole, [a, b]);
			return cut.terms?.length ? { ...f, terms: cut.terms } : f;
		}
		return f;
	};
	return say.map((p) =>
		p.t === 'math' ? { ...p, f: give(p.f), ...(p.not ? { not: give(p.not) } : {}) } : p
	);
}

/** A theorem of this file in a Why line: in words, as its own Theorem line says it. */
export function ownFactSay(d: { type: string; skeleton?: Skeleton; typeTerms?: Term[] }): Say {
	return d.skeleton
		? pieced(end(propWords(d.skeleton, d.type)), { text: d.type, terms: d.typeTerms })
		: factSay(d.type, undefined, d.typeTerms);
}

/** "Given f1." after a fact: the proof's own facts it is handed. */
export function givenSay(hyps: string[]): Say {
	if (!hyps.length) return [];
	return end([text(' Given '), ...list(hyps.map((h) => [code(h)]))]);
}

/** "Here: 1 < n ! + 1." after a fact: what Lean records it proves at this place. */
export function hereSay(f: Formula): Say {
	return end([text(' Here: '), math(f)]);
}

/** The first sentence of a docstring: cut at a full stop followed by a space or a line break. */
export function firstSentence(doc: string): string {
	const t = doc
		.replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
		.replace(/\[([^\]]*)\]\[[^\]]*\]/gu, '$1')
		.trim();
	const m = /^[\s\S]*?\.(?=\s|$)/u.exec(t);
	return (m ? m[0] : t).replace(/\s+/gu, ' ').trim();
}

/** Which library a constant is from, by its module. */
export function libraryOf(module?: string): string | null {
	if (!module) return null;
	if (module.startsWith('Mathlib')) return S.mathlib;
	if (module.startsWith('Batteries')) return S.batteries;
	if (/^(?:Init|Std|Lean)\b/u.test(module)) return S.leanLib;
	return module.split('.')[0];
}

// ---------------------------------------------------------------- steps

export interface StepSay {
	kind: ReadKind;
	lead: Say;
	say: Say;
	/** The sentence already says what is left to prove / what was added. */
	saidGoal?: boolean;
	saidAdded?: boolean;
	/** The sentence already names the proof's facts it uses. */
	saidUsing?: boolean;
	/** Lines of their own under the sentence (a long rewrite's rules, one per line). */
	lines?: Say[];
	/** The facts whose statements those lines say, by name as written: no Why line of their own ('all': none at all). */
	linesSay?: string[] | 'all';
	/**
	 * The step's reason, apart from the fact it adds and what it leaves to prove (the picture's
	 * boxes say those): a whole sentence that stands alone under the step's word, naming every
	 * fact and library name the sentence gives as a cause. Null: the boxes say all of it. 'say':
	 * the sentence's words after the step's word, as they finally stand (a conclusion's "This is
	 * `f`, used for `x`."). Unset: the sentence has no such part, and is read whole.
	 */
	reason?: Say | null | 'say';
}

const SIMPLIFIERS =
	/^(?:simp|simpa|simp_all|dsimp|field_simp|simp_rw|norm_cast|push_cast|exact_mod_cast)\b/u;
const CALCULATORS =
	/^(?:norm_num|ring|ring_nf|linarith|nlinarith|polyrith|omega|decide|positivity|norm_num1|linear_combination|gcongr|bound|native_decide|simp_arith)\b/u;
const SEARCHERS =
	/^(?:aesop|tauto|itauto|trivial|assumption|exact\?|apply\?|grind|fun_prop|continuity|measurability)\b/u;

/** Whether every part's statement is the first's with its own form (tag) in place of the first's. */
function sameButForm(parts: Formula[], tags: string[]): boolean {
	if (tags.length !== parts.length || !tags[0]) return false;
	const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
	const at = new RegExp(`(?<![\\p{L}\\p{N}_.'])${esc(tags[0])}(?![\\p{L}\\p{N}_'])`, 'gu');
	if (!at.test(parts[0].text)) return false;
	return parts.every((p, i) => p.text === parts[0].text.replace(at, () => tags[i]));
}

/** "What is left to prove splits into two parts, each proved below:", the parts on lines of their own. */
function partsHead(n: number): Say {
	return [text(` What is left to prove splits into ${COUNTS[n] ?? n} parts, each proved below:`)];
}

/** The parts a splitting step leaves, from the headers that take them up. */
function partsSay(parts: Formula[], tags: string[] = []): Say {
	if (!parts.length) return [];
	if (parts.length > 4) {
		// many parts: the forms named, one part said, the rest by their likeness to it
		if (sameButForm(parts, tags))
			return [
				text(` One part for each of its ${parts.length} forms (`),
				...list(tags.map((t) => [code(t)])),
				text(`). In the part for `),
				code(tags[0]),
				text(', left to prove: '),
				math(parts[0]),
				text('; the others are the same with the other form in its place.')
			];
		return [
			text(` What is left to prove splits into ${parts.length} parts, each proved below: first `),
			math(parts[0]),
			text(', then '),
			math(parts[1]),
			text(', then '),
			math(parts[2]),
			text(`, and ${parts.length - 3} more.`)
		];
	}
	return [
		text(
			parts.length === 1
				? ' One part is left, proved below: '
				: ` What is left to prove splits into ${parts.length === 2 ? 'two parts' : parts.length === 3 ? 'three parts' : `${parts.length} parts`}, each proved below: `
		),
		...parts.flatMap((p, i) => [text(i === 0 ? 'first ' : ', then '), math(p)]),
		text('.')
	];
}

/** What is known where a step stands: the declaration's statement, and the facts with their statements. */
export interface StepContext {
	decl?: { type: string; skeleton?: Skeleton };
	/** The local facts known before the step, by name. */
	facts?: Map<string, Formula>;
	/**
	 * The cases of a known "or" split earlier in the proof: case tag to its place
	 * (0, 1, …), and whether the split's sentence said what is left in each.
	 */
	orCases?: Map<string, OrCase>;
	/** What was left to prove before the step and after it (the first goal), from Lean's record. */
	before?: Formula;
	after?: Formula;
	/** Every goal open after the step, in Lean's order. */
	goalsAfter?: Formula[];
	/** Lean's tags of those goals (`V1`, `succ`), where it gives them. */
	tagsAfter?: string[];
	/** The facts known after the step that were not known before it, from Lean's record. */
	added?: { name: string; type: Formula }[];
	/** The same, for each goal left after the step (a pattern with alternatives makes one each). */
	addedEach?: { name: string; type: Formula }[][];
	/**
	 * An induction on a natural number is being read (its cases are tagged `zero`
	 * and `succ`); `first`: this row is the first of its case and no header names it.
	 */
	nat?: { first: boolean };
	/** The facts known after the step, by name (its first goal). */
	known?: Map<string, Formula>;
	/** The calculation step a header begins (`_ = x := by` with lines under it). */
	calcStep?: { k: number; of: number };
	/** What Lean records of the row's term: its statement and its arguments' (the anatomy). */
	anatomy?: TermRecord;
	/** Lean's records of the terms written in the row, outermost first (`fun`, `⟨…⟩`). */
	terms?: { kind: string; a: TermRecord }[];
	/** Whether a name is one of the proof's own (a hypothesis, a fact proved above). */
	local?: (name: string) => boolean;
	/**
	 * The known facts the step's proof used (Lean's `directFVars` that are
	 * statements), in the order they stand in what is known; `unnamed`: how many
	 * more it used that have no name the reader can see.
	 */
	used?: { names: string[]; unnamed: number };
	/** Lean's record of the term a tactic step built (`left` builds `Or.inl ?_`). */
	built?: TermRecord;
	/** A part's place among the parts it is one of (Part 2 of 4). */
	partOf?: { k: number; n: number };
	/**
	 * Whether the part's name is one its split gave it, from Lean's record. False where the part
	 * only carries on the name of the goal it came from (a `rw`'s main goal, the parts after a
	 * `rsuffices` under a `by_cases`'s `neg`): such a name says nothing of this split.
	 */
	tagGiven?: boolean;
	/** What a `refine ⟨…⟩` on a "there is" puts for each object, from Lean's record, outermost first. */
	witnesses?: string[];
	/** A library fact's statement in words, as its Why line says it. */
	statementOf?: (full: string) => Say | undefined;
	/** The conditions Lean checked inside a rewrite's rule (`(by lia)`): each statement and how. */
	checks?: (rule: ChainReason) => RuleCheck[];
}

/** A condition a rewrite's rule is given: what it says, and the tactic (`checked`) or term that proves it. */
export interface RuleCheck {
	statement: Formula;
	how: string;
	checked: boolean;
}

/** Up to four facts by name; beyond that the first three and "and N more known facts". */
export function usedSay(used: { names: string[]; unnamed: number; unnamedSay?: Formula[] }): Say {
	const all = used.names.length + used.unnamed;
	if (!all) return [];
	// a few, some without a name: each by its statement
	if (all <= 4 && used.unnamedSay?.length === used.unnamed)
		return [
			text(', using '),
			...list([
				...used.names.map((n) => [code(n)]),
				...used.unnamedSay.map((f) => [math(f), text(', which is known here without a name')])
			])
		];
	const shown =
		all > 4 || used.unnamed ? used.names.slice(0, Math.min(3, used.names.length)) : used.names;
	const rest = all - shown.length;
	const items: Say[] = shown.map((n) => [code(n)]);
	if (rest)
		items.push([
			text(
				shown.length
					? `${COUNTS[rest] ?? rest} more known fact${rest === 1 ? '' : 's'}`
					: rest === 1
						? 'a known fact'
						: `${COUNTS[rest] ?? rest} known facts`
			)
		]);
	return [text(', using '), ...list(items)];
}

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
export const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
/** "First case", "Second case", …; "Case 7" past the words. */
export function caseWord(i: number): string {
	return ORDINALS[i] ? `${ORDINALS[i]} case` : `Case ${i + 1}`;
}

/**
 * The fact a destructuring step splits, when it is a known "or": its name and
 * its alternatives. `rcases h with h₁ | h₂`, `cases h with`, `obtain h₁ | h₂ := h`.
 */
export function orSplit(
	lean: string,
	facts?: Map<string, Formula>,
	terms?: StepContext['terms']
): { name: string; n: number; by?: string; alts?: string[] } | null {
	const t = lean.trim();
	const m =
		/^(?:rcases|cases'?|obtain\s.*?:=)\s*(\S+)/u.exec(t) ?? /^obtain\b[^:]*:=\s*(\S+)/u.exec(t);
	const name = m?.[1];
	const f = name ? facts?.get(name) : undefined;
	if (name && f) {
		const alts = splitTop(f.text, ' ∨ ').map((x) => x.trim());
		return alts.length >= 2 ? { name, n: alts.length, alts } : null;
	}
	// a library fact used for some objects, whose statement is an "or": Lean records its type
	const w =
		/^(?:rcases|cases'?)\s+(.+?)\s+with\b/u.exec(t)?.[1] ??
		/^obtain\b[^:]*:=\s*(.+)$/u.exec(t)?.[1];
	const app = w ? splitApp(w) : null;
	const rec = w
		? terms?.find((x) => x.a.text === w.trim() || x.kind === 'Lean.Parser.Term.app')?.a
		: undefined;
	if (!app || !rec?.prop || /[()]/u.test(app.head)) return null;
	const alts = splitTop(rec.prop, ' ∨ ').map((x) => x.trim());
	return alts.length >= 2 ? { name: w!.trim(), n: alts.length, by: app.head, alts } : null;
}

/**
 * A goal in words where it is a part of the declaration's statement (the same
 * reader as the theorem's sentence), else as Lean prints it.
 */
export function goalWords(f: Formula, decl?: StepContext['decl']): Say {
	// the chapter explains `False` once; the reading says what it means here
	if (f.text.trim() === 'False') return [text(S.aContradiction)];
	if (decl?.skeleton) {
		const cps = Array.from(decl.type);
		const find = (sk: Skeleton): Skeleton | null => {
			const r = (sk as { range?: [number, number] }).range;
			if (r && cps.slice(r[0], r[1]).join('') === f.text) return sk;
			const kids =
				sk.k === 'forall' || sk.k === 'exists'
					? [sk.body]
					: sk.k === 'implies'
						? [...sk.premises, sk.body]
						: sk.k === 'not'
							? [sk.arg]
							: sk.k === 'leaf'
								? []
								: sk.args;
			for (const k of kids) {
				const x = find(k);
				if (x) return x;
			}
			return null;
		};
		const sk = find(decl.skeleton);
		if (sk) return propWords(sk, decl.type);
	}
	return prop(f);
}

/** What is left, on a line of its own ("Known here"): the goal in words, begun as a sentence. */
export function goalLine(f: Formula, decl?: StepContext['decl']): Say {
	return capital(goalWords(f, decl));
}

/**
 * The closing `⟨p, np, pp⟩` of a "there is … such that": "Take p. Then n ≤ p,
 * which is np, and p is prime, which is pp. This is what was to be proved."
 */
/** A case of a known "or": its place, whether the split said what is left, the fact it knows. */
export interface OrCase {
	at: number;
	/** The step that made the cases, in Lean's record. */
	by?: number;
	said: boolean;
	/** The fact the case knows, when the split names it and its statement is Lean's record. */
	knows?: { name: string; type: string; not?: string };
}

/** "First case. h: 511 < n." */
export function orCaseLead(oc: OrCase): { lead: Say; knows: Say } {
	return {
		lead: [text(`${caseWord(oc.at)}.`)],
		knows: !oc.knows
			? []
			: oc.knows.not
				? // "Second case. h: P does not hold." (a `by_cases`, which split on P)
					[text(' '), code(oc.knows.name), text(': '), math(oc.knows.not), text(' does not hold.')]
				: [text(' '), ...fact(`${oc.knows.name} : ${oc.knows.type}`), text('.')]
	};
}

/** What Lean records of a term: its statement, its arguments', a `fun`'s binders. */
export interface TermRecord {
	prop?: string;
	head?: string;
	text?: string;
	args: { text?: string; prop?: string }[];
	binders?: { name: string; type: string; isProof: boolean }[];
}

/** "a; b; and c" when the items are many (their own commas would blur them), else "a, b and c". */
function listSemi(items: Say[]): Say {
	if (items.length === 2) return [...items[0], text(', and '), ...items[1]];
	if (items.length < 2) return list(items);
	const out: Say = [];
	items.forEach((it, i) => {
		if (i) out.push(text(i === items.length - 1 ? '; and ' : '; '));
		out.push(...it);
	});
	return out;
}

/** How a part of `⟨…⟩` is proved, after its statement: ", which is h", ", by F", "…, which Lean checks …". */
function partReason(t: string, ctx: StepContext): Say {
	const x = t.trim();
	if (ctx.local?.(x)) return [text(', which is '), code(x)];
	const pm = /^(.+)\.(1|2|left|right)$/u.exec(x);
	if (
		pm &&
		ctx.local?.(pm[1]) &&
		ctx.facts?.get(pm[1]) &&
		splitTop(ctx.facts.get(pm[1])!.text, ' ∧ ').length >= 2
	)
		return [
			text(`, which is the ${pm[2] === '1' || pm[2] === 'left' ? 'first' : 'second'} part of `),
			code(pm[1])
		];
	// a fact named alone: "which is prime_two"
	if (/^[\p{L}_][\p{L}\p{N}_'!?.₀-₉]*$/u.test(x)) return [text(', which is '), code(x)];
	const by = /^by\s+([\s\S]+)$/u.exec(x);
	if (by) {
		const tac = by[1].trim();
		const word = /^[\w?!]+/u.exec(tac)?.[0] ?? tac;
		const how = SIMPLIFIERS.test(tac)
			? 'by simplifying'
			: CALCULATORS.test(tac)
				? 'by calculation'
				: SEARCHERS.test(tac)
					? 'by searching for a proof'
					: null;
		return how
			? [text(`, which Lean checks ${how} (`), code(word), text(')')]
			: [text(', by '), code(x)];
	}
	const app = splitApp(x);
	if (app && !/[()⟨⟩]/u.test(app.head)) {
		// the proof's own facts it is handed: "x ∈ t, by `h` from `xs`"
		const given = app.args.filter(
			(a) => ctx.local?.(a) && (ctx.facts?.has(a) || ctx.known?.has(a))
		);
		return [
			text(', by '),
			code(app.head),
			...(given.length ? [text(' from '), ...list(given.map((g) => [code(g)]))] : [])
		];
	}
	return [text(', by '), code(x)];
}

/**
 * A proof put together from its parts, `⟨…⟩`: each part's statement (from Lean's
 * record of the term, or the "and" it proves), then how the part is proved. For
 * a "there is", the first part is the object taken. Null when the record does not
 * say what each part proves.
 */
function ctorSay(lean: string, ctx: StepContext): StepSay | null {
	const t = lean.replace(/^exact\s+/u, '').trim();
	if (!t.startsWith('⟨') || !t.endsWith('⟩')) return null;
	const parts = splitTop(t.slice(1, -1), ',').map((x) => x.trim());
	if (parts.length < 2) return null;
	const a =
		ctx.terms?.find(
			(x) => x.kind === 'Lean.Parser.Term.anonymousCtor' && x.a.text?.startsWith('Exists.intro')
		)?.a ??
		ctx.anatomy ??
		ctx.terms?.find((x) => x.kind === 'Lean.Parser.Term.anonymousCtor')?.a;
	const and = (s: string, n: number) => {
		const xs = splitTop(s, ' ∧ ').map((x) => x.trim());
		return xs.length >= n ? [...xs.slice(0, n - 1), xs.slice(n - 1).join(' ∧ ')] : null;
	};
	const each = (states: string[], from: number) =>
		listSemi(states.map((s, i) => [...prop(s), ...partReason(parts[i + from], ctx)]));
	// the reason: each part's own, without its statement ("`np`", "by `f` from `h`")
	const reasons = (from: number): Say[] =>
		parts.slice(from).map((p) => {
			const [first, ...rest] = partReason(p, ctx);
			const head = first?.t === 'text' ? first.s.replace(/^, (?:which is )?/u, '') : '';
			return [...(head ? [text(head)] : []), ...rest];
		});
	const plain = (rs: Say[]) => rs.every((r) => r.length === 1 && r[0].t === 'code');
	if (a?.text?.startsWith('Exists.intro')) {
		const proof = a.args[a.args.length - 1]?.prop;
		const states = proof ? and(proof, parts.length - 1) : null;
		if (!states) return null;
		return {
			kind: 'conclusion',
			lead: [text('Conclusion.')],
			say: [
				text(' Take '),
				math(parts[0]),
				text('. Then '),
				...each(states, 1),
				text('. This is what was to be proved.')
			],
			reason: [
				math(parts[0]),
				text(plain(reasons(1)) ? ', with ' : ', and then '),
				...(plain(reasons(1)) ? list(reasons(1)) : listSemi(reasons(1))),
				text('.')
			],
			saidGoal: true,
			saidUsing: true
		};
	}
	const goal = a?.prop ?? ctx.before?.text;
	const states = goal ? and(goal, parts.length) : null;
	if (!states) return null;
	return {
		kind: 'conclusion',
		lead: [text('Conclusion.')],
		say: [
			text(parts.length === 2 ? ' Both parts: ' : ' Each part: '),
			...each(states, 0),
			text('.')
		],
		reason: [
			text(parts.length === 2 ? 'Both parts: ' : 'Each part: '),
			...(plain(reasons(0)) ? list(reasons(0)) : listSemi(reasons(0))),
			text('.')
		],
		saidGoal: true,
		saidUsing: true
	};
}

/**
 * A proof written `fun h => …`: a rule that takes what the binders name and
 * gives a proof. "Suppose h2: n < 2." (or "Take any p." for an object), then the
 * body read as a proof. The binders' statements are Lean's record of the `fun`.
 */
function funSay(lean: string, ctx: StepContext): StepSay | null {
	const t = lean.replace(/^exact\s+/u, '').trim();
	const m = /^(?:fun|λ)\s+([^=↦]*?)\s*(?:=>|↦)\s*([\s\S]+)$/u.exec(t);
	const rec = ctx.terms?.find((x) => x.kind === 'Lean.Parser.Term.fun')?.a;
	if (!m || !rec?.binders) return null;
	const written = m[1].split(/\s+/u).filter(Boolean);
	if (written.length !== rec.binders.length || written.some((w) => /[()⟨⟩:]/u.test(w))) return null;
	const objects = rec.binders.flatMap((b, i) =>
		b.isProof
			? []
			: [TYPE_WORDS[b.type.trim()] ? objectsOf([written[i]], b.type) : [math(written[i])]]
	);
	const facts = rec.binders.flatMap((b, i) =>
		b.isProof
			? [written[i] === '_' ? prop(b.type) : [code(written[i]), text(': '), ...prop(b.type)]]
			: []
	);
	const say: Say = [];
	if (objects.length) say.push(text(' Take any '), ...list(objects), text('.'));
	if (facts.length) say.push(text(' Suppose '), ...listSemi(facts), text('.'));
	const body = m[2].trim();
	const inner = body.startsWith('⟨') ? ctorSay(body, ctx) : null;
	const app = inner ? null : links(body);
	let reason: Say | null | 'say' | undefined;
	if (inner) {
		say.push(...inner.say);
		reason = inner.reason;
	} else if (app && !/[()]/u.test(app[0].head)) {
		say.push(text(' Then this is '), ...linkSay(app[0], undefined, false), text('.'));
		reason = [text('This is '), ...linkSay(app[0], undefined, false), text('.')];
	} else {
		say.push(text(' Then this is '), code(body), text('.'));
		reason = [text('This is '), code(body), text('.')];
	}
	return {
		kind: 'conclusion',
		lead: [text('Conclusion.')],
		say,
		reason,
		saidGoal: true,
		saidUsing: true
	};
}

function takeSay(witnesses: string[], parts: { name: string; type: Formula }[]): Say {
	const out: Say = [text(' Take '), ...list(witnesses.map((w) => [math(w)])), text('. Then ')];
	parts.forEach((p, i) => {
		if (i) out.push(text(i === parts.length - 1 ? ', and ' : ', '));
		out.push(...prop(p.type), text(', which is '), code(p.name));
	});
	out.push(text('. This is what was to be proved.'));
	return out;
}

/** A phrase without the comma it ends with (`f`, used for x,), to end a sentence of its own. */
function withoutComma(say: Say): Say {
	const last = say.at(-1);
	if (last?.t !== 'text' || !/,\s*$/u.test(last.s)) return say;
	const s = last.s.replace(/,\s*$/u, '');
	return [...say.slice(0, -1), ...(s ? [text(s)] : [])];
}

/** Words that went on after a step's word, as a sentence of their own: "on `n`." → "On `n`." */
export function alone(say: Say): Say {
	const out = say.map((p) => ({ ...p }));
	while (out[0]?.t === 'text' && !out[0].s.trim()) out.shift();
	const first = out[0];
	if (first?.t === 'text') {
		const s = first.s.trimStart();
		first.s = s[0].toUpperCase() + s.slice(1);
	}
	return out;
}

/** A witness and the facts given with it, as a reason: "p, with `np` and `pp`." */
function witnessWith(witnesses: string[], facts: string[]): Say | null {
	if (!witnesses.length) return null;
	return [
		...list(witnesses.map((w) => [math(w)])),
		...(facts.length ? [text(', with '), ...list(facts.map((f) => [code(f)]))] : []),
		text('.')
	];
}

/** The parts Lean names by what they are: the two directions of an “if and only if”, the two sides of an “and”. */
const KNOWN_PARTS: Record<string, string> = {
	mp: 'First direction, left to right.',
	mpr: 'Second direction, right to left.',
	left: 'First part.',
	right: 'Second part.'
};

/** The lead of a part that has no header of its own: by Lean's name for it where that says what it is, else its place. */
export function partLead(tag: string | undefined, k: number, n: number): Say {
	const last = tag?.split('.').pop() ?? '';
	return [text(KNOWN_PARTS[last] ?? `Part ${k} of ${n}.`)];
}

/**
 * The alternatives of an "or" a step takes apart, each with the facts Lean's record gives its goal:
 * "either `xs`: x ∈ s and `nxt`: x ∉ t, or `xt`: x ∈ t". Undefined unless every one has a fact to say.
 */
export function eitherSay(each?: { name: string; type: Formula }[][]): Say | undefined {
	if (!each || each.length < 2) return undefined;
	// (a fact Lean gives no name a proof can use is not one to tell the cases apart by)
	const facts = each.map((fs) => shownFacts(fs).filter((f) => !MADE.test(f.name)));
	if (facts.some((fs) => !fs.length)) return undefined;
	return facts.flatMap((fs, i) => [
		text(i === 0 ? 'either ' : ', or '),
		...list(fs.map((l) => (l.name ? fact(`${l.name} : ${l.type.text}`) : prop(l.type))))
	]);
}

/** The arguments written after a name, at the top level: `q (n + 1) h` gives q, n + 1 and h. */
function argsOf(s: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let cur = '';
	for (const ch of s.trim()) {
		if ('([{⟨'.includes(ch)) depth++;
		else if (')]}⟩'.includes(ch)) depth--;
		if (/\s/u.test(ch) && depth === 0) {
			if (cur) out.push(cur);
			cur = '';
		} else cur += ch;
	}
	if (cur) out.push(cur);
	return out.map((a) => (/^\(.*\)$/u.test(a) ? a.slice(1, -1) : a));
}

/** A proof after `by` written whole on the line of the `by` (`… := by rw [sumTo]; ring`). */
function onItsLine(r: Row): boolean {
	const line = r.range?.[0];
	const all = (x: Row): Row[] => [x, ...x.children.flatMap(all)];
	return (
		line != null &&
		r.children.length > 0 &&
		r.children.flatMap(all).every((x) => x.range?.[0] === line)
	);
}

/** The reading of one step, from what the model knows of it. */
export function stepSay(r: Row, parts: Formula[] = [], ctx: StepContext = {}): StepSay {
	const e = exprs(r);
	const lean = r.lean.trim();
	const tag = r.tag;

	// the header of a part: `·` or a case of `cases … with`
	if (r.role === 'header' || r.role === 'side') {
		const label = r.label ? goalWords(r.label, ctx.decl) : [];
		if (r.role === 'side')
			return {
				kind: 'part',
				lead: [text('A proof inside the line.')],
				say: label.length ? end([text(' It proves '), ...label]) : [],
				reason: null,
				saidGoal: true
			};
		// a step of a calculation whose reason is a proof of several lines
		if (ctx.calcStep && r.tag === 'by')
			return {
				kind: 'calculation',
				lead: [text(`Step ${ctx.calcStep.k} of ${ctx.calcStep.of}.`)],
				say: [
					...(r.label ? [text(' '), math(r.label), text('.')] : []),
					text(` ${onItsLine(r) ? S.reasonAfter : S.reasonBelow}`)
				],
				reason: [text(onItsLine(r) ? S.reasonAfter : S.reasonBelow)],
				saidGoal: true
			};
		// (a name the part only carries on from the goal it came from names nothing here)
		const raw = r.caseTag ?? r.arm;
		const name = ctx.tagGiven === false ? undefined : raw;
		// the two cases of an induction on a natural number
		if (ctx.nat && (name === 'zero' || name === 'succ')) {
			if (name === 'zero')
				return {
					kind: 'part',
					lead: [text(`${S.caseZero}.`)],
					say: label.length ? [text(' Left to prove: '), ...label, text('.')] : [],
					reason: null,
					saidGoal: true
				};
			const [, k, ih] = /^\|?\s*succ\s+(\S+)\s+(\S+)/u.exec(lean) ?? [];
			const ihType = ih ? ctx.known?.get(ih) : undefined;
			return {
				kind: 'part',
				lead: [text(k ? `Step from ${k} to ${k} + 1.` : `${S.stepNext}.`)],
				say: [
					...(k && ih && ihType
						? [
								text(' We know '),
								math(k),
								text(' and '),
								code(ih),
								text(': '),
								...prop(ihType),
								text(` (${S.inductionHypothesis}).`)
							]
						: []),
					...(label.length ? [text(' Left to prove: '), ...label, text('.')] : [])
				],
				reason: null,
				saidGoal: true,
				saidAdded: true
			};
		}
		// a case of a known "or": its place, then what it knows
		const oc = name != null ? ctx.orCases?.get(name) : undefined;
		if (oc) {
			const added = r.lines.filter((l) => l.isProp);
			return {
				kind: 'part',
				lead: [text(`${caseWord(oc.at)}.`)],
				say: [
					...(added.length && !oc.knows?.not
						? [text(' '), ...list(added.map((l) => fact(`${l.name} : ${l.type.text}`))), text('.')]
						: orCaseLead(oc).knows),
					...(!oc.said && label.length ? [text(' Left to prove: '), ...label, text('.')] : [])
				],
				reason: null,
				saidGoal: true,
				saidAdded: true
			};
		}
		const known = KNOWN_PARTS;
		// a tag Lean made (`succ.true.true`, `«2»`) is said only where it stands in the Lean on the row
		const last = name?.split('.').pop() ?? '';
		// (a reader that does not count the parts, `partOf` unset, names them by the tag as before;
		// a name written in the Lean, `case h =>`, is said as written)
		const rawLast = raw?.split('.').pop() ?? '';
		const written =
			!!raw &&
			(!ctx.partOf
				? !!name
				: /^(?:case|next|\|)\s/u.test(lean.trim()) &&
					lean.includes(rawLast.replace(/^«(.*)»$/u, '$1')));
		const counted =
			ctx.partOf && ctx.partOf.n > 1 ? `Part ${ctx.partOf.k} of ${ctx.partOf.n}.` : null;
		const lead =
			name && known[last]
				? [text(known[last])]
				: raw && written
					? [text('Case '), code(raw), text('.')]
					: counted
						? [text(counted)]
						: null;
		// (a block Lean's record shows is no part of a split, a `repeat` or a `first`, is read as
		// the step it is; no lead is made up for it)
		if (lead)
			return {
				kind: 'part',
				lead,
				say: label.length ? end([text(' Left to prove in this part: '), ...label]) : [],
				reason: null,
				saidGoal: true
			};
		// a `·` on a goal that is no part of a split (`use xs` filled one half of an "and"; the
		// bullet proves the other): what it proves, and no part is named
		if (tag === '·' && label.length)
			return {
				kind: 'step',
				lead: [text('Left to prove')],
				say: end([text(' here: '), ...label]),
				reason: null,
				saidGoal: true
			};
	}

	if (/^(?:exact\s+)?rfl$/u.test(lean) || /^(?:by\s+)?rfl$/u.test(lean))
		return {
			kind: 'checks',
			lead: [text('Lean checks')],
			say: [text(' this by working out both sides: they are the same ('), code('rfl'), text(').')],
			reason: [text('By working out both sides: they are the same ('), code('rfl'), text(').')],
			saidGoal: true
		};

	const more = tacticSay(r, lean, ctx);
	if (more) return more;

	// `left` / `right` on an "or": one side is enough
	const side = /^(left|right)$/u.exec(lean)?.[1];
	if (side && ctx.before && splitTop(ctx.before.text, ' ∨ ').length >= 2)
		return {
			kind: 'side',
			lead: [text(side === 'left' ? 'Left side.' : 'Right side.')],
			say: [
				text(` It is enough to prove the ${side} side of the “or”`),
				...(ctx.after ? [text(': '), ...goalWords(ctx.after, ctx.decl), text('.')] : [text('.')])
			],
			reason: [text(`The ${side} side of the “or” is enough.`)],
			saidGoal: true
		};

	if (r.move === 'sorry' || /^sorry\b/u.test(lean))
		return {
			kind: 'unproved',
			lead: [text('Not proved.')],
			say: [text(' '), text(S.unproved)],
			reason: [text(S.unproved)]
		};

	if (/^by_contra/u.test(tag) || /^by_contra/u.test(lean)) {
		const added = r.lines[0] ?? ctx.added?.[0];
		return {
			kind: 'opposite',
			lead: [text(added ? 'Suppose the opposite,' : 'Suppose the opposite.')],
			say: [
				...(added ? end([text(' '), ...fact(`${added.name} : ${added.type.text}`)]) : []),
				...(ctx.after
					? [text(' Left to prove: '), ...goalWords(ctx.after, ctx.decl), text('.')]
					: [])
			],
			reason: null,
			saidAdded: true,
			saidGoal: !!ctx.after
		};
	}

	if (lean === 'contradiction') {
		const two = r.using.length === 2 ? r.using : null;
		return {
			kind: 'contradiction',
			lead: [text('Contradiction.')],
			say: two
				? [
						text(' '),
						code(two[0]),
						text(' and '),
						code(two[1]),
						text(' cannot both be true, so nothing is left to prove.')
					]
				: [text(' Two of the known facts cannot both be true, so nothing is left to prove.')],
			reason: two
				? [code(two[0]), text(' and '), code(two[1]), text(' cannot both be true.')]
				: [text('Two of the known facts cannot both be true.')],
			saidGoal: true,
			saidUsing: !!two
		};
	}

	if (tag === 'suffices' || /^suffices\b/u.test(lean)) {
		// what is now left to prove is the statement it names (Lean's record of the state after it)
		const f = e[0] ? nameAndType(e[0].text) : null;
		// the name the proof after `by` knows it by: written (`suffices exc : P by`) or `this`
		const name = /^suffices\s+([^\s:(⟨]+)\s*:/u.exec(lean)?.[1];
		const after = /^suffices\s[\s\S]*\sby\b/u.test(lean);
		return {
			kind: 'enough',
			lead: [text('It is enough')],
			say: [
				text(' to prove '),
				...(name && after ? [code(name), text(': ')] : []),
				ctx.after ? math(ctx.after) : math(f ? f[1] : (r.label ?? { text: '' })),
				text('.'),
				...(after
					? name
						? [text(' The lines after “by” show why it is enough.')]
						: [
								text(' The lines after “by” show why it is enough; they call it '),
								code('this'),
								text('.')
							]
					: [])
			],
			reason: after ? [text('The lines after “by” show why it is enough.')] : null,
			saidGoal: !!ctx.after
		};
	}

	if (r.calc) {
		const n = r.calc.links;
		return {
			kind: 'calculation',
			lead: [text('Calculation.')],
			say: end([
				text(
					` In ${n === 1 ? 'one step' : `${n} steps`}, each written on its own line below, this proves `
				),
				math(r.calc.proves)
			]),
			reason: [
				text(`In ${n === 1 ? 'one step' : `${n} steps`}, each written on its own line below.`)
			]
		};
	}
	if (r.link) {
		const l = r.link;
		// the step's whole statement (Lean's, the blank filled in), then its reason
		const say: Say = [text(' '), math(l.relation), text('.')];
		let why: Say | null = null;
		let lines: Say[] | undefined;
		let linesSay: StepSay['linesSay'];
		const at = splitTop(lean, ' := ');
		const reason = at.length > 1 ? at.slice(1).join(' := ').trim() : '';
		if (reason && ctx.local?.(reason)) {
			say.push(text(' This is '), code(reason), text('.'));
			why = [text('This is '), code(reason), text('.')];
		} else if (r.origin === 'tactic' || /^by\b/u.test(reason)) {
			// a proof of its own: its sentence, after the step
			const body = reason.replace(/^by\s+/u, '') || lean;
			const inner = stepSay({ ...r, link: undefined, lean: body }, parts, ctx);
			const [first, ...rest] = inner.lead;
			if (first?.t === 'text') {
				const w = /^Lean\b/u.test(first.s) ? first.s : first.s[0].toLowerCase() + first.s.slice(1);
				say.push(text(` ${S.itsReason} ${w}`), ...rest, ...inner.say);
				why =
					inner.reason !== undefined && inner.reason !== 'say'
						? inner.reason
						: [text(`${S.itsReason} ${w}`), ...rest, ...inner.say];
				lines = inner.lines;
				linesSay = inner.linesSay;
			}
		} else if (reason) {
			// a fact applied: "This is Nat.lt_add_one, used for c."
			const ls = links(reason);
			if (ls?.length === 1) {
				say.push(text(' This is '), ...linkSay(ls[0], undefined, false), text('.'));
				why = [text('This is '), ...linkSay(ls[0], undefined, false), text('.')];
			}
		}
		return {
			kind: 'calculation',
			lead: [text(`Step ${l.k} of ${l.of}.`)],
			say,
			reason: why,
			lines,
			linesSay,
			saidGoal: true
		};
	}

	if (r.closes && /^(?:exact\s+)?⟨/u.test(lean)) {
		const c = ctorSay(lean, ctx);
		if (c) return c;
	}
	if (r.closes && /^(?:exact\s+)?(?:fun|λ)\s/u.test(lean)) {
		const c = funSay(lean, ctx);
		if (c) return c;
	}

	// `specialize h x`: a known "for every" (or "if … then") used for x, in place
	const spec = /^specialize\s+([^\s(]+)\s+([\s\S]+)$/u.exec(lean);
	if (spec)
		return {
			kind: 'step',
			lead: [text('Use')],
			say: [
				text(' '),
				code(spec[1]),
				text(' for '),
				...list(argsOf(spec[2]).map((a) => [math({ text: a })])),
				text('.')
			],
			reason: null
		};

	switch (r.move) {
		case 'define': {
			const f = e[0];
			const parts = f ? splitTop(f.text, ' := ') : [];
			// a value Lean prints with a proof left out at its head (`⋯.coeffs`): as written instead
			const written = /^(?:set|let|obtain|pose)\s+([\s\S]*?)\s*:=\s*([\s\S]+)$/u.exec(lean.trim());
			if (parts.length >= 2 && /^⋯/u.test(parts.slice(1).join(' := ').trim()) && written)
				return {
					kind: 'define',
					lead: [text('Define')],
					say: end([
						text(' '),
						math(parts[0]),
						text(' to be '),
						code(written[2].replace(/\s+with\s+\S+$/u, '').trim())
					]),
					reason: null
				};
			if (parts.length >= 2)
				return {
					kind: 'define',
					lead: [text('Define')],
					say: end([
						text(' '),
						math(parts[0]),
						text(' to be '),
						...valueSay(parts.slice(1).join(' := '))
					]),
					reason: null
				};
			return {
				kind: 'define',
				lead: [text('Define')],
				say: f ? end([text(' '), math(f)]) : [],
				reason: null
			};
		}
		case 'known':
		case 'claim': {
			const kind: ReadKind = r.move === 'known' ? 'fact' : 'claim';
			const f = e[0] ?? r.label;
			const nt = f ? nameAndType(f.text) : null;
			// `have h : T` with no `:=`: Lean makes T the next thing to prove, and `h` the fact after it
			// (`have : T` names the fact `this`)
			const open = /^have\s+(?:([^\s:⟨(]+)\s*)?:(?!=)/u.exec(lean);
			const opened = open ? (open[1] ?? 'this') : '';
			const claimed =
				open && !/:=/u.test(lean)
					? (r.lines.find((l) => l.name === opened)?.type ??
						ctx.added?.find((l) => l.name === opened)?.type ??
						ctx.goalsAfter?.[0])
					: undefined;
			// (Lean asks for its proof first, then the proof goes on with it)
			if ((!nt || !open?.[1]) && open && claimed)
				return {
					kind: 'claim',
					lead: [text(`${KIND_WORDS.claim} `), code(opened), text('.')],
					say: [text(' '), ...capital(prop(claimed)), text(`. ${S.claimFirst}`)],
					reason: [text(S.claimFirst)],
					saidGoal: true
				};
			if (!nt)
				return {
					kind,
					lead: [text(`${KIND_WORDS[kind]}.`)],
					say: f ? end([text(' '), math(f)]) : [],
					reason: null
				};
			// a fact stated without a name is `this` to Lean: named so, as every other fact
			// (the page says once why, where the first one stands)
			return {
				kind,
				lead: [text(`${KIND_WORDS[kind]} `), code(nt[0]), text('.')],
				say: end([text(' '), ...prop(nt[1])]),
				reason: null
			};
		}
		case 'take': {
			const from = r.phrase.findIndex((s) => s.k === 'word' && /^from$/iu.test(s.s));
			const objects = e.filter(
				(x) =>
					from < 0 || r.phrase.indexOf(r.phrase.find((s) => s.k === 'expr' && s.f === x)!) < from
			);
			if (from >= 0 || tag === 'obtain' || tag === 'rcases' || r.opens) {
				let source: Say | null = null;
				const written = codes(r)[0] ?? names(r)[0] ?? r.using[0];
				// `rcases cs (ε / 2) ε2pos with …`: the fact, what it is taken at, and the facts it is handed
				const applied = /^(?:rcases|obtain\b[^:=]*:=)\s*(.+?)(?:\s+with\b[\s\S]*)?$/u.exec(
					lean.trim()
				)?.[1];
				const app = applied ? splitApp(applied) : null;
				// (a fact known before the step or after it: the board before a step may be another branch's)
				const isFact = (a: string) => !!(ctx.facts?.has(a) || ctx.known?.has(a));
				const plain = (a: string) => /^[^⟨]/u.test(a) && !/^\(\s*by\b/u.test(a) && a !== '_';
				if (
					app &&
					app.args.length &&
					!app.proj &&
					isFact(app.head) &&
					app.args.every((a) => a === '_' || plain(a))
				) {
					const facts = app.args.filter(isFact);
					const objects = app.args.filter((a) => plain(a) && !isFact(a));
					source = [
						code(app.head),
						...(objects.length ? [text(', for '), ...list(objects.map((a) => [math(a)]))] : []),
						...(facts.length
							? [
									text(objects.length ? ' and with ' : ', with '),
									...list(facts.map((a) => [code(a)]))
								]
							: []),
						text(',')
					];
				} else if (written) source = [code(written)];
				else {
					// `obtain ⟨…⟩ := fact args`: the fact, and what it is used for
					const term =
						/:=\s*([\s\S]+)$/u.exec(lean.trim())?.[1] ??
						/^rcases\s+(.+?)\s+with\b/u.exec(lean.trim())?.[1];
					const app = term ? splitApp(term) : null;
					if (app && /^[\p{L}_][\p{L}\p{N}_'!?.₀-₉]*$/u.test(app.head) && !KEYWORDS.has(app.head))
						source = [
							code(app.head),
							...(app.args.length
								? [text(', used for '), ...list(app.args.map((a) => [math(a)])), text(',')]
								: [])
						];
				}
				const proves = r.phrase.findIndex((s) => s.k === 'word' && /which proves/iu.test(s.s));
				const what =
					proves >= 0 ? r.phrase.slice(proves + 1).find((s) => s.k === 'expr') : undefined;
				// "a natural number p", with its facts after "with"
				const things = objects.map((o) => {
					const nt = nameAndType(o.text);
					return nt && !/\s/u.test(nt[0].trim()) && TYPE_WORDS[nt[1].trim()]
						? [text(article(nt[1])), ...object(o.text)]
						: object(o.text);
				});
				const facts = shownFacts(r.lines).map((l) => fact(`${l.name} : ${l.type.text}`));
				const got =
					things.length && facts.length
						? [...list(things), text(', with '), ...list(facts)]
						: list([...things, ...facts]);
				// `let ⟨s, hs⟩ := show P by …`: a claim, proved on the lines below, then taken apart
				if (written && /^show\s/u.test(written) && what && what.k === 'expr')
					return {
						kind: 'claim',
						lead: [text(`${KIND_WORDS.claim}.`)],
						say: [
							text(' '),
							...capital(prop(what.f)),
							text('. It is proved on the lines below. From it we get '),
							...got,
							text('.')
						],
						reason: [text('It is proved on the lines below, then taken apart.')],
						saidAdded: true
					};
				return {
					kind: 'from',
					lead: [text('From')],
					say: [
						text(' '),
						...(source ?? [text('what we know')]),
						...(what && what.k === 'expr' ? [text(', which says '), math(what.f), text(',')] : []),
						text(' we get '),
						...(things.length && facts.length
							? [...list(things), text(', with '), ...list(facts)]
							: list([...things, ...facts])),
						text('.')
					],
					reason: end([
						text('From '),
						...withoutComma(source ?? [text('what we know')]),
						...(what && what.k === 'expr' ? [text(', which says '), math(what.f)] : [])
					]),
					saidAdded: true
				};
			}
			// `rintro ⟨x, xs | xt⟩`: one goal for each alternative, each with its own facts
			const each = (ctx.addedEach ?? []).map((fs) =>
				fs.filter((f) => !objects.some((o) => nameAndType(o.text)?.[0].trim() === f.name))
			);
			if (/\|/u.test(lean) && each.length > 1 && each.every((fs) => shownFacts(fs).length))
				return {
					kind: 'take',
					lead: [text('Take')],
					say: [
						...(objects.length
							? [text(' any '), ...list(objects.map((o) => object(o.text))), text('.')]
							: []),
						text(` There are ${COUNTS[each.length] ?? each.length} cases, each proved below: `),
						...each.flatMap((fs, i) => [
							text(
								i === 0
									? 'in the first, '
									: i < each.length - 1
										? '; in the next, '
										: each.length === 2
											? '; in the second, '
											: '; in the last, '
							),
							...list(shownFacts(fs).map((l) => fact(`${l.name} : ${l.type.text}`)))
						]),
						text('.')
					],
					reason: [
						text(
							`There are ${COUNTS[each.length] ?? each.length} cases, each proved below, each with its own facts.`
						)
					],
					saidAdded: true
				};
			return {
				kind: 'take',
				lead: [text('Take')],
				say: [
					text(' any '),
					...list(objects.map((o) => object(o.text))),
					...(shownFacts(r.lines).length
						? [
								text(', with '),
								...list(shownFacts(r.lines).map((l) => fact(`${l.name} : ${l.type.text}`)))
							]
						: []),
					text('.')
				],
				reason: null,
				saidAdded: true
			};
		}
		case 'suppose': {
			// `rintro (⟨xs, nxt⟩ | xt)`: an "or" assumed; its alternatives, each with the facts Lean's
			// record gives its goal
			const either = /\|/u.test(lean) ? eitherSay(ctx.addedEach) : undefined;
			if (either && /^rintro\b/u.test(lean))
				return {
					kind: 'suppose',
					lead: [text('Suppose')],
					say: [
						text(
							` one of ${COUNTS[ctx.addedEach!.length] ?? ctx.addedEach!.length} things, so there are ${COUNTS[ctx.addedEach!.length] ?? ctx.addedEach!.length} cases, each proved below: `
						),
						...either,
						text('.')
					],
					reason: null,
					saidAdded: true
				};
			const said = e.length
				? e.map((x) => fact(x))
				: shownFacts(r.lines).map((l) => fact(`${l.name} : ${l.type.text}`));
			return {
				kind: 'suppose',
				lead: [text('Suppose')],
				say: said.length ? end([text(' '), ...list(said)]) : [],
				reason: null,
				saidAdded: !!said.length
			};
		}
		case 'choose': {
			const say: Say = [text(' '), ...list(e.map((x) => [math(x)])), text('.')];
			if (r.closes && r.label) {
				// a witness and the local facts about it: said from the parts
				const told = r.using.map((u) => ({ name: u, type: ctx.facts?.get(u) }));
				if (
					r.flags.includes('witness') &&
					e.length &&
					told.length &&
					told.every((t) => t.type) &&
					lean === `⟨${[...e.map((x) => x.text), ...r.using].join(', ')}⟩`
				)
					return {
						kind: 'conclusion',
						lead: [text('Conclusion.')],
						say: takeSay(
							e.map((x) => x.text),
							told as { name: string; type: Formula }[]
						),
						reason: witnessWith(
							e.map((x) => x.text),
							r.using
						),
						saidGoal: true,
						saidUsing: true
					};
				const using = r.using.length
					? [text(' With '), ...list(r.using.map((u) => [code(u)])), text(', this')]
					: [text(' This')];
				say.push(
					...using,
					text(' proves that '),
					...goalWords(r.label, ctx.decl),
					text(', which was to be proved.')
				);
				return {
					kind: 'conclusion',
					lead: [text('Choose')],
					say,
					reason: witnessWith(
						e.map((x) => x.text),
						r.using
					),
					saidGoal: true,
					saidUsing: true
				};
			}
			if (r.after.length) {
				say.push(
					text(' Left to prove: '),
					...list(r.after.map((a) => goalWords(a, ctx.decl))),
					text('.')
				);
			}
			return {
				kind: 'choose',
				lead: [text('Choose')],
				say,
				reason: witnessWith(
					e.map((x) => x.text),
					[]
				),
				saidGoal: true
			};
		}
		case 'rewrite': {
			if (r.chains?.length) return rewriteSay(r, ctx);
			const rules = r.hints.length ? list(r.hints.map((h) => ruleWords(h))) : [code(lean)];
			const say: Say = [text(' with '), ...rules, text('.')];
			if (r.closes) say.push(text(' After this, what was left to prove holds as it stands.'));
			else if (r.after.length && !r.lines.length)
				say.push(
					text(' Left to prove: '),
					...list(r.after.map((a) => goalWords(a, ctx.decl))),
					text('.')
				);
			return {
				kind: 'rewrite',
				lead: [text('Rewrite')],
				say,
				reason: [
					text('With '),
					...rules,
					text('.'),
					...(r.closes ? [text(' After this, what was left to prove holds as it stands.')] : [])
				],
				saidGoal: true
			};
		}
		case 'use': {
			const by = names(r)[0] ?? r.facts[0]?.name;
			if (r.closes && !r.after.length) return conclusion(lean);
			// `refine ⟨_, _, ?_, …⟩` on a "there is": the objects chosen, then the parts left
			const ex = /^∃\s+((?:[\p{L}_][\p{L}\p{N}_'₀-₉]*\s*)+),/u.exec(ctx.before?.text ?? '');
			const pieces = /^(?:refine|exact)\s+⟨([\s\S]*)⟩\s*$/u.exec(lean.trim());
			if (ex && pieces && ctx.witnesses?.length) {
				const objs = ex[1].trim().split(/\s+/u).slice(0, ctx.witnesses.length);
				const written = splitTop(pieces[1], ',').map((x) => x.trim());
				const n = ctx.goalsAfter?.length ?? 0;
				const worked = objs.filter((_, i) => written[i] === '_');
				return {
					kind: 'choose',
					lead: [text('Choose')],
					say: [
						text(' '),
						...list(objs.map((o) => [math(o)])),
						text(
							worked.length === objs.length
								? objs.length > 1
									? '; Lean works out each of them itself, as listed.'
									: '; Lean works it out itself, as listed.'
								: ', as listed.'
						),
						...(n > 1
							? [text(` Then it is enough to prove the ${COUNTS[n] ?? n} parts below.`)]
							: [])
					],
					reason: [
						...list(objs.map((o) => [math(o)])),
						text(
							worked.length === objs.length
								? objs.length > 1
									? '; Lean works out each of them itself.'
									: '; Lean works it out itself.'
								: '.'
						)
					],
					lines: objs.map((o, i) => [
						math(`${o} = ${ctx.witnesses![i]}`),
						text(
							worked.length < objs.length && written[i] === '_' ? ', which Lean works out.' : '.'
						)
					]),
					saidGoal: n > 1
				};
			}
			// what is left: as the row has it; else, from Lean's record, the parts the next rows take up
			const left = r.after.length ? r.after : [];
			// `use h` where no "there is" stands: h proves the first part of what is left
			if (/^use\s/u.test(lean.trim()) && !/^∃/u.test(ctx.before?.text ?? '∃'))
				return {
					kind: 'by',
					lead: [text('By')],
					say: [
						text(' '),
						code(lean.trim().slice(4).trim()),
						text(', the first part holds'),
						...(ctx.goalsAfter?.length === 1
							? [text('. Left to prove: '), math(ctx.goalsAfter[0]), text('.')]
							: [text('.')])
					],
					reason: [text('By '), code(lean.trim().slice(4).trim()), text(', the first part holds.')],
					saidGoal: ctx.goalsAfter?.length === 1
				};
			const n = left.length ? left.length : (ctx.goalsAfter?.length ?? 0);
			// `convert f`: f's statement need not be what is left to prove; where the two differ, Lean
			// asks that the parts be proved equal
			const convert = /^\s*convert!?(?:\s|$)/u.test(lean)
				? [
						text(', used where its statement and what is left to prove differ ('),
						code('convert'),
						text(')')
					]
				: [];
			const enough = convert.length ? '; it is enough to prove' : ', it is enough to prove';
			const longList =
				left.length > 3 || left.reduce((n, a) => n + Array.from(a.text).length, 0) > 300;
			if (left.length > 1 && longList)
				return {
					kind: 'by',
					lead: [text('By')],
					say: [
						text(' '),
						by ? code(by) : code(lean),
						...convert,
						text(`${enough} each of these:`)
					],
					reason: [text('By '), by ? code(by) : code(lean), ...convert, text('.')],
					lines: left.map((a, i) => [text(`${i + 1}. `), math(a), text('.')]),
					saidGoal: true
				};
			const what: Say = left.length
				? [
						text(left.length > 1 ? `${enough} each of these: ` : `${enough} `),
						...list(left.map((a) => [math(a)])),
						text('.')
					]
				: n > 1
					? [text(`${enough} the ${COUNTS[n] ?? n} parts below.`)]
					: ctx.goalsAfter?.length === 1
						? [text(`${enough} `), math(ctx.goalsAfter[0]), text('.')]
						: [text(`${enough} what the next step states.`)];
			return {
				kind: 'by',
				lead: [text('By')],
				say: [text(' '), by ? code(by) : code(lean), ...convert, ...what],
				reason: [text('By '), by ? code(by) : code(lean), ...convert, text('.')],
				saidGoal: true
			};
		}
		case 'contradiction': {
			const from = r.from ?? [];
			const say: Say = from.length
				? [text(' We reach '), ...list(from.map((f) => [math(f)])), text(', which cannot be true.')]
				: r.using.length > 1
					? [text(' '), ...list(r.using.map((u) => [code(u)])), text(' cannot both be true.')]
					: r.using.length
						? [text(' '), code(r.using[0]), text(' cannot be true.')]
						: [text(' What we know cannot all be true.')];
			say.push(text(' So what was supposed is false.'));
			return {
				kind: 'contradiction',
				lead: [text('Contradiction.')],
				say,
				reason: 'say',
				saidGoal: true,
				saidUsing: true
			};
		}
		case 'split': {
			const word = tag === 'induction' || /^induction\b/u.test(lean) ? 'induction' : 'cases';
			const cases = r.cases.length ? r.cases.map((c) => c.target) : parts;
			const or = word === 'cases' ? orSplit(lean, ctx.facts, ctx.terms) : null;
			if (or) {
				const same = cases.length > 0 && cases.every((c) => c.text === cases[0].text);
				const count = COUNTS[or.n] ?? String(or.n);
				return {
					kind: 'cases',
					lead: [text('Cases.')],
					say: [
						...(or.by && or.alts
							? [
									text(' By '),
									code(or.by),
									text(', either '),
									...list(
										or.alts.map((a) => prop(a)),
										'or'
									),
									text(`, so there are ${count} cases.`)
								]
							: [
									text(' '),
									code(or.name),
									text(` says one of ${count} things, so there are ${count} cases.`)
								]),
						...(same
							? ctx.before && cases[0].text === ctx.before.text && cases[0].text.length > 30
								? [
										text(' In each, the same statement is left to prove: '),
										...goalWords(cases[0], ctx.decl),
										text('.')
									]
								: [text(' In each, '), ...goalWords(cases[0], ctx.decl), text(' is left to prove.')]
							: [])
					],
					reason: [
						...(or.by
							? [text('By '), code(or.by), text(`, there are ${count} cases.`)]
							: [code(or.name), text(` says one of ${count} things, so there are ${count} cases.`)])
					],
					saidGoal: true
				};
			}
			// parts too long to say in one sentence: one under another
			const longParts =
				cases.length > 1 &&
				cases.length <= 4 &&
				cases.reduce((n, c) => n + Array.from(c.text).length, 0) > 250;
			const on =
				/^(?:induction|cases|rcases)\s+([\p{L}_][\p{L}\p{N}_'.]*)(?:\s+with\b[\s\S]*)?$/u.exec(
					lean.trim()
				)?.[1] ??
				(word === 'induction'
					? (/^induction'?\s+([\p{L}_][\p{L}\p{N}_'.]*)/u.exec(lean)?.[1] ?? null)
					: null);
			// the principle a `using` names, and the facts the one case starts with (`ih`)
			const by = /\busing\s+([\p{L}_][\p{L}\p{N}_'.]*)/u.exec(lean)?.[1];
			const caseFacts = shownFacts(ctx.addedEach?.[0] ?? ctx.added ?? []);
			// an induction on anything but a number: its cases by Lean's tags for them
			const tags = ctx.tagsAfter ?? [];
			if (
				word === 'induction' &&
				!ctx.nat &&
				tags.length === cases.length &&
				tags.length > 0 &&
				tags.every(Boolean)
			)
				return {
					kind: word,
					lead: [text(on ? 'Induction' : 'Induction.')],
					say: [
						...(on ? [text(' on '), code(on)] : []),
						...(by ? [text(on ? ', by ' : ' By '), code(by)] : []),
						...(on || by ? [text('.')] : []),
						...(tags.length === 2 && tags[0] === 'nil' && tags[1] === 'cons'
							? [text(' Two cases: the empty list, and a list built from a shorter one.')]
							: tags.length === 1
								? caseFacts.length
									? [
											text(' One case, proved below, in which we know '),
											...list(caseFacts.map((l) => fact(`${l.name} : ${l.type.text}`))),
											text('.')
										]
									: [text(' One case, proved below.')]
								: [
										text(` One case for each of its ${COUNTS[tags.length] ?? tags.length} forms: `),
										...list(tags.map((t) => [code(t)])),
										text('.')
									])
					],
					reason: alone([
						...(on ? [text(' on '), code(on)] : []),
						...(by ? [text(on ? ', by ' : ' By '), code(by)] : []),
						...(on || by ? [text('.')] : []),
						...(tags.length === 2 && tags[0] === 'nil' && tags[1] === 'cons'
							? [text(' Two cases: the empty list, and a list built from a shorter one.')]
							: tags.length === 1
								? [text(' One case, proved below.')]
								: [
										text(` One case for each of its ${COUNTS[tags.length] ?? tags.length} forms: `),
										...list(tags.map((t) => [code(t)])),
										text('.')
									])
					]),
					saidGoal: false
				};
			if (word === 'induction' && ctx.nat)
				return {
					kind: word,
					lead: [text('Induction')],
					say: [
						...(on ? [text(' on '), code(on), text('.')] : [text('.')]),
						text(` ${S.natCases}`)
					],
					reason: alone([
						...(on ? [text(' on '), code(on), text('.')] : []),
						text(` ${S.natCases}`)
					]),
					saidGoal: true
				};
			// `constructor`: what is left to prove is built of parts ("and", "if and only if"), and each
			// is proved; no case is told apart from another
			const split =
				word === 'cases' &&
				!on &&
				/^(?:constructor|fconstructor|and_intros|split_ands)\b/u.test(lean);
			const said = longParts ? partsHead(cases.length) : partsSay(cases, ctx.tagsAfter);
			return {
				kind: word,
				lead: [
					text(
						word === 'induction'
							? on
								? 'Induction'
								: 'Induction.'
							: split
								? 'Split'
								: on
									? 'Cases'
									: 'Cases.'
					)
				],
				say: [
					...(on ? [text(' on '), code(on), text('.')] : []),
					...(split && said[0]?.t === 'text'
						? [
								text(
									said[0].s.replace(
										/^ What is left to prove splits into/u,
										' what is left to prove into'
									)
								),
								...said.slice(1)
							]
						: said)
				],
				reason: on ? [text('On '), code(on), text('.')] : null,
				...(longParts
					? { lines: cases.map((c, i) => [text(`${i + 1}. `), math(c), text('.')]) }
					: {}),
				saidGoal: !!cases.length
			};
		}
		case 'restate': {
			const f = r.target ?? r.label;
			return {
				kind: 'restate',
				lead: [text('Left to prove, said again:')],
				say: f ? end([text(' '), math(f)]) : [],
				reason: null,
				saidGoal: true
			};
		}
		case 'machine':
			return simpLines(
				machineSay(
					r,
					lean,
					SIMPLIFIERS.test(lean)
						? 'by simplifying'
						: CALCULATORS.test(lean)
							? 'by calculation'
							: SEARCHERS.test(lean)
								? 'by searching for a proof'
								: 'on its own',
					ctx
				),
				lean,
				ctx
			);
		case 'chain':
			return { kind: 'calculation', lead: [text('Calculation.')], say: [] };
		default:
			break;
	}
	const word0 = /^\S+/u.exec(lean)?.[0] ?? tag;
	// "if A, then B" for an implication left to prove
	const goalIf = (f: Formula): Say => {
		const ps = splitTop(f.text, ' → ').map((x) => x.trim());
		return ps.length === 2
			? [text('if '), ...prop(ps[0]), text(', then '), ...prop(ps[1])]
			: goalWords(f, ctx.decl);
	};
	if (word0 === 'revert' && ctx.after) {
		const ns = lean.trim().split(/\s+/u).slice(1);
		return {
			kind: 'step',
			lead: [text('Put '), ...list(ns.map((n) => [code(n)])), text(' back')],
			say: [text(' into what is left to prove: '), ...goalIf(ctx.after), text('.')],
			saidGoal: true
		};
	}
	if (word0 === 'run_tac')
		return {
			kind: 'step',
			lead: [text('A small program')],
			say: [
				text(' writes the next steps.'),
				...(ctx.after
					? [text(' After them, left to prove: '), ...goalIf(ctx.after), text('.')]
					: [])
			],
			reason: [text('A small program writes the next steps.')],
			saidGoal: !!ctx.after
		};
	// a step that works by itself, whatever shape it was found in
	if (SIMPLIFIERS.test(lean) || CALCULATORS.test(lean) || SEARCHERS.test(lean))
		return simpLines(
			machineSay(
				r,
				lean,
				SIMPLIFIERS.test(lean)
					? 'by simplifying'
					: CALCULATORS.test(lean)
						? 'by calculation'
						: 'by searching for a proof',
				ctx
			),
			lean,
			ctx
		);
	// anything else: the step's Lean word, then what changed
	return {
		kind: 'step',
		lead: [text('The step '), code(/^\S+/u.exec(lean)?.[0] ?? tag), text('.')],
		say: []
	};
}

/**
 * `simp only [a, b, c]` with three rules or more: one numbered line per rule with its statement
 * (Lean records no state between them, so what is left is said once, after the list).
 */
function simpLines(say: StepSay, lean: string, ctx: StepContext): StepSay {
	const m = /^simp\s+only\s*\[([\s\S]*)\]\s*$/u.exec(lean.trim());
	const rules = m
		? splitTop(m[1], ',')
				.map((x) => x.trim())
				.filter(Boolean)
		: [];
	if (rules.length < 3 || !ctx.statementOf) return say;
	const facts: string[] = [];
	const lines = rules.map((rule, i): Say => {
		const rtl = /^(?:←|<-)\s*/u.exec(rule);
		const name = rtl ? rule.slice(rtl[0].length) : rule;
		const own = ctx.facts?.get(name);
		const stmt = own ? factSay(own.text, 'theorem', own.terms) : ctx.statementOf!(name);
		if (stmt) facts.push(name);
		return [
			text(`${i + 1}. `),
			code(name),
			...(stmt?.length ? [text(': '), ...stmt] : [text('.')]),
			...(rtl ? [text(' Read from right to left.')] : [])
		];
	});
	return { ...say, lines: [...(say.lines ?? []), ...lines], linesSay: facts };
}

/** The names written after a tactic's word, up to `at`, `with`, `using` or `:`. */
function argNames(lean: string): string[] {
	return lean
		.replace(/^\S+\s*/u, '')
		.split(/\s+(?:at|with|using|to)\s+|\s*:\s*/u)[0]
		.split(/\s+/u)
		.filter((x) => /^[\p{L}_][\p{L}\p{N}_'!?₀-₉.]*$/u.test(x));
}

/**
 * The steps that are not a move of their own in the proof's shape, each said in
 * a sentence true of what Lean records before and after it (`by_cases`,
 * `push_neg`, `clear`, `subst`, `wlog`, …). Null for any other step.
 */
function tacticSay(r: Row, lean: string, ctx: StepContext): StepSay | null {
	const word = /^[\w'!?]+/u.exec(lean)?.[0] ?? '';
	const at = /\sat\s+([^\s⊢]+)/u.exec(lean)?.[1];
	/** "Now h says …", from Lean's record of the facts after the step. */
	const nowSays = (h: string | undefined): Say => {
		const f = h ? ctx.known?.get(h) : undefined;
		return h && f ? [text(' Now '), code(h), text(' says '), ...prop(f), text('.')] : [];
	};
	switch (word) {
		// `repeat t`: t again and again, until it no longer works (each time it worked is below)
		case 'repeat': {
			const t = lean
				.replace(/^repeat\s+/u, '')
				.replace(/\s+/gu, ' ')
				.trim();
			if (!t) return null;
			return {
				kind: 'step',
				lead: [text('Repeat')],
				say: [text(' '), code(t), text(' for as long as it works.')],
				reason: [text('Again and again, for as long as it works.')]
			};
		}
		// `first | a | b`: the ways below in turn, the first that works is kept
		case 'first':
			return {
				kind: 'step',
				lead: [text('Try')],
				say: [text(' each way written below in turn; the first that works is kept.')],
				reason: [text('The first way that works is kept.')]
			};
		case 'by_cases': {
			const m = /^by_cases\s+(?:([^\s:]+)\s*:\s*)?([\s\S]+)$/u.exec(lean);
			const name = m?.[1] ?? 'h';
			const p = ctx.known?.get(name) ?? (m ? { text: m[2].trim() } : undefined);
			return {
				kind: 'cases',
				lead: [text('Cases.')],
				say: p
					? [text(' Either '), math(p), text(' holds or it does not, so there are two cases.')]
					: [text(' A statement holds or it does not, so there are two cases.')],
				reason: [text('A statement holds or it does not, so there are two cases.')],
				saidGoal: true,
				saidAdded: true
			};
		}
		case 'push_neg':
		case 'push_cast':
		case 'push': {
			const cast = word === 'push_cast' || /^push\s+(?:cast|Nat\.cast|Int\.cast)\b/u.test(lean);
			const not = word === 'push_neg' || /^push\s+Not\b/u.test(lean);
			const what = cast
				? 'Move the change of number kind inward'
				: not
					? 'Move the “not” inward'
					: 'Move it inward';
			const says = nowSays(at);
			return {
				kind: 'rewrite',
				lead: [text(`${what}${at ? ',' : '.'}`)],
				say: at ? [text(' in '), code(at), text('.'), ...says] : [],
				reason: at ? [text(`${what} in `), code(at), text('.')] : [text(`${what}.`)],
				saidAdded: !!at && says.length > 0
			};
		}
		case 'clear': {
			const ns = argNames(lean);
			if (!ns.length) return null;
			return {
				kind: 'step',
				lead: [text('Set aside')],
				say: [
					text(' '),
					...list(ns.map((n) => [code(n)])),
					text(`: ${ns.length === 1 ? 'it is' : 'they are'} not needed from here on.`)
				],
				saidGoal: true
			};
		}
		case 'lia':
			return machineSay(r, lean, 'by calculation', ctx);
		case 'trivial':
		case 'triv':
			return { kind: 'checks', lead: [text('Lean sees this')], say: [text(' at once.')] };
		case 'congr':
			return {
				kind: 'step',
				lead: [text('Both sides have the same shape.')],
				say: r.after.length
					? [
							text(' It is enough to prove that their parts are equal: '),
							...list(
								r.after.map((a) => [math(a)]),
								';'
							),
							text('.')
						]
					: [text(' Their parts are equal, so they are.')],
				reason: r.after.length
					? [text('It is enough to prove that their parts are equal.')]
					: [text('Their parts are equal, so they are.')],
				saidGoal: true
			};
		case 'infer_instance':
			return {
				kind: 'checks',
				lead: [text('Lean finds')],
				say: [text(' the structure asked for by itself ('), code('infer_instance'), text(').')]
			};
		case 'symm':
			return { kind: 'step', lead: [text('Swap the two sides.')], say: [] };
		case 'solve_by_elim':
			return {
				kind: 'checks',
				lead: [text('Lean finishes this')],
				say: [
					text(' from the known facts, applying one to another'),
					...(ctx.used ? usedSay(ctx.used) : []),
					text('.')
				]
			};
		case 'classical':
			return {
				kind: 'step',
				lead: [text('From here on')],
				say: [text(' the proof may use that every statement either holds or does not.')],
				saidGoal: true
			};
		case 'subst': {
			const n = argNames(lean)[0];
			if (!n) return null;
			// the fact named, or the one about the variable named
			const facts = [...(ctx.facts ?? [])];
			const h = ctx.facts?.get(n)
				? ([n, ctx.facts.get(n)!] as const)
				: facts.find(([, f]) => {
						const sides = splitTop(f.text, ' = ').map((x) => x.trim());
						return sides.length === 2 && sides.includes(n);
					});
			const sides = h ? splitTop(h[1].text, ' = ').map((x) => x.trim()) : [];
			if (!h || sides.length !== 2) return null;
			// `subst x` replaces x; `subst h` (h : a = b) replaces b when it is a name, else a (as Lean does)
			const isName = (x: string) => /^[\p{L}_][\p{L}\p{N}_'₀-₉]*$/u.test(x);
			const [old, by] =
				sides[1] === n || (sides[0] !== n && isName(sides[1]))
					? [sides[1], sides[0]]
					: [sides[0], sides[1]];
			return {
				kind: 'step',
				lead: [text('Put '), math({ text: by }), text(' for '), math({ text: old })],
				say: [text(' everywhere, since '), code(h[0]), text(' says they are equal.')],
				reason: [text('Since '), code(h[0]), text(' says they are equal.')],
				saidAdded: false
			};
		}
		case 'wlog': {
			const m = /^wlog\s+([^\s:]+)\s*:\s*([\s\S]+?)(?:\s+generalizing\b[\s\S]*)?$/u.exec(lean);
			if (!m) return null;
			return {
				kind: 'enough',
				lead: [text('It is enough')],
				say: [
					text(' to prove this when '),
					math({ text: m[2].trim() }),
					text(' holds ('),
					code(m[1]),
					text('). Why that is enough is proved first.')
				],
				reason: [text('Why that is enough is proved first.')],
				saidGoal: true,
				saidAdded: true
			};
		}
		case 'apply_fun': {
			const f = /^apply_fun\s+([\s\S]+?)\s+at\s/u.exec(lean)?.[1];
			if (!f || !at) return null;
			return {
				kind: 'step',
				lead: [text('Apply')],
				say: [text(' '), code(f), text(' to both sides of '), code(at), text('.'), ...nowSays(at)],
				reason: [text('Apply '), code(f), text(' to both sides of '), code(at), text('.')],
				saidAdded: true
			};
		}
		case 'rsuffices': {
			const pat = /^rsuffices\s+(⟨[^⟩]*⟩|\S+)/u.exec(lean)?.[1];
			const ns = (pat ?? '')
				.replace(/[⟨⟩]/gu, '')
				.split(/[,\s]+/u)
				.filter((x) => x && x !== '_');
			return {
				kind: 'enough',
				lead: [text('It is enough')],
				say: [
					text(' to prove '),
					...(r.after[0] ? [math(r.after[0])] : [text('the statement written')]),
					// (Lean asks first for the proof with what is taken from it, then for the statement)
					text(
						ns.length
							? '. Why that is enough is proved first: take '
							: '. Why that is enough is proved first; then the statement itself.'
					),
					...(ns.length
						? [
								...list(ns.map((n) => [code(n)])),
								text(' from it, and finish the proof; then the statement itself is proved.')
							]
						: [])
				],
				reason: ns.length
					? [
							text('From it, take '),
							...list(ns.map((n) => [code(n)])),
							text(', and go on with them.')
						]
					: null,
				saidGoal: true,
				saidAdded: true
			};
		}
		case 'assumption_mod_cast': {
			const one = ctx.used?.names.length === 1 && !ctx.used.unnamed ? ctx.used.names[0] : null;
			return {
				kind: 'checks',
				lead: [text(one ? 'This is' : 'This is one of the known facts')],
				say: [
					...(one ? [text(' '), code(one)] : []),
					text(', once the kinds of number are matched.')
				]
			};
		}
		case 'trans': {
			const b = lean.replace(/^trans\s*/u, '').trim();
			return {
				kind: 'step',
				lead: [text('In two steps')],
				say: [
					...(b ? [text(', through '), math({ text: b })] : []),
					text('.'),
					...((ctx.goalsAfter ?? r.after).length >= 2
						? [
								text(' Left to prove: '),
								...list((ctx.goalsAfter ?? r.after).slice(0, 2).map((a) => [math(a)])),
								text('.')
							]
						: [])
				],
				saidGoal: true
			};
		}
		case 'exfalso':
			return {
				kind: 'step',
				lead: [text('It is enough to reach a contradiction.')],
				say: [],
				saidGoal: true
			};
		case 'ac_rfl':
			return {
				kind: 'checks',
				lead: [text('Both sides are the same')],
				say: [text(' up to the order and the brackets.')]
			};
		case "assumption'":
			return {
				kind: 'checks',
				lead: [text('Each of the things left to prove')],
				say: [text(' is one of the known facts.')]
			};
		case 'lift': {
			const m = /^lift\s+(\S+)\s+to\s+(\S+)(?:\s+using\s+(\S+))?/u.exec(lean);
			if (!m) return null;
			const kind = TYPE_WORDS[m[2]]?.[0];
			const why = m[3] ? ctx.facts?.get(m[3]) : undefined;
			return {
				kind: 'step',
				lead: [text('Take '), math({ text: m[1] }), text(' as ')],
				say: [
					text(kind ? `a ${kind}` : 'a '),
					...(kind ? [] : [code(m[2])]),
					...(m[3]
						? [
								text(', which '),
								code(m[3]),
								text(' allows'),
								...(why ? [text(': '), ...prop(why)] : [])
							]
						: []),
					text('. Where '),
					math({ text: m[1] }),
					text(' stood, '),
					math({ text: `↑${m[1]}` }),
					text(' now stands: the same number.')
				],
				saidAdded: true
			};
		}
		case 'swap':
			return {
				kind: 'step',
				lead: [text('Take the second of the things left to prove first.')],
				say: [],
				saidGoal: false
			};
		case 'delta':
		case 'unfold': {
			const ns = lean
				.replace(/^\S+\s*/u, '')
				.split(/\s+at\s+/u)[0]
				.trim()
				.split(/\s+/u)
				.filter(Boolean);
			return {
				kind: 'rewrite',
				lead: [
					text('Write out what '),
					...list(ns.map((n) => [code(n)])),
					text(` ${ns.length > 1 ? 'mean' : 'means'}.`)
				],
				say: nowSays(at),
				saidAdded: !!at
			};
		}
		case 'contrapose':
		case 'contrapose!': {
			// `contrapose h`: from h : Q prove P becomes from ¬P prove ¬Q
			const h = /^contrapose!?\s+([^\s]+)/u.exec(lean)?.[1];
			const q = h ? ctx.facts?.get(h) : undefined;
			const p = ctx.before;
			// `contrapose` on an "if": the statement turned around, as Lean has it after
			if (!h && ctx.after)
				return {
					kind: 'opposite',
					lead: [text('The other way round.')],
					say: [
						text(' It is enough to prove the statement turned around: '),
						...goalWords(ctx.after, ctx.decl),
						text('.')
					],
					reason: [text('It is enough to prove the statement turned around.')],
					saidGoal: true
				};
			if (!h || !q || !p) return null;
			// `contrapose! hx with k_lt_one`: the turned fact takes the new name
			const named = /\swith\s+([^\s]+)\s*$/u.exec(lean)?.[1] ?? h;
			const now = ctx.known?.get(named);
			return {
				kind: 'opposite',
				lead: [text('The other way round.')],
				say: [
					text(' It is enough to prove: if '),
					math(p),
					text(' does not hold, then '),
					math(q),
					text(' ('),
					code(h),
					text(') does not hold.'),
					...(now && ctx.after
						? [
								...(named === h
									? [text(' Now '), code(h), text(' says ')]
									: [text(' Now it is called '), code(named), text(' and says ')]),
								...prop(now),
								text(', and left to prove is '),
								...goalWords(ctx.after, ctx.decl),
								text('.')
							]
						: [])
				],
				reason: [
					text(
						'Turn the statement around: from the opposite of what was left, prove the opposite of '
					),
					code(h),
					text('.')
				],
				saidGoal: true,
				saidAdded: true
			};
		}
		case 'left':
		case 'right': {
			// on an "or" the general sentence says it; on anything else, what Lean built
			const b = ctx.built;
			if (!b?.head || (ctx.before && splitTop(ctx.before.text, ' ∨ ').length >= 2)) return null;
			if (b.head === 'Or.inl' || b.head === 'Or.inr') {
				const side = b.head === 'Or.inl' ? 'left' : 'right';
				return {
					kind: 'side',
					lead: [text(side === 'left' ? 'Left side.' : 'Right side.')],
					say: [
						text(' Written out, what is left to prove is an “or”'),
						...(b.prop ? [text(': '), math({ text: b.prop })] : []),
						text(`. It is enough to prove its ${side} side`),
						...(ctx.after
							? [text(': '), ...goalWords(ctx.after, ctx.decl), text('.')]
							: [text('.')])
					],
					reason: [text(`The ${side} side of the “or” is enough.`)],
					saidGoal: true
				};
			}
			return {
				kind: 'step',
				lead: [text(word === 'left' ? 'The first way' : 'The last way')],
				say: [text(' of building this: '), code(b.head), text('.')]
			};
		}
		case 'ext': {
			const xs = argNames(lean);
			const t = ctx.before?.text ?? '';
			const sets =
				/\b(?:Set|Finset)\b|[⊆∪∩]|''/u.test(t) ||
				(/^\S+\s*=\s*\S+$/u.test(t) && ctx.after?.text.includes(' ∈ '));
			const what = ctx.after?.text.includes(' ↔ ') || sets ? 'sets' : 'functions';
			return {
				kind: 'step',
				lead: [text(`Two ${what} are equal`)],
				say: [
					text(` when they agree on every ${what === 'sets' ? 'element' : 'value'}.`),

					...(exprs(r).length
						? [text(' Take any '), ...list(exprs(r).map((o) => object(o.text))), text('.')]
						: xs.length
							? [text(' Take any '), ...list(xs.map((x) => [math({ text: x })])), text('.')]
							: [])
				],
				reason: [
					text(
						`Two ${what} are equal when they agree on every ${what === 'sets' ? 'element' : 'value'}.`
					)
				]
			};
		}
		default:
			return null;
	}
}

/**
 * A step that works by itself (`omega`, `simp`, `lia`): how, then the facts it
 * was given (`simp [h]`), or else those Lean saw it use. `simpa … using e`
 * names e, as `exact e` does.
 */
function machineSay(r: Row, lean: string, how: string, ctx: StepContext): StepSay {
	const word = /^[\w?!]+/u.exec(lean)?.[0] ?? r.tag;
	// a step that does not finish is no check: it changes what it works on, and the rest is left
	const open = !r.closes;
	const on = open ? workedOn(lean) : [];
	const say: Say = open
		? word === 'gcongr'
			? [text(' the two sides part by part ('), code(word), text(')')]
			: how === 'by simplifying'
				? [text(' '), ...on, text(' ('), code(word), text(')')]
				: how === 'by calculation'
					? [text(' '), ...on, text(' by calculation ('), code(word), text(')')]
					: [text(' on '), ...on, text(` ${how} (`), code(word), text(')')]
		: [text(` this ${how} (`), code(word), text(')')];
	const from = /\busing!?\s+([\s\S]+)$/u.exec(lean)?.[1].replace(/\s+/gu, ' ').trim();
	const hints = [
		...(from ? [from] : []),
		...r.hints.filter((h) => !/^using!?\s/u.test(h) && !h.startsWith('-'))
	];
	// `simp [-foo]` takes foo away from the facts simp uses by itself
	const without = r.hints.filter((h) => h.startsWith('-')).map((h) => h.slice(1).trim());
	// (a fact the step works on is not also a fact it uses)
	const onNames = new Set(on.flatMap((p) => (p.t === 'code' ? [p.s] : [])));
	// (what follows the way it works is its reason: "Using `π` and `hy`.")
	const how0 = say.length;
	if (without.length) say.push(text(', without '), ...list(without.map((h) => [code(h)])));
	// the proof's own facts written among the hints (`simp [π, hy]`), in the order written
	const own = r.using.filter(
		(u) =>
			!onNames.has(u) &&
			!hints.includes(u) &&
			new RegExp(`[\\[,\\s]${escapeRe(u)}[\\],\\s]`, 'u').test(lean)
	);
	const written = [...hints, ...own].sort((a, b) => lean.indexOf(a) - lean.indexOf(b));
	if (hints.length) say.push(text(', using '), ...list(written.map((h) => [code(h)])));
	else if (ctx.used) {
		// (not the facts named after `using`: they are said already)
		const named = (n: string) =>
			!!from && from.split(/[^\p{L}\p{N}_'.₀-₉]+/u).some((w) => w === n || w.startsWith(`${n}.`));
		say.push(
			...usedSay({
				...ctx.used,
				names: ctx.used.names.filter((n) => !named(n) && !onNames.has(n))
			})
		);
	}
	const extra = say.slice(how0);
	say.push(text('.'));
	const lead = !open
		? 'Lean checks'
		: word === 'gcongr'
			? 'Lean compares'
			: how === 'by simplifying' || how === 'by calculation'
				? 'Lean simplifies'
				: 'Lean works';
	const reason =
		extra[0]?.t === 'text'
			? alone([text(extra[0].s.replace(/^,\s*/u, '')), ...extra.slice(1), text('.')])
			: null;
	return { kind: 'checks', lead: [text(lead)], say, reason };
}

/** What a step works on, from its `at`: "what is left to prove", "`h`", "`h` and what is left to prove". */
function workedOn(lean: string): Say {
	const goal = text('what is left to prove');
	const at = /\sat\s+([^\n]+?)\s*$/u.exec(lean.replace(/\s+using\s[\s\S]*$/u, ''))?.[1];
	if (!at) return [goal];
	if (at.trim() === '*') return [text('every fact and what is left to prove')];
	const names = at.split(/\s+/u).filter((x) => x && x !== '⊢' && x !== '|-');
	const both = /⊢|\|-/u.test(at);
	if (!names.length) return [goal];
	return [...list(names.map((n) => [code(n)])), ...(both ? [text(' and '), goal] : [])];
}

/** A rewrite's rule as words: `← h` is "h, read from right to left". */
function ruleWords(rule: string, rtl = false): Say {
	const t = rule.trim();
	if (t.startsWith('←')) return ruleWords(t.slice(1), true);
	return rtl ? [code(t), text(`, ${S.rightToLeft}`)] : [code(t)];
}

/** Both sides of an equation or an "if and only if" print the same. */
function sidesSame(f: Formula): boolean {
	for (const sep of [' = ', ' ↔ ']) {
		const two = splitTop(f.text, sep);
		if (two.length === 2 && two[0].trim() === two[1].trim()) return true;
	}
	return false;
}

/**
 * A rewrite told by the states Lean records after each of its rules: the facts it
 * changed ("Now h₂ says …"), then what is left to prove after each rule, and
 * whether both sides came out the same.
 */
function rewriteSay(r: Row, ctx: StepContext): StepSay {
	const chains = r.chains!;
	const rulesOf = (c: (typeof chains)[number]) => c.reasons.map((x) => ruleWords(x.text, x.rtl));
	const hyps = chains.filter((c) => c.what.k === 'hyp');
	const goal = chains.find((c) => c.what.k === 'goal');
	const say: Say = [];
	const reason: Say = [];
	const hypLines: Say[] = [];
	if (hyps.length) {
		const names = hyps.map((c) => (c.what.k === 'hyp' ? c.what.name : ''));
		const rules = rulesOf(hyps[0]);
		say.push(
			text(' '),
			...list(names.map((n) => [code(n)])),
			text(' with '),
			...list(rules),
			text('.')
		);
		reason.push(
			text('In '),
			...list(names.map((n) => [code(n)])),
			...rulesReason(hyps[0].reasons, ctx, ', with ')
		);
		// several facts: what each now says on a line of its own
		if (hyps.length > 1) {
			say.splice(say.length - 1, 1, text('. What each now says:'));
			for (const c of hyps) {
				const last = c.lines[c.lines.length - 1];
				if (c.what.k === 'hyp' && last)
					hypLines.push([code(c.what.name), text(': '), ...prop(last.f), text('.')]);
			}
		} else
			for (const c of hyps) {
				const last = c.lines[c.lines.length - 1];
				if (c.what.k === 'hyp' && last)
					say.push(text(' Now '), code(c.what.name), text(' says '), ...prop(last.f), text('.'));
			}
	}
	if (goal && goal.reasons.length >= 3) {
		const long = rewriteLines(goal, r.closes, ctx, r.lean);
		say.push(...(hyps.length ? [text(' Then')] : []), ...long.say);
		return {
			kind: 'rewrite',
			lead: [text('Rewrite')],
			say,
			reason: [
				...reason,
				...rulesReason(goal.reasons, ctx, reason.length ? ' Then with ' : 'With '),
				...long.stays
			],
			lines: [...hypLines, ...(long.lines ?? [])],
			linesSay: 'all',
			saidGoal: true,
			saidAdded: !!hyps.length
		};
	}
	if (goal) {
		reason.push(...rulesReason(goal.reasons, ctx, reason.length ? ' Then with ' : 'With '));
		const rules = rulesOf(goal);
		goal.reasons.forEach((_, i) => {
			const line = goal.lines[i + 1];
			if (i === 0) {
				if (!hyps.length) say.push(text(' with '), ...rules[0]);
				else say.push(text(' Then with '), ...rules[0]);
			} else say.push(text(' Then with '), ...rules[i]);
			if (line)
				say.push(
					text(i === 0 ? (hyps.length ? ': ' : '. Left to prove: ') : ': '),
					...goalWords(line.f, ctx.decl),
					text('.')
				);
			else say.push(text('.'));
		});
		const last = goal.lines[goal.lines.length - 1];
		if (r.closes) {
			if (goal.end?.k === 'same' && last && sidesSame(last.f))
				say.push(text(` ${S.bothSidesSame}`));
			else closing(say, goal.end, r.lean);
		}
	}
	return {
		kind: 'rewrite',
		lead: [text('Rewrite')],
		say,
		reason: reason.length ? reason : null,
		...(hypLines.length ? { lines: hypLines } : {}),
		saidGoal: true,
		saidAdded: !!hyps.length
	};
}

const TIMES = [
	'',
	'once',
	'twice',
	'three times',
	'four times',
	'five times',
	'six times',
	'seven times',
	'eight times',
	'nine times',
	'ten times'
];

/**
 * A rule of a long rewrite with its statement: `pow_two: a ^ 2 = a * a.`, a hypothesis with what
 * it says, `show A = B by tac` as "The equation A = B, which Lean checks (tac).", then how it is
 * read and the conditions Lean checked for it ("Its condition (p - 1) / 2 ≤ p - 1 Lean checks
 * (lia).").
 */
function ruleSay(x: ChainReason, ctx: StepContext): Say {
	const t = x.text.trim().replace(/^\((.*)\)$/su, '$1');
	const ascribed = /^by\s+([\s\S]+?)\s+:\s+([\s\S]+)$/u.exec(t);
	const shown = ascribed
		? ['', ascribed[2], 'by', ascribed[1]]
		: /^show\s+([\s\S]+?)\s+(by|from)\s+([\s\S]+)$/u.exec(t);
	if (shown) {
		const what = shown[1].replace(/\s+/gu, ' ');
		const how = shown[3].replace(/\s+/gu, ' ').trim();
		return [
			text(/\s=\s/u.test(what) ? 'The equation ' : 'The statement '),
			math(what),
			...(shown[2] === 'by'
				? [text(', which Lean checks ('), code(how), text(').')]
				: [text(', which follows from '), code(how), text('.')]),
			...(x.rtl ? [text(' Read from right to left.')] : [])
		];
	}
	const head = splitTop(t, ' ').filter(Boolean);
	const name = head.length > 1 && /^[\p{L}_]/u.test(head[0]) ? head[0] : t;
	const out: Say = [code(name)];
	const own = x.fact ? ctx.facts?.get(x.fact.name) : undefined;
	// the fact Lean names is the one written (`(h _).coe_basis` names `h`, not what is said)
	const last = (n: string) => n.split('.').at(-1);
	const stmt =
		x.lemma && last(x.lemma.full) === last(name)
			? ctx.statementOf?.(x.lemma.full)
			: own
				? factSay(own.text, 'theorem', own.terms)
				: undefined;
	if (stmt?.length) out.push(text(': '), ...stmt);
	else out.push(text('.'));
	if (x.rtl) out.push(text(' Read from right to left.'));
	for (const c of ctx.checks?.(x) ?? [])
		out.push(
			text(' Its condition '),
			math(c.statement),
			...(c.checked
				? [text(' Lean checks ('), code(c.how), text(').')]
				: [text(' follows from '), code(c.how), text('.')])
		);
	return out;
}

/**
 * A rewrite of three rules or more: how many, the side no rule touches (said once), then one
 * numbered line per rule with its statement and what is left to prove after it, as Lean records
 * it. The rules' statements are said on their lines, not in a Why block.
 */
function rewriteLines(
	goal: NonNullable<Row['chains']>[number],
	closes: boolean,
	ctx: StepContext,
	lean = ''
): { say: Say; lines: Say[]; stays: Say } {
	const n = goal.reasons.length;
	const after = goal.lines.slice(1, n + 1);
	const cut = (l: (typeof after)[number], side: 'lhs' | 'rhs') =>
		l.rel ? sliceFormula(l.f, l.rel[side]) : null;
	// a side that prints the same after every rule (`from`: 0, and in the statement too)
	const still = (side: 'lhs' | 'rhs', from: number): Formula | null => {
		const all = goal.lines.slice(from, n + 1);
		const first = all.length > 1 ? cut(all[0], side) : null;
		return first && all.every((l) => cut(l, side)?.text === first.text) ? first : null;
	};
	let from = 0;
	let right = still('rhs', 0);
	let left = right ? null : still('lhs', 0);
	if (!right && !left) {
		from = 1;
		right = still('rhs', 1);
		left = right ? null : still('lhs', 1);
	}
	const say: Say = [text(` ${TIMES[n] ?? `${n} times`}, one rule after another.`)];
	if (from === 0 && right)
		say.push(text(' The right side stays '), math(right), text(' throughout.'));
	else if (from === 0 && left)
		say.push(text(' The left side stays '), math(left), text(' throughout.'));
	const stays = say.slice(1);
	const lines = goal.reasons.map((x, i) => {
		const l = after[i];
		const out: Say = [text(`${i + 1}. `), ...ruleSay(x, ctx)];
		const last = i === n - 1;
		// the first rule changed the side that stays: what it became, once
		if (i === 0 && from === 1 && (right || left))
			return [
				...out,
				text(right ? ' The right side becomes ' : ' The left side becomes '),
				math((right ?? left)!),
				text(', and stays so to the end.')
			];
		if (last && closes && goal.end?.k === 'same' && l && sidesSame(l.f))
			return [...out, text(` ${S.bothSidesSame}`)];
		if (!l) return out;
		const side = right ? cut(l, 'lhs') : left ? cut(l, 'rhs') : null;
		if (side) out.push(text(right ? ' Left side: ' : ' Right side: '), math(side), text('.'));
		else out.push(text(' Left to prove: '), ...goalWords(l.f, ctx.decl), text('.'));
		if (last && closes) closing(out, goal.end, lean);
		return out;
	});
	return { say, lines, stays };
}

/**
 * A rewrite's rules as its reason, by name and in order, with the facts their conditions follow
 * from: "With `Rat.cast_mul`, `hy` and `mul_self_sqrt` (its condition from `hq`), in this order."
 */
function rulesReason(reasons: ChainReason[], ctx: StepContext, head: string): Say {
	const one = (x: ChainReason): Say => {
		const t = x.text.trim().replace(/^\((.*)\)$/su, '$1');
		const ascribed = /^by\s+([\s\S]+?)\s+:\s+([\s\S]+)$/u.exec(t);
		const shown = ascribed
			? ['', ascribed[2], 'by', ascribed[1]]
			: /^show\s+([\s\S]+?)\s+(by|from)\s+([\s\S]+)$/u.exec(t);
		if (shown) {
			const how = shown[3].replace(/\s+/gu, ' ').trim();
			return shown[2] === 'by'
				? [text('a step Lean checks ('), code(how), text(')')]
				: [text('a step that follows from '), code(how)];
		}
		const parts = splitTop(t, ' ').filter(Boolean);
		const name = parts.length > 1 && /^[\p{L}_]/u.test(parts[0]) ? parts[0] : t;
		const from = (ctx.checks?.(x) ?? []).filter((c) => !c.checked).map((c) => c.how);
		return [
			code(name),
			...(from.length
				? [
						text(from.length > 1 ? ' (its conditions from ' : ' (its condition from '),
						...list(from.map((f) => [code(f)])),
						text(')')
					]
				: [])
		];
	};
	return [
		text(head),
		...list(reasons.map(one)),
		text(reasons.length > 1 ? ', in this order.' : '.')
	];
}

/** A text matched as it is, in a regular expression with the `u` flag. */
const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/**
 * How a rewrite that closes what is left ends: with the fact Lean's record says closed it
 * (`rwa`'s `assumption`: "…: p 0 = q 0, which is `h₀`."), with a fact found among those known,
 * or as it stands.
 */
function closing(
	say: Say,
	end: { k: string; name?: string } | null | undefined,
	lean: string
): void {
	const last = say.at(-1);
	if (end?.k === 'which' && end.name) {
		if (last?.t === 'text' && last.s === '.')
			say.splice(say.length - 1, 1, text(', which is '), code(end.name), text('.'));
		else say.push(text(' This is '), code(end.name), text('.'));
	} else if (/^rwa\b/u.test(lean.trim()))
		say.push(text(' Lean finds it among the facts already known.'));
	else say.push(text(' After this, what was left to prove holds as it stands.'));
}

/** A term cut into its head, the head's projection (`.mpr`, `.2`) and its arguments. */
export function splitApp(t: string): { head: string; proj: string | null; args: string[] } | null {
	const words = splitTop(t.trim(), ' ').filter(Boolean);
	if (!words.length) return null;
	const pipe = words.indexOf('<|');
	const args =
		pipe >= 0 ? [...words.slice(1, pipe), words.slice(pipe + 1).join(' ')] : words.slice(1);
	if (args.some((x) => x === '<|' || x === '|>' || x === '$')) return null;
	let head = words[0];
	if (/[()⟨⟩]/u.test(head)) return null;
	const pm = /^(.+)\.(mp|mpr|1|2)$/u.exec(head);
	const proj = pm ? pm[2] : null;
	if (pm) head = pm[1];
	return { head, proj, args: args.filter((x) => x !== '<|').map(bare) };
}

/** How a term's names are looked up: a dotted fact through a local (`h₁.trans`) by its full name. */
export interface TermNames {
	/** Whether a name is a fact Lean resolved. */
	isFact: (name: string) => boolean;
	/** The full name of `x.f` when `x` is the proof's own and Lean resolved `f` through it. */
	dotted?: (name: string) => { full: string; recv: string } | null;
}

/** Words of Lean that begin a term or a command, never a fact's name. */
const KEYWORDS = new Set([
	'fun',
	'λ',
	'by',
	'show',
	'from',
	'have',
	'let',
	'match',
	'if',
	'then',
	'else',
	'do',
	'local',
	'notation',
	'infix',
	'infixl',
	'infixr',
	'prefix',
	'postfix',
	'macro',
	'syntax',
	'apply',
	'exact',
	'refine',
	'calc',
	'open',
	'at',
	'with',
	'using'
]);

/** One link of a term read from the outside in: a fact, its plain arguments, its blanks. */
interface Link {
	head: string;
	proj: string | null;
	args: string[];
	blanks: number;
}

/**
 * A term as a chain of facts, outermost first: `f x (g y z)` and `f x <| g y z`
 * are f, used for x and what g proves; g, used for y and z. Null when a link
 * has more than one argument that is itself a fact applied.
 */
function links(t: string, names?: TermNames): Link[] | null {
	const out: Link[] = [];
	let cur: string | null = t.trim();
	while (cur) {
		const app = splitApp(cur);
		if (!app) return null;
		let { head } = app;
		let args = app.args;
		// a name, not a keyword or a piece of syntax
		if (!/^[\p{L}_][\p{L}\p{N}_'!?.₀-₉]*$/u.test(head) || KEYWORDS.has(head)) return null;
		if (args.some((x) => /^(?:=>|↦|fun|λ|:=|\||")/u.test(x.trim()) || x.includes('"'))) return null;
		const d = names?.dotted?.(head);
		if (d) {
			head = d.full;
			args = [d.recv, ...args];
		}
		if (names && !d && !names.isFact(head)) return null;
		const inner = names
			? args.filter((x) => {
					const h = splitApp(x)?.head;
					return (
						/\s/u.test(x.trim()) &&
						!/^[⟨(]/u.test(x.trim()) &&
						!!h &&
						(names.isFact(h) || !!names.dotted?.(h))
					);
				})
			: [];
		if (inner.length > 1) return null;
		out.push({
			head,
			proj: app.proj,
			args: args.filter((x) => !inner.includes(x) && x !== '_'),
			blanks: args.filter((x) => x === '_').length
		});
		cur = inner[0] ?? null;
	}
	return out.length ? out : null;
}

/** "Nat.le_trans, used for h₁ and h₂" and the direction it is read in. */
function linkSay(l: Link, next: Link | undefined, inner: boolean): Say {
	const used: Say[] = l.args.map((a) => [code(a)]);
	if (next) used.push([text('what '), code(next.head), text(' proves')]);
	return [
		code(l.head),
		...(l.proj === 'mpr' || l.proj === '2'
			? [text(', read from right to left')]
			: l.proj
				? [text(', read from left to right')]
				: []),
		...(used.length ? [text(inner ? ' is used for ' : ', used for '), ...list(used)] : [])
	];
}

/**
 * A term that proves what is left at once: "This is `Nat.zero_add`, used for
 * n." when it is a name applied to arguments; through `.mpr` or `.2` "read from
 * right to left". A fact applied to a fact applied is read one link at a time,
 * outermost first; past four links, the first two and "and so on, inward". A
 * blank `_` is one Lean filled in. Else the term itself.
 */
function conclusion(lean: string, names?: TermNames): StepSay {
	const t = lean.replace(/^(?:exact|apply|refine)\s+/u, '').trim();
	if (t === 'assumption')
		return {
			kind: 'conclusion',
			lead: [text('Conclusion.')],
			say: [text(' This is one of the facts known here; Lean finds which.')],
			reason: [text('This is one of the facts known here; Lean finds which.')],
			saidGoal: true
		};
	const ls = links(t, names);
	const say: Say = [];
	if (!ls) say.push(text(' This is '), code(t), text('.'));
	else {
		const shown = ls.length > 4 ? ls.slice(0, 2) : ls;
		shown.forEach((l, i) => {
			say.push(text(i ? ' ' : ' This is '));
			say.push(...linkSay(l, ls[i + 1], i > 0), text('.'));
		});
		if (shown.length < ls.length) say.push(text(' And so on, inward.'));
		const blanks = ls.reduce((n, l) => n + l.blanks, 0);
		if (blanks)
			say.push(text(blanks === 1 ? ' Lean filled in the blank.' : ' Lean filled in the blanks.'));
	}
	return {
		kind: 'conclusion',
		lead: [text('Conclusion.')],
		say,
		reason: 'say',
		saidGoal: true
	};
}

/**
 * A proof written as one term that the data records no steps for, read from
 * its text and the names Lean resolved in it: `rfl`, or a fact applied to
 * plain arguments (or to a fact applied). Null when it is anything else.
 */
export function termSay(body: string, names: TermNames): StepSay | null {
	const t = body.trim();
	if (t === 'rfl')
		return {
			kind: 'checks',
			lead: [text('Lean checks')],
			say: [text(' this by working out both sides: they are the same ('), code('rfl'), text(').')],
			reason: [text('By working out both sides: they are the same ('), code('rfl'), text(').')],
			saidGoal: true
		};
	if (!links(t, names)) return null;
	return conclusion(t, names);
}

/** "This is exactly what `h` says." for a proof that is one fact we know. */
export function localConclusion(name: string): StepSay {
	return {
		kind: 'conclusion',
		lead: [text('Conclusion.')],
		say: [text(' This is exactly what '), code(name), text(' says.')],
		reason: 'say',
		saidGoal: true,
		saidUsing: true
	};
}

/** What changed, when the sentence has not said it. */
export function changedSay(r: Row, s: StepSay, decl?: StepContext['decl']): Say[] {
	const out: Say[] = [...(s.lines ?? [])];
	const lines = r.lines.filter((l) => l.isProp || l.value === undefined);
	// a fact the step changed: "Now h says …"
	const changed = lines.filter((l) => l.replaces !== undefined && l.replaces === l.name);
	const added = lines.filter((l) => !changed.includes(l));
	if (!s.saidAdded)
		for (const l of changed)
			out.push(
				end(
					MADE.test(l.name)
						? [text('Now the fact without a name says '), ...prop(l.type)]
						: [text('Now '), code(l.name), text(' says '), ...prop(l.type)]
				)
			);
	if (!s.saidAdded && shownFacts(added).length)
		out.push(
			end([
				text('Now we also know '),
				...list(shownFacts(added).map((l) => fact(`${l.name} : ${l.type.text}`)))
			])
		);
	if (!s.saidGoal && r.after.length)
		out.push(
			end([
				text(r.after.length > 1 ? 'Left to prove, in parts: ' : 'Left to prove: '),
				...list(
					r.after.map((a) => goalWords(a, decl)),
					';'
				)
			])
		);
	if (!s.saidGoal && r.closes && s.kind === 'step')
		out.push([text('This finishes what was left to prove here.')]);
	return out;
}

// ---------------------------------------------------------------- lines that are not declarations

/**
 * A `variable` line in words: "Said once for the theorems below: α is a type
 * with Preorder α, and a, b and c are of type α. …". Null when its binders
 * cannot be read.
 */
export function variableSay(src: string): Say | null {
	const t = src.replace(/--.*$/gmu, '').replace(/^\s*variable\b/u, '');
	const groups = [...t.matchAll(/([({[])([^(){}[\]]*(?:\([^()]*\)[^(){}[\]]*)*)[)}\]]/gu)];
	if (!groups.length) return null;
	const items: { names: string[]; type: string; withs: Say[] }[] = [];
	const givens: Say[] = [];
	for (const g of groups) {
		const inner = g[2].trim();
		const nt = nameAndType(inner);
		if (g[1] === '[' && !nt) {
			const words = new Set(inner.split(/[\s()]+/u).filter(Boolean));
			const of = items.filter(
				(x) => /^(?:Type|Sort)\b/u.test(x.type) && x.names.some((n) => words.has(n))
			);
			if (of.length === 1 && of[0].names.length === 1) of[0].withs.push([math(inner)]);
			else givens.push([math(inner)]);
			continue;
		}
		if (!nt) return null;
		items.push({ names: nt[0].split(/\s+/u).filter(Boolean), type: nt[1].trim(), withs: [] });
	}
	const said: Say[] = items.map((x, k) => {
		const many = x.names.length > 1;
		const w = TYPE_WORDS[x.type];
		const what: Say = /^(?:Type|Sort)\b/u.test(x.type)
			? [text(many ? ' are types' : ' is a type')]
			: w
				? [text(many ? ` are ${w[1]}` : ` is ${article(x.type)}${w[0]}`)]
				: [text(many ? ' are of type ' : ' is of type '), math(x.type)];
		return [
			...list(x.names.map((n) => [math(n)])),
			...what,
			...(x.withs.length ? [text(' with '), ...list(x.withs)] : []),
			...(x.withs.length && k === items.length - 2 ? [text(',')] : [])
		];
	});
	if (givens.length)
		said.push([...list(givens), text(givens.length > 1 ? ' are assumed' : ' is assumed')]);
	return [
		text('Said once for the theorems below: '),
		...list(said),
		text('. A theorem below that mentions them takes them as its own.')
	];
}

/** An `end`: "The namespace Learn ends here.", or for a section with no name, where it began. */
export function endSay(scope: { kind: string; name: string; line: number } | undefined): Say {
	if (!scope) return [text('This closes the namespace or section of that name.')];
	if (scope.kind === 'mutual') return [text('The '), code('mutual'), text(' block ends here.')];
	return scope.name
		? [text(`The ${scope.kind} `), code(scope.name), text(' ends here.')]
		: [text(`The ${scope.kind} that began on line ${scope.line} ends here.`)];
}

/** The reading of a command line, the first time its kind appears; null after that. */
export function commandSay(line: string): { key: string; say: Say } | null {
	const t = line.trim();
	const words = t.split(/\s+/u);
	const w0 = words[0] === 'public' || words[0] === 'private' ? words[1] : words[0];
	const rest = (from: number) =>
		words
			.slice(from)
			.filter((x) => x && !x.startsWith('--'))
			.map((x) => [code(x)]);
	// `… in`: for the one declaration after it
	if (/\sin$/u.test(t.replace(/\s*--.*$/u, ''))) {
		const scoped = /^open\s+scoped\s+(.+?)\s+in$/u.exec(t);
		if (scoped)
			return {
				key: 'open-in',
				say: [
					text('For the next declaration only: the notation and the instances of '),
					...list(scoped[1].split(/\s+/u).map((x) => [code(x)])),
					text(' are in use.')
				]
			};
		const open = /^open\s+(.+?)\s+in$/u.exec(t);
		if (open)
			return {
				key: 'open-in',
				say: [
					text('For the next declaration only, names inside '),
					...list(open[1].split(/\s+/u).map((x) => [code(x)])),
					text(' can be written without that prefix.')
				]
			};
		if (w0 === 'set_option')
			return {
				key: 'set_option-in',
				say: [
					text(
						'A setting for Lean itself, for the next declaration only. It does not change what is proved.'
					)
				]
			};
	}
	switch (w0) {
		case 'module':
			return {
				key: 'module',
				say: [
					text(
						'This line marks the file as a module, which decides what other files may see of it.'
					)
				]
			};
		case 'import':
			return {
				key: 'import',
				say: [
					text(
						'The file builds on the library files named here: what they define and prove can be used below.'
					)
				]
			};
		case 'open': {
			const ns = rest(words[0] === 'open' ? 1 : 2).filter(
				(x) => x[0].t === 'code' && x[0].s !== 'in'
			);
			return {
				key: 'open',
				say: end([
					text('From here on, names inside '),
					...list(ns),
					text(' can be written without that prefix: for example '),
					code(`${(ns[0]?.[0] as { s: string } | undefined)?.s ?? 'Nat'}.foo`),
					text(' can be written '),
					code('foo')
				])
			};
		}
		case 'namespace': {
			const ns = words[1] ?? '';
			return {
				key: 'namespace',
				say: [
					text('From here to '),
					code(`end ${ns}`),
					text(', each new name gets '),
					code(`${ns}.`),
					text(' in front, and a name that begins with '),
					code(`${ns}.`),
					text(' can be written without it.')
				]
			};
		}
		case 'section':
			return {
				key: 'section',
				say: [
					text('A section begins. What a '),
					code('variable'),
					text(' line sets up inside it ends where the section ends.')
				]
			};
		case 'mutual':
			return {
				key: 'mutual',
				say: [text('The definitions from here to '), code('end'), text(' may use one another.')]
			};
		case 'end':
			return { key: 'end', say: [text('This closes the namespace or section of that name.')] };
		case 'variable':
			return {
				key: 'variable',
				say: [
					text(
						'These objects and assumptions are stated once here; each declaration below that mentions them takes them as its own.'
					)
				]
			};
		case 'universe':
			return {
				key: 'universe',
				say: [
					text('Names for the sizes of types, so that what follows holds for types of any size.')
				]
			};
		case 'set_option':
			return {
				key: 'set_option',
				say: [text('A setting for how Lean works on this file. It does not change what is proved.')]
			};
		case 'noncomputable':
			return {
				key: 'noncomputable',
				say: [text('What follows may define things that Lean can reason about but cannot compute.')]
			};
		case 'attribute':
			return {
				key: 'attribute',
				say: [
					text(
						'This gives names declared elsewhere a property, for example that a simplifier may use them.'
					)
				]
			};
		case 'assert_not_exists':
		case 'assert_not_imported':
			return {
				key: 'assert',
				say: [
					text(
						'A check for the library’s own upkeep: Lean makes sure this file does not depend on what is named here.'
					)
				]
			};
		default:
			return null;
	}
}

// ---------------------------------------------------------------- the state

/**
 * "At the start we know a, b and h: a ≤ b. Left to prove: a ≤ b + 1.", one line. Nothing when
 * nothing is given and what is left is the statement just said (`statement`).
 */
export function startSay(b: Board, decl?: StepContext['decl'], statement?: string): Say[] {
	const g = b.goals[0];
	if (!g) return [];
	const known: Say[] = [
		...g.objects.map((o) => [math(o.name)]),
		...shownFacts(g.facts).map((f) =>
			f.inst ? [math(f.type)] : fact(`${f.name} : ${f.type.text}`)
		)
	];
	if (!known.length && statement !== undefined && g.target.text.trim() === statement.trim())
		return [];
	// only the objects the theorem's sentence has just named, and no fact: nothing to add
	const named = new Set(decl?.skeleton ? skeletonNames(decl.skeleton) : []);
	if (
		statement !== undefined &&
		!g.facts.length &&
		g.objects.length &&
		g.objects.every((o) => named.has(o.name))
	)
		return [];
	// many facts: named on a line each
	const facts = shownFacts(g.facts).filter((f) => !f.inst);
	if (facts.length > 3) {
		const objects: Say[] = [
			...g.objects.map((o) => [math(o.name)]),
			...g.facts.filter((f) => f.inst).map((f) => [math(f.type)])
		];
		return [
			[
				text('At the start we know '),
				...(objects.length ? [...list(objects), text(', and ')] : []),
				text(`${COUNTS[facts.length] ?? facts.length} facts:`)
			],
			...facts.map((f) => end(fact(`${f.name} : ${f.type.text}`))),
			end([text('Left to prove: '), ...goalWords(g.target, decl)])
		];
	}
	return [
		[
			...(known.length
				? end([text('At the start we know '), ...list(known)])
				: [text('At the start nothing is given.')]),
			text(' '),
			...end([text('Left to prove: '), ...goalWords(g.target, decl)])
		]
	];
}

/** The names a statement's sentence gives its objects ("for every v of type Verts"). */
function skeletonNames(sk: Skeleton): string[] {
	if (sk.k === 'forall' || sk.k === 'exists')
		return sk.k === 'forall'
			? [...sk.binders.filter((b) => !b.prop).map((b) => b.name), ...skeletonNames(sk.body)]
			: [];
	if (sk.k === 'implies') return [];
	return [];
}

/** "Left to prove: X." after a step that leaves one goal the sentence has not named. */
export function leftSay(target: Formula, decl?: StepContext['decl']): Say {
	return end([text('Left to prove: '), ...goalWords(target, decl)]);
}

/** One line of what is known: an object with its type, a fact with its statement. */
export function knownLine(name: string, type: Formula, inst?: boolean): Say {
	if (inst) return [math(type)];
	// a name Lean made up is no name a reader can use: the object is said by its type
	if (MADE.test(name)) return [text('a value with no name, of type '), math(type)];
	return [code(name), text(' : '), math(type)];
}

/**
 * A value as words where Lean's own spelling is not mathematics: a function
 * `fun x => body` is "the function that sends x to body".
 */
function valueSay(v: string): Say {
	const m = /^fun\s+([^=]+?)\s*(?:=>|↦)\s*([\s\S]+)$/u.exec(v.trim());
	if (!m) return [math(v)];
	const names = m[1]
		.replace(/[(){}]|:[^)]*$/gu, ' ')
		.split(/\s+/u)
		.filter(Boolean);
	if (/:/u.test(m[1]) || !names.length) return [math(v)];
	return [
		text(`the function that sends `),
		...list(names.map((n) => [math(n)])),
		text(' to '),
		math(m[2])
	];
}

/** After a claim proved by turning it around (`le_of_not_ge fun h => …`): what is now enough. */
export function enoughSay(expected: string, by?: string): Say {
	const t = expected.trim();
	const so: Say = by ? [text('By '), code(by), text(', it is enough')] : [text('So it is enough')];
	if (t === 'False') return [...so, text(' to show that this leads to something false.')];
	return [...so, text(' to show that '), ...prop(bare(t.slice(1).trim())), text(' cannot be.')];
}

/** A known fact on its line: "pp: p is prime", or Lean's statement where there are no words for it. */
export function knownFact(name: string, type: Formula): Say {
	if (MADE.test(name)) return [text('a fact with no name: '), ...prop(type)];
	return [code(name), text(': '), ...prop(type)];
}

// ---------------------------------------------------------------- how a proof moves (a trial)

/** The words of the trial picture of how a proof moves (`/shape/<file>`, briefShape.md). */
export const SHAPE = {
	title: 'How this proof moves',
	caption:
		'Read from top to bottom, one row for each step. On the left, each fact at the row where the proof comes to know it. On the right, what is left to prove, each time it changes. A line runs from a fact to the step that uses it. The proof is finished when nothing is left on the right.',
	known: 'What is known',
	step: 'The step',
	left: 'What is left to prove',
	start: 'At the start',
	nothingLeft: 'Nothing left',
	/** In a claim's box that the same Lean line proves: the tick, said. */
	closedHere: 'Proved on this same line: nothing is left to prove here.',
	/** Added to the caption when the proof has a claim that crosses. */
	crossing:
		'A claim begins on the right, as something to prove. When it is proved it crosses to the left, as something known.',
	claim: 'Claim',
	caseWord: 'Case',
	/** A part of a split that neither the reading nor Lean names: its place. */
	partOf: (k: number, n: number) => `Part ${k} of ${n}`,
	/** The key over the first proof of a page in the view "Lean and picture" (PicKey.svelte): what the lanes are. */
	keyBeside: 'Beside each step: what is known on the left, what is left to prove on the right.',
	/** The same, where the screen is narrow and the picture's rows stand under their Lean. */
	keyStacked: 'Under each step: what is known, then what is left to prove.',
	/** At "Steps", under what the lanes are: the statement is not drawn after every step (shape/marks.ts, thinned). */
	keyThinned:
		'At “Steps”, a step that changes only a piece of the statement, or leaves it as it was, is drawn by its word alone; the next statement drawn marks what changed since then, unless too much of it changed to mark. “Steps and reasons” draws the statement after every step.',
	/** The key's words beside each sample, drawn as the picture draws it. */
	keyUses: 'Fact used here',
	keyCrossing: 'Claim proved',
	keyWaits: 'Part waiting',
	keyWent: 'Goes next',
	keyCame: 'Came here',
	/** Beside the sample of "Nothing left": what the tick says, alone and in a box. */
	keyDone:
		'Nothing is left to prove in this part: it is done. A tick in the corner of a box says the same Lean line that wrote the box proved it.',

	waiting: (n: number) => (n === 1 ? '1 part waits' : `${n} parts wait`),
	/** Beside a step whose term holds small checks that have no rows at "Steps" (`(by norm_num1)`). */
	checks: (n: number) =>
		n === 1 ? 'with one small check by Lean' : `with ${COUNTS[n] ?? n} small checks by Lean`,
	provedHere: 'Proved here, so now known.',
	/** Over a fact a `suffices` supposes: known inside the claim beside it, proved nowhere yet. */
	supposedHere: 'Supposed here, to prove the claim beside it.',
	/** Over the fact a case of an induction may use: the statement for a smaller value. */
	hypothesis: 'Induction hypothesis',
	showWhole: 'Show the whole statement',
	notice:
		'A trial picture, not linked from the site: it is here to be judged on real proofs. It is drawn from Lean’s record of each step.',
	none: 'This file has no proofs with steps to draw.',
	notWorth:
		'On the reading page this picture is not drawn for this proof: it is too long or too wide to help, or it has nothing to show.',
	again:
		'The same kind of picture as above: what is known on the left, what is left to prove on the right.',
	cut: '(cut short: press to show the whole statement)',
	narrow:
		'The picture does not fit a screen this narrow. Turn the phone on its side, or open the page on a wider screen.'
};
