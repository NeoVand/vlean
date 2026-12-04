/**
 * The phrasebook: every English word the reader shows comes from this table.
 *
 * Entries are short and literal. Slots are filled only with Lean's printed
 * text (expressions, names) or with counts computed from the data. Nothing
 * here renders a predicate in English: `Nat.Prime p` stays `Nat.Prime p`.
 */
import type { FactLine, Formula, Move, Seg } from './types';

// A count and its noun are joined by a no-break space (`\u00a0`): they never part at a
// line's end ("3 links", defect 78).

export const WORDS = {
	takeAny: 'Take any',
	obtain: 'Obtain',
	suppose: 'Suppose',
	choose: 'Choose',
	claim: 'Claim',
	enough: 'Enough to show',
	let: 'Let',
	/** Opening a row. */
	By: 'By',
	/** In the middle of a row. */
	by: 'by',
	enoughAfter: 'enough to show',
	enoughBelow: (n: number) =>
		n === 1 ? 'enough to show the goal below' : `enough to show the ${n}\u00a0goals below`,
	sameWay: (n: number) => `${n} closed the same way`,
	restates: 'restates the claim',
	sideProofs: (n: number) => (n === 1 ? '1\u00a0side proof' : `${n}\u00a0side proofs`),
	sideProof: 'side proof',
	showAll: (n: number) => `show all ${n}`,
	moreArgs: (n: number) => `+${n}\u00a0more`,
	granted: 'Granted',
	/** At the foot of what is granted: what the chosen step took away (what-a-step-does.md). */
	goneWithStep: 'Gone with this step',
	madeFrom: (name: string) => `Added by this step, made from ${name}`,
	/** Pointing at a part the step changed: what it was before. */
	wasBefore: 'before this step',
	/** A fact paired with the one it replaced by its name only, not by Lean's diff. */
	pairedByName: 'paired with the fact before by its name only',
	/** Beside a goal drawn as a shape when the step changed it. */
	changedNote: 'changed',
	closedGoal: 'Closed',
	stillOpen: (n: number) => (n === 1 ? 'Still open' : `Still open, ${n}\u00a0goals`),
	startOfProof: 'At the start of the proof',
	after: 'After',
	/** On the board, at a line of a chain: the state before the rule. */
	before: 'Before',
	/**
	 * Which rule of the chain the board's state follows (after) or precedes
	 * (before the first), counted: "rewrite 2 of 3", "the first rewrite".
	 */
	ruleAt: (side: 'before' | 'after', k: number, of: number, source: string, hyp?: string) => {
		const noun = source === 'rw' ? 'rewrite' : 'step';
		const at = hyp ? ` in ${hyp}` : '';
		if (of === 1) return `the ${noun}${at}`;
		return side === 'before' ? `the first ${noun}${at}` : `${noun} ${k} of ${of}${at}`;
	},
	asLeanStates: 'as Lean states it',
	stepDef:
		'A step is one tactic or term the author wrote, drawn as one row. Case headers are not steps.',
	given: 'given',
	toShow: 'to show',
	rewriteWith: 'Rewrite with',
	rewrite: 'Rewrite',
	// the chain: a rewrite opened into a derivation
	rewrites: (n: number) => (n === 1 ? '1\u00a0rewrite' : `${n}\u00a0rewrites`),
	foldChain: 'fold',
	rightToLeft: 'right to left',
	bothSame: 'both sides are the same',
	closedBy: 'closed by',
	/** In an operator's card, before the function Lean runs for it (`Nat.div`). */
	runs: 'Lean runs',
	whichIs: 'which is',
	// a `calc` block: a chain of relations, one row per link
	chainOf: 'Chain',
	links: (n: number) => (n === 1 ? '1\u00a0link' : `${n}\u00a0links`),
	acceptedAs: 'accepted by Lean as',
	// a lemma applied to a lemma, read from the inside out
	lemmas: (n: number) => (n === 1 ? '1\u00a0lemma' : `${n}\u00a0lemmas`),
	insideOut: 'written inline; read here from the inside out',
	from: 'from',
	whichProves: 'which proves',
	inHyp: 'in',
	theGoal: 'the goal',
	moreLines: (n: number) => `… ${n}\u00a0more`,
	contrapose: 'Contrapose',
	pushNeg: 'Push negation',
	cases: (n: number) => `${n}\u00a0cases`,
	things: (n: number) => (n === 2 ? 'Two things to show' : `${n}\u00a0things to show`),
	restate: 'Restate as',
	contradiction: 'Contradiction',
	/** After `sorry` on its row: it proves nothing. */
	notProved: 'not proved',
	closed: 'closed',
	using: 'using',
	with: 'with',
	instances: (n: number) => (n === 1 ? '1\u00a0instance' : `${n}\u00a0instances`),
	steps: (n: number) => (n === 1 ? '1\u00a0step' : `${n}\u00a0steps`),
	more: (n: number) => `show ${n}\u00a0more`,
	fewer: 'show fewer',
	// threads
	threads: 'Threads',
	lean: 'Lean',
	madeAtLine: 'made at line',
	inStatement: 'in the statement',
	usedAt: 'used at',
	silentAt: (n: number) => (n === 1 ? 'silent use at' : 'silent uses at'),
	notInProof: 'not in the proof Lean built',
	/** A use named by a row's text that left no trace in the term that row built. */
	namedHere: 'named here, not in the proof Lean built',
	/** On a name's card, when the file declares it: where, with a link to its page. */
	provedHere: (line: number) => `proved in this file, line ${line}`,
	definedHere: (line: number) => `defined in this file, line ${line}`,
	/** On the card of a name Lean printed with `_root_.` (drawn without it). */
	writtenRoot: 'written',
	rootHere: 'here because another',
	rootNearer: 'is nearer',
	/** A fact or lemma named somewhere and in no step's term. */
	namedNever: 'named, never in the proof Lean built',
	namedNotInTermAt: 'named, not in the proof Lean built, at',
	/** Beside a row's chips when only some are dotted. */
	dottedMeans: 'dotted: named here, not in the proof Lean built',
	pin: 'Pin',
	unpin: 'Unpin',
	letGo: 'Let go',
	// the theme switch in the header
	theme: {
		label: 'Theme',
		system: 'System',
		light: 'Light',
		dark: 'Dark',
		next: (to: string) => `switch to ${to}`
	},
	// the list of marks, on the welcome page and in the keys panel
	marks: 'Marks',
	marksMoves: 'Steps',
	marksThreads: 'Threads',
	marksStage: 'Stage',
	marksSigns: 'Signs',
	choiceMark: 'a choice the goal did not force',
	madeMark: 'where a fact is made, or a result stated',
	useMark: 'used, by name',
	silentMark: 'used silently: in the proof Lean built, not named',
	mentionMark: 'named, not in the proof Lean built',
	deadMark: 'not in the proof Lean built',
	// the file from far away: results as threads, definitions as the file's cast
	notUsedInFile: 'not used in this file',
	/** At a row's right on a file's page: how many later declarations mention it, of any kind. */
	usedBelow: (n: number) => (n === 0 ? 'not used in this file' : `used by ${n}\u00a0below`),
	/** How that number splits, said when pointing at it. */
	usedBelowSplit: (about: number, proof: number) =>
		[about ? `${about} in its statement` : '', proof ? `${proof} only in its proof` : '']
			.filter(Boolean)
			.join(', '),
	/** A result's: used in a later proof Lean built, or named in its text only. */
	usedBelowSplitResult: (inTerm: number, nameOnly: number) =>
		[
			inTerm ? `${inTerm} in its proof` : '',
			nameOnly ? `${nameOnly} named in its proof, not in the proof Lean built` : ''
		]
			.filter(Boolean)
			.join(', '),
	/** Under a file's title, when every declaration of it shares one namespace. */
	namespace: 'namespace',
	statedAtLine: 'stated at line',
	usedIn: 'used in',
	silentIn: (n: number) => (n === 1 ? 'silent use in' : 'silent uses in'),
	namedNotInTermIn: 'named, not in the proof Lean built, in',
	usesOf: 'Uses of',

	castAbout: 'in the statement of',
	castProofOnly: 'only in the proof of',
	notMentioned: 'no later declaration mentions it',
	/** A declaration's folded parts, counted by kind: "11 constructors, 1 recursor". */
	parts: (counts: [string, number][]) =>
		counts
			.map(([k, n]) => {
				const word = k === 'def' ? 'definition' : k;
				return `${n}\u00a0${n === 1 ? word : `${word}s`}`;
			})
			.join(', '),
	noStepsRecorded: 'no proof steps recorded',
	full: 'Full',
	outline: 'Outline',
	density: 'How much to show',
	fileStrip: 'The whole file, from far away',
	/** What a declaration's link opens: a proof, a definition's body, an instance's. */
	bodyOf: (kind: string) =>
		kind === 'theorem' || kind === 'lemma' || kind === 'example'
			? 'proof'
			: kind === 'def' || kind === 'abbrev' || kind === 'opaque' || kind === 'definition'
				? 'definition'
				: kind,
	factsUsed: (n: number) => (n === 1 ? '1\u00a0fact used' : `${n}\u00a0facts used`),
	objectsMentioned: (n: number) =>
		n === 1 ? '1\u00a0object mentioned' : `${n}\u00a0objects mentioned`,
	/** The same counts where the board's heading line is short: the switch keeps its place on it. */
	factsUsedShort: (n: number) => `${n}\u00a0used`,
	objectsMentionedShort: (n: number) => (n === 1 ? '1\u00a0object' : `${n}\u00a0objects`),
	// tools
	copyLink: 'Copy link to step',
	copyLean: 'Copy Lean',
	copied: 'Copied',
	find: 'Find a name, a fact, a step',
	findKinds: { fact: 'FACT', step: 'STEP', name: 'NAME' },
	line: 'line',
	usedTimes: (n: number) => (n === 0 ? 'not used' : n === 1 ? 'used once' : `used ${n}\u00a0times`),
	stepsUsing: (n: number) => (n === 1 ? 'in 1\u00a0step' : `in ${n}\u00a0steps`),
	noMatch: 'Nothing matches.',
	// the shape of a claim: the connectives Lean prints, and nothing else
	shape: 'shape',
	forEvery: 'for every',
	bound: 'with',
	if: 'if',
	then: 'then',
	thereIs: 'there is',
	suchThat: 'such that',
	and: 'and',
	or: 'or',
	iff: 'if and only if',
	not: 'not',
	// Lean that is not a proof (design/not-a-proof.md): a definition has a thing to build and
	// things given; its page never says proof, show, claim or step
	defn: {
		/** The header's words for each kind, and the Lean word beside them. */
		heads: {
			cases: 'Definition',
			expression: 'Definition',
			type: 'A type and its forms',
			record: 'A record',
			class: 'A structure a type can have',
			instance: 'Gives a type a structure',
			notation: 'Notation',
			/** A type whose values are proofs (its sort is Prop). */
			rules: 'A statement and its rules',
			example: 'Example',
			theorem: 'Theorem',
			part: 'Part of a type'
		} as Record<string, string>,
		given: 'given',
		toBuild: 'to build',
		/** When the data gives no place to cut what it is given from what it builds. */
		itsType: 'its type',
		/** The section on why the calls of a recursive function end. */
		whyEnd: 'why the calls end',
		/** The rows of a definition's steps, for a screen reader. */
		stepsLabel: 'Steps',
		/** A table of cases: what each column and arrow is, for a screen reader. */
		casesLabel: (name: string) => `${name}, case by case`,
		formColumn: (n: number, of: number) =>
			of === 1 ? 'when the argument is' : `argument\u00a0${n} is`,
		resultColumn: 'the result',
		mapsTo: 'gives',
		/** Under a call of the function inside its own table. */
		callAt: 'at',
		partOf: 'which is part of',
		callSelf: 'the function calls itself here, at a smaller place',
		callOther: 'calls a function defined with this one',
		newThings: 'new here',
		/** A pattern's card: "a :: as is the form List.cons: head a, tail as". */
		isTheForm: 'is the form',
		/** Why the calls of a recursive function end. */
		structural: 'Calls are on smaller parts.',
		wellFounded: 'The calls end because each one is smaller in',
		/** After the dot a call of itself carries in its table: what the dot is. */
		selfSmaller: 'the definition used inside itself, each time on a smaller part of the argument',
		selfMeasure: 'the definition used inside itself. Lean was told why this ends:',
		checkedBy: 'which Lean checks by',
		together: 'defined together with',
		asWritten: 'as written',
		/** A definition by one expression: the data has its value only as written. */
		valueAsWritten: 'its value, as written',
		// a type and its forms
		forms: (n: number) => (n === 1 ? '1\u00a0form' : `${n}\u00a0forms`),
		rules: (n: number) => (n === 1 ? '1\u00a0rule' : `${n}\u00a0rules`),
		/** A type's indices: what it takes besides what it is given. */
		takes: 'takes',
		/** Where a declaration is, for one that is a single line (a notation). */
		atLine: (n: number) => `line ${n}`,
		formsLabel: (name: string) => `The forms of ${name}`,
		ofItself: (name: string) => `a ${name} inside a ${name}`,
		writtenAs: 'written',
		/** Under a name a notation stands for: "also written with ≼, from line 35 on". */
		alsoWrittenWith: 'also written with',
		fromLineOn: (n: number) => `from line\u00a0${n} on`,
		condition: 'condition',
		leanAdds: (n: number) =>
			n === 1 ? 'Lean adds 1\u00a0thing for this type' : `Lean adds ${n}\u00a0things for this type`,
		derives: 'Lean also derives',
		// a record
		data: 'Data',
		laws: 'Laws',
		extends: 'extends',
		byDefault: 'by default',
		from: 'from',
		// giving a type a structure
		gives: 'Gives',
		theStructure: 'the structure',
		fieldsFilled: 'filled in',
		byDeriving: 'Lean made it from the type’s deriving clause.',
		byTerm: 'given as one expression',
		byTactic: 'built by these steps:',
		law: 'law',
		lawAsked: 'as the structure asks it',
		lawInLean: 'proved in the Lean text',
		// a part of a type
		formOf: 'a form of',
		madeFor: 'made by Lean for',
		/** On the file's page: the sign in the margin, said in words. */
		sign: {
			theorem: 'theorem',
			example: 'example',
			cases: 'definition by cases',
			expression: 'definition',
			type: 'type',
			record: 'record',
			class: 'structure',
			instance: 'instance',
			notation: 'notation',
			part: 'part'
		} as Record<string, string>,

		/** Beside a declaration that is not a proof: where it stands in its file. */
		inFile: {
			heading: 'In this file',
			builtFrom: 'Built from',
			definedWith: 'Defined with it',
			structures: 'Its structures',
			/** A class's page: the types it is given to. */
			givenTo: 'Given to',
			facts: 'Facts about it',
			alsoUsedIn: 'Also used in',
			unused: 'Nothing later in this file mentions it',
			derived: 'derived'
		}
	},
	// the shelf
	standsOn: (n: number) => `stands on ${n.toLocaleString('en')} results`,
	read: 'Read',
	clothIs: 'The cloth colour is where the file sits in the library:',
	theArchive: 'the Archive',
	benchmarks: 'Three more, to compare',
	// what a declaration stands on: the tower, and the skyline under the shelf
	tower: {
		toSay: (n: number) => `to say it: ${n.toLocaleString('en')}`,
		toProve: (n: number) => `to prove it: ${n.toLocaleString('en')}`,
		toStateType: (n: number) => `to state its type: ${n.toLocaleString('en')}`,
		toDefine: (n: number) => `to define it: ${n.toLocaleString('en')}`,
		onAxioms: (n: number) =>
			n === 0 ? 'on no axioms' : n === 1 ? 'on 1\u00a0axiom' : `on ${n}\u00a0axioms`,
		/** After the axioms, when `sorryAx` is among them: it is not counted as one. */
		andSorry: 'and sorry',
		open: 'Show what it stands on',
		close: 'Fold the tower',
		label: (name: string) => `What ${name} stands on`,
		layer: (i: number, of: number, things: number) =>
			`layer ${i} of ${of} · ${things.toLocaleString('en')} ${things === 1 ? 'thing' : 'things'}`,
		needs: (n: number, theorem: boolean) =>
			theorem
				? `${n.toLocaleString('en')} needed to say it`
				: `${n.toLocaleString('en')} needed to state its type`,
		otherAreas: (n: number) => `${n.toLocaleString('en')} in other areas`,
		pointAt: 'Point at a layer, or focus the tower and use the arrow keys, to see what is on it.',
		axioms: 'Axioms',
		noAxioms: 'no axioms',
		other: 'other',
		thisFile: 'this file',
		howToRead: (theorem: boolean) =>
			`A thing sits one layer above the highest thing it refers to. ${theorem ? 'The theorem' : 'The declaration'} is alone at the top.`,
		goldKey: (theorem: boolean) => (theorem ? 'needed to say it' : 'needed to state its type'),
		gold: (theorem: boolean) =>
			theorem ? 'Gold: what is needed to say it.' : 'Gold: what is needed to state its type.',
		skyline: 'What each one stands on, at one scale',
		apart: 'Drawn apart, but not separate: they all stand on the same library.',
		skylineScroll: 'The towers at one scale; scroll sideways to see them all.',
		total: (n: number) => n.toLocaleString('en')
	},
	// a book's shelf: Mathematics in Lean
	book: {
		by: (authors: string[]) => `by ${authors.join(' and ')}`,
		/** A gallery file's authors, as its header names them: "by A, B and C". */
		byAll: (authors: string[]) =>
			`by ${new Intl.ListFormat('en', { type: 'conjunction' }).format(authors)}`,
		/** A gallery file's licence, as its header names it. */
		licenceOf: (l: string) => `${l} licence`,
		checked: (lean: string) =>
			`These are the book’s Lean files, as checked here with ${lean}. No file was edited.`,
		states: (toolchain: string) => `The book itself states ${toolchain}.`,
		from: 'Lean files from',
		licenceFile: 'LICENSE',
		licence: (code: string, text: string) => `Code: ${code}. Text: ${text}, not included here.`,
		source: (commit: string) => `the repository at commit ${commit.slice(0, 7)}`,
		notice: 'NOTICE',
		text: 'text',
		solutions: 'solutions',
		section: 'Section',
		solutionsOf: (title: string) => `${title}, solutions`,
		textOf: 'the section’s text file',
		solutionsFile: 'the book’s solutions'
	},
	// exercises: declarations a book's text file leaves with `sorry`
	exercise: 'exercise',
	exercises: (n: number) => (n === 1 ? '1\u00a0exercise' : `${n}\u00a0exercises`),
	leftAsExercise: 'left as an exercise',
	solutionFromBook: 'a solution from the book',
	noSolution: 'the book’s solutions file has none paired with it',
	/** A declaration that is not a proof, left with `sorry` outside a book's text (no exercise). */
	unfinished: ['Not finished: the author left', 'sorry', 'here.'] as const,
	solves: 'solves the exercise',
	solvesIn: 'from the text file',
	// Lean's own words: the card on a row's Lean tag (design/lean-words.md)
	tacticKind: 'tactic',
	leansDoc: 'Lean’s documentation',
	noDoc: 'Lean has no documentation for this',
	variantOf: 'a variant of',
	itsDoc: 'whose documentation this is',
	restOfDoc: 'the rest',
	howRead: 'how this page reads it',
	inThisProof: 'in this proof',
	// the author's words
	fromSource: 'from the source',
	/** Over the author's comment before a proof's first step, shown at the head of its rows. */
	authorsPlan: "the author's plan, from the source",
	/** A long comment, folded after four lines. */
	wholeComment: 'show all of it',
	shortComment: 'fold it',
	moduleDoc: 'module documentation, from the source',
	docOf: 'documentation of',
	// typeset
	typeset: 'Typeset',
	leanText: 'Lean text',
	// the stage
	stage: 'Stage',
	drawn: 'drawn',
	tagged: 'tagged',
	listed: 'listed',
	/** A stage with nothing drawn and nothing tagged, but facts listed: its one line. */
	nothingToDraw: 'nothing to draw here',
	/** The fixed sentence under the stage, built from the clauses that are true of the picture. */
	scale: {
		notToScale: 'Not to scale.',
		byValue: 'Plain numbers are placed by their value.',
		granted: 'Solid marks come from granted facts.',
		claim: 'Dashed gold is still to show.'
	},
	claimDrawn: 'claim drawn',
	moreNumbers: (n: number) => (n === 1 ? '1\u00a0more number' : `${n}\u00a0more numbers`),
	fewerNumbers: 'fewer numbers',
	orderAbove: 'order with the line above not known',
	relationNotKnown: 'relation not known',
	/** On a mark with several equal names, after the shortest. */
	equalNames: (n: number) => `+ ${n}\u00a0equal`,
	showSets: (n: number) =>
		n === 1 ? 'sets and maps: 1\u00a0type' : `sets and maps: ${n}\u00a0types`,
	hideSets: 'hide sets and maps',
	foldStage: 'Fold the stage',
	unfoldStage: 'Unfold the stage',
	byValue: 'by value',
	byObject: 'by object',
	inOrder: 'in order',
	groups: {
		types: 'types',
		numbers: 'numbers and elements',
		functions: 'functions',
		sets: 'sets',
		other: 'other objects'
	},
	between: 'between',
	otherFacts: 'other facts',
	noOrderLine: 'Order facts with a cycle: no line.'
} as const;

/**
 * The fixed glossary: what Lean's arithmetic on ℕ and ℤ does that school
 * arithmetic does not. Shown on the dotted mark under such an operator.
 */
export const GLOSSARY = {
	natDiv: 'Division of natural numbers rounds down.',
	natSub: 'Subtraction of natural numbers stops at 0.',
	intDiv: 'Division of integers gives an integer; the remainder is dropped.',
	intMod: 'Remainder of integers, as Lean defines it.',
	inaccessible:
		'The proof text cannot refer to this by name: Lean named it, or its name was reused.'
} as const;

/**
 * What each of our own signs means, in one sentence: given where the sign
 * stands, on pointing and on focus, and in the list of marks of the "?" panel
 * (polish.md, round 3: a sign of ours answers for itself). One source for both.
 */
export const SIGNS = {
	counts:
		'To say it: how many definitions and results its statement needs, all the way down. To prove it: how many it and its proof need. Then the axioms they rest on.',
	unused: 'Pale: a fact the chosen step did not use.',
	diamond: 'The gold diamond: here the author chose something the goal did not force.',
	turnstile: '⊢ stands before what is left to show: the goal.',
	dottedSign:
		'A dotted line under a sign: Lean’s arithmetic differs here from school arithmetic. Point at the sign to see how.',
	dagger: GLOSSARY.inaccessible
} as const;

/** Human names of the moves, for legends and counts. */
export const MOVE_NAMES: Record<Move, string> = {
	take: 'take',
	suppose: 'suppose',
	choose: 'choose',
	claim: 'claim',
	known: 'known',
	define: 'define',
	use: 'use',
	rewrite: 'rewrite',
	chain: 'chain of relations',
	split: 'split',
	machine: 'automation',
	restate: 'restate',
	contradiction: 'contradiction',
	sorry: 'sorry: not proved',
	unknown: 'no words for this step yet'
};

const w = (s: string): Seg => ({ k: 'word', s });
const e = (f: Formula | string): Seg => ({ k: 'expr', f: typeof f === 'string' ? { text: f } : f });
const n = (s: string): Seg => ({ k: 'name', s });
const c = (s: string): Seg => ({ k: 'code', s });

/** `x y : α` — consecutive objects of the same type, in Lean's binder notation. */
export function binderGroups(objects: FactLine[]): Seg[] {
	const out: Seg[] = [];
	let i = 0;
	while (i < objects.length) {
		let j = i;
		while (j + 1 < objects.length && objects[j + 1].type.text === objects[i].type.text) j++;
		const names = objects
			.slice(i, j + 1)
			.map((o) => o.name)
			.join(' ');
		if (out.length) out.push(w(','));
		out.push(e(`${names} : ${objects[i].type.text}`));
		i = j + 1;
	}
	return out;
}

export const phrase = {
	takeAny: (objects: FactLine[]): Seg[] => [w(WORDS.takeAny), ...binderGroups(objects)],
	obtain: (objects: FactLine[]): Seg[] => [w(WORDS.obtain), ...binderGroups(objects)],
	suppose: (one?: FactLine): Seg[] =>
		one
			? [w(WORDS.suppose), e({ text: `${one.name} : ${one.type.text}`, spans: shift(one) })]
			: [w(WORDS.suppose)],
	choose: (witnesses: string[]): Seg[] => [
		w(WORDS.choose),
		...witnesses.flatMap((t, i) => (i ? [w(','), e(t)] : [e(t)]))
	],
	claim: (name: string | null, type: string): Seg[] => [
		w(WORDS.claim),
		e(name ? `${name} : ${type}` : type)
	],
	enough: (type: string): Seg[] => [w(WORDS.enough), e(type)],
	known: (name: string, type: string): Seg[] => [e(`${name} : ${type}`)],
	define: (name: string, value: string | undefined, type: string): Seg[] =>
		value !== undefined
			? [w(WORDS.let), e(`${name} := ${value}`)]
			: [w(WORDS.let), e(`${name} : ${type}`)],
	/** "By {fact}"; when no library fact or hypothesis heads the term, the term as written. */
	byClosing: (fact: string | null, term: string | null = null): Seg[] =>
		fact ? [w(WORDS.By), n(fact)] : term ? [w(WORDS.By), c(term)] : [w(WORDS.By)],
	byPremises: (fact: string | null, term: string | null = null): Seg[] => [
		...phrase.byClosing(fact, term),
		w(','),
		w(WORDS.enoughAfter)
	],
	rewriteWith: (): Seg[] => [w(WORDS.rewriteWith)],
	rewrite: (): Seg[] => [w(WORDS.rewrite)],
	contrapose: (): Seg[] => [w(WORDS.contrapose)],
	pushNeg: (): Seg[] => [w(WORDS.pushNeg)],
	cases: (count: number): Seg[] => [w(WORDS.cases(count))],
	things: (count: number): Seg[] => [w(WORDS.things(count))],
	machine: (tactic: string): Seg[] => [c(tactic)],
	restate: (type: string): Seg[] => [w(WORDS.restate), e(type)],
	contradiction: (): Seg[] => [w(WORDS.contradiction)],
	unknown: (lean: string): Seg[] => [c(lean)],
	/** A block header: the target it proves. The case tag is drawn by the row itself. */
	header: (_tag: string | undefined, target: Formula): Seg[] => [e(target)],
	combinator: (lean: string): Seg[] => [c(lean)]
};

/** Spans of a hypothesis type, moved to sit after `name : `. */
function shift(f: FactLine): Formula['spans'] {
	const off = [...`${f.name} : `].length;
	return f.type.spans?.map((s) => ({ ...s, s: s.s + off, e: s.e + off }));
}
