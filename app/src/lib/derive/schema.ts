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
	[extra: string]: unknown;
}

export interface Declaration {
	name: string;
	kind: string;
	range: Range;
	type: string;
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
	[extra: string]: unknown;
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
		// a `notation` is elaborated into a parser declaration: faithful, but not something to read
		declarations: (d.declarations ?? [])
			.filter((x) => !NOTATION_TYPES.has(x.type))
			// in source order: the extractor lists unnamed examples after the named declarations
			.sort((a, b) => a.range[2] - b.range[2]),
		// steps of an abandoned attempt are not rows (for now; how to show them is open)
		tacticSteps: (d.tacticSteps ?? []).filter((s) => !s.discarded)
	} as LeanFile;
}
