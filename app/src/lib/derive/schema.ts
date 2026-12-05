/**
 * Types for the extractor's JSON, schema `vlean-spike/2` (see `spike/README.md`).
 *
 * Every field the reader does not need yet is still typed loosely, and the
 * index signatures on the top-level objects let a later, richer schema
 * (`vlean-spike/3`) add optional fields without breaking the loader.
 */

/** [startLine, startCol, startByte, stopLine, stopCol, stopByte]; lines 1-based, cols in codepoints. */
export type Range = [number, number, number, number, number, number];

export interface Span {
	s: number;
	e: number;
	tag: string;
}

/** One tagged piece of a printed formula (schema 3); [s, e) are codepoint offsets, outer first. */
export interface Term {
	s: number;
	e: number;
	k: 'fvar' | 'bound' | 'const' | 'lit' | 'sort' | 'mvar' | 'sub' | (string & {});
	ref?: string;
	head?: string;
	type?: string;
	/** For `/`, `-`, `%` on ℕ and ℤ: the function Lean runs (`Nat.div`, `Int.emod`, …). */
	impl?: string;
}

/** The logical shape of a proposition, read off the connectives Lean prints (schema 3). */
export type Skeleton =
	| { k: 'forall'; binders: SkeletonBinder[]; body: Skeleton }
	| { k: 'implies'; premises: Skeleton[]; body: Skeleton }
	| { k: 'exists'; binders: SkeletonBinder[]; body: Skeleton }
	| { k: 'and' | 'or'; args: Skeleton[] }
	| { k: 'iff'; args: Skeleton[] }
	| { k: 'not'; arg: Skeleton }
	| { k: 'leaf'; text: string };

export interface SkeletonBinder {
	name: string;
	type: string;
	binder?: string;
	prop: boolean;
	bound?: string;
	/** false: Lean's print does not show the name (`[Fact p]`, `∃ (_ : a ∈ s)`); it is never shown. */
	nameShown?: boolean;
	/** Round 9b: Lean made the name up (the `inst` of `[Size α]`): the one test of whose name it is. */
	inaccessible?: boolean;
}

export interface Comment {
	range: Range;
	kind: 'line' | 'block' | 'doc' | 'moduleDoc' | (string & {});
	text: string;
}

export interface Tower {
	total: number;
	theorems: number;
	definitions: number;
	other: number;
	axioms: string[];
	layers: number;
	areas?: [string, number][];
	/** Things per layer (0 is the foot) and library area: `rows[layer][area]`. */
	profile?: { areas: string[]; rows: number[][] };
	/**
	 * Statement only: its things counted at their layers in the full tower, with the
	 * full profile's rows and columns; each cell at most the full tower's cell.
	 */
	inAll?: { rows: number[][] };
}

/**
 * A statement with its typed pieces (schema 3, round 4): a `calc` step's
 * relation, what a `calc` block proves. `lhs`, `rhs`: the codepoint ranges of
 * its last two explicit arguments, the one printed first as `lhs`; the sign is
 * the text between them.
 */
export interface Relation {
	text: string;
	spans: Span[];
	terms: Term[];
	head?: string;
	lhs?: [number, number];
	rhs?: [number, number];
}

/** One step of a `calc` block, as written: `_ ≤ c := proof`. */
export interface CalcStep {
	range: Range;
	proofRange?: Range;
	proofKind?: 'term' | 'by';
	/** The justification: its term step, or the tactic step of its `by` block. */
	proof?: { table: 'termSteps' | 'tacticSteps'; id: number };
	/** The statement the step proves, with the `_` filled. */
	relation?: Relation;
}

export interface Calc {
	steps: CalcStep[];
	/** Term mode: the type of the block, and its expected type. */
	proves?: Relation;
	expected?: Relation;
	/** Tactic mode: the goal it closes. */
	goal?: string;
}

/** A `match` that takes a term apart (`let ⟨a, h⟩ := e`, `fun ⟨a, h⟩ ↦ …`, a written `match`). */
export interface Destructure {
	discriminants: { range?: Range; termStep?: number }[];
	alternatives: {
		patterns: Range[];
		/** The pattern's variables, in order: ids into `hyps`. */
		introduced: string[];
		rhsRange?: Range;
		rhsTermStep?: number;
	}[];
}

/** What Lean records about a tactic syntax kind; nothing composed by the extractor. */
export interface TacticDoc {
	/** False for the structural nodes of a tactic block; such an entry has no other field. */
	tactic: boolean;
	name?: string;
	nameSource?: string;
	altOf?: string;
	doc?: string;
	docOf?: string;
	tags?: string[];
}

export interface Hyp {
	userName: string;
	inaccessible: boolean;
	type: string;
	value?: string;
	isProp: boolean;
	isInstImplicit: boolean;
	isImplementationDetail: boolean;
	isAuxDecl: boolean;
	typeTerms?: Term[];
	valueTerms?: Term[];
	typeTermsText?: string;
	valueTermsText?: string;
	[extra: string]: unknown;
}

export type HypOverride = { fvarId: string; userName: string } | { fvarId: string; hyp: Hyp };

export interface Goal {
	mvarId: string;
	caseTag?: string;
	type: string;
	hyps: string[];
	hypOverrides?: HypOverride[];
	targetSpans?: Span[];
	targetTerms?: Term[];
	targetTermsText?: string;
	targetSkeleton?: Skeleton;
	[extra: string]: unknown;
}

export interface AnatomyArg {
	idx: number;
	binder: string;
	kind: 'newGoal' | 'hole' | 'hyp' | 'bound' | 'term' | (string & {});
	ref?: string;
	text?: string;
	size?: number;
	head?: string;
	headKind?: string;
	args?: AnatomyArg[];
	/** Binder names of a function argument, and its body. */
	lambda?: string[];
	body?: AnatomyArg;
	/** The argument is a proof; `prop` what it proves, `expected` what it was accepted as. */
	isProof?: boolean;
	prop?: string;
	expected?: string;
	/** Indices into the file's `props`: Lean's pieces of `prop` and of `expected` (data round 11). */
	propAt?: number;
	expectedAt?: number;
	[extra: string]: unknown;
}

export interface Anatomy {
	goal?: string;
	headKind: string;
	head?: string;
	args: AnatomyArg[];
	usedFVars: string[];
	constants: number[];
	size: number;
	text?: string;
	derived?: { newFVar: string; fromFVars: string[] }[];
	isProof?: boolean;
	prop?: string;
	propAt?: number;
	expectedAt?: number;
	[extra: string]: unknown;
}

/** A statement's printed pieces, in the file's `props` table (data round 11). */
export interface PropPieces {
	text?: string;
	terms?: Term[];
	spans?: Span[];
	head?: string;
	[extra: string]: unknown;
}

export interface GoalDiffHyp {
	fvarIds: string[];
	names: string[];
	inserted?: boolean;
	removed?: boolean;
	type: string;
	spans: Span[];
}

export interface GoalDiff {
	mvarId: string;
	inserted?: boolean;
	removed?: boolean;
	type: string;
	spans: Span[];
	hyps: GoalDiffHyp[];
}

export interface Diff {
	before: GoalDiff[];
	after: GoalDiff[];
}

export interface Replace {
	newFVar: string;
	oldFVar: string;
	basis: 'proofTerm' | 'fvarAlias' | 'sameName' | (string & {});
	heuristic: boolean;
}

export interface TacticStep {
	id: number;
	/** Part of an abandoned attempt (`first | a | b`): not a step of the proof Lean kept. */
	discarded?: boolean;
	parentId: number | null;
	parentTacticId: number | null;
	depth: number;
	range: Range | null;
	original: boolean;
	kind: string;
	elaborator: string;
	goalsBefore: string[];
	goalsAfter: string[];
	assigned: string[];
	dropped: string[];
	produced: string[];
	anatomy: number[];
	replaces: Replace[];
	diff?: number;
	isSeqItem: boolean;
	isContainer: boolean;
	/** On a tactic `calc`. */
	calc?: Calc;
	[extra: string]: unknown;
}

export interface TermStep {
	id: number;
	parentId: number | null;
	parentTacticId: number | null;
	range: Range | null;
	original: boolean;
	kind: string;
	elaborator: string;
	expectedType: string | null;
	type: string;
	headConst: string | null;
	ctx: string[];
	ctxOverrides?: HypOverride[];
	anatomy: number;
	/** Its type is a proposition. */
	isProof?: boolean;
	destructure?: Destructure;
	calc?: Calc;
	[extra: string]: unknown;
}

export interface Declaration {
	name: string;
	kind: string;
	range: Range;
	type: string;
	/** What every printed piece of `type` is (spike/README.md: a declaration's own statement). */
	typeTerms?: Term[];
	valueConstants?: string[];
	typeConstants?: string[];
	doc?: string;
	skeleton?: Skeleton;
	tower?: { all: Tower; statement: Tower };
	/** The value contains `sorry`. */
	sorry?: boolean;
	[extra: string]: unknown;
}

export interface Message {
	severity: string;
	pos: [number, number];
	text: string;
}

export interface ConstantInfo {
	type: string;
	binders: [string, [string, string]][];
	/** Richer data (schema 3): theorem, definition, structure, … */
	kind?: string;
	doc?: string;
	/** Absent when declared in the same file. */
	module?: string;
	/** What every printed piece of `type` is (data round 11): for a statement that holds a power,
	 * a root, a division, a natural subtraction, a sum or product, an absolute value, a floor or
	 * ceiling, a binomial or a factorial. */
	typeTerms?: Term[];
	typeSpans?: Span[];
}

export interface LeanFile {
	schema: string;
	file: string;
	leanVersion: string;
	source: string;
	stats: Record<string, number>;
	declarations: Declaration[];
	messages: Message[];
	goals: Record<string, Goal>;
	hyps: Record<string, Hyp>;
	constants: Record<string, ConstantInfo>;
	constantNames: string[];
	anatomies: Anatomy[];
	diffs: Diff[];
	fvarAliases?: { id: string; baseId: string; userName: string }[];
	tacticSteps: TacticStep[];
	termSteps: TermStep[];
	comments?: Comment[];
	/** One entry per tactic syntax kind of the file. */
	tactics?: Record<string, TacticDoc>;
	/** One entry per `_` written as a term: what Lean put there (data round 10). */
	placeholders?: Placeholder[];
	/** Statements with Lean's pieces, by index (anatomy nodes' `propAt`, `expectedAt`). */
	props?: PropPieces[];
	[extra: string]: unknown;
}

/** A `_` written as a term, and what Lean filled it with. */
export interface Placeholder {
	range: [number, number, number, number, number, number];
	filled: boolean;
	/** What Lean put there; null for a proof (its `type` says what it proves). */
	term: { text: string; terms?: Term[]; spans?: Span[] } | null;
	type: string;
	/** Lean's pieces of `type` (data round 11). */
	typeTerms?: Term[];
	typeSpans?: Span[];
	isProof: boolean;
	/** The term step it stands in, and the tactic step, if any. */
	parent: number | null;
	parentTactic: number | null;
}

export const SUPPORTED_SCHEMAS = ['vlean-spike/2', 'vlean-spike/3'];

/** The types Lean gives the declarations a `notation` command makes. */
const NOTATION_TYPES = new Set(['Lean.ParserDescr', 'Lean.TrailingParserDescr']);

/** Checks the few things the reader cannot do without; anything else is optional. */
export function asLeanFile(raw: unknown): LeanFile {
	const d = raw as Partial<LeanFile> | null;
	if (!d || typeof d !== 'object') throw new Error('Not a vlean extractor file.');
	if (typeof d.schema !== 'string' || !d.schema.startsWith('vlean-spike/'))
		throw new Error(`Unknown schema ${String(d.schema)}.`);
	for (const key of ['source', 'declarations', 'goals', 'hyps', 'tacticSteps'] as const) {
		if (d[key] === undefined) throw new Error(`Missing field "${key}".`);
	}
	return {
		messages: [],
		constants: {},
		constantNames: [],
		anatomies: [],
		diffs: [],
		termSteps: [],
		stats: {},
		...d,
		// a `notation` is elaborated into a parser declaration: kept when the data says which
		// command made it (its page is the Lean text), else not something to read
		declarations: (d.declarations ?? [])
			.filter(
				(x) =>
					!NOTATION_TYPES.has(x.type) ||
					!!(x.info as { syntaxCommand?: string } | undefined)?.syntaxCommand
			)
			// in source order: the extractor lists unnamed examples after the named declarations
			.sort((a, b) => a.range[2] - b.range[2]),
		// steps of an abandoned attempt are not rows (for now; how to show them is open)
		tacticSteps: (d.tacticSteps ?? []).filter((s) => !s.discarded)
	} as LeanFile;
}
