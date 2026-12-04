import type { Declaration, Range, Span } from './schema';

/** What a step does, read from its measured effect and refined by its syntax kind. */
export type Move =
	| 'take'
	| 'suppose'
	| 'choose'
	| 'claim'
	| 'known'
	| 'define'
	| 'use'
	| 'rewrite'
	| 'split'
	| 'machine'
	| 'restate'
	| 'contradiction'
	| 'unknown';

export const MOVES: Move[] = [
	'take',
	'suppose',
	'choose',
	'claim',
	'known',
	'define',
	'use',
	'rewrite',
	'split',
	'machine',
	'restate',
	'contradiction',
	'unknown'
];

/** Where the author supplied something the goal did not determine. */
export type Choice = 'witness' | 'definition' | 'splitOn' | 'induction' | 'reduction' | 'claim';

/** A piece of Lean's printed text, with the subranges (codepoint offsets) Lean's diff marked. */
export interface Formula {
	text: string;
	spans?: Span[];
}

/** A compact `name : type` line for a local the step added. */
export interface FactLine {
	name: string;
	type: Formula;
	value?: string;
	isProp: boolean;
	/** Name of the hypothesis this one replaces, when the data links them. */
	replaces?: string;
	/** True when that link is the infoview's same-name heuristic. */
	heuristic?: boolean;
}

/** One produced goal of a step that split the work. */
export interface CaseLine {
	tag?: string;
	added: FactLine[];
	target: Formula;
}

/** A segment of a row's phrase: a phrasebook word, Lean's printed text, or a name. */
export type Seg =
	| { k: 'word'; s: string }
	| { k: 'expr'; f: Formula }
	| { k: 'name'; s: string }
	| { k: 'code'; s: string };

/** A library fact a step used: the name the author wrote resolved to Lean's constant. */
export interface FactChip {
	name: string;
	full: string;
}

export type RowRole = 'step' | 'header';
export type RowOrigin = 'tactic' | 'term' | 'branch';

export interface Row {
	id: string;
	origin: RowOrigin;
	role: RowRole;
	/** The extractor's step id, if the row is a step. */
	stepId?: number;
	/** Lean syntax kind, as recorded. */
	kind: string;
	/** Short Lean keyword for the tag. */
	tag: string;
	range: Range | null;
	/** The exact Lean source of the step (continuation lines dedented). */
	lean: string;
	move: Move | null;
	phrase: Seg[];
	/** Facts the step added, as compact lines. */
	lines: FactLine[];
	/** The goals a splitting step produced. */
	cases: CaseLine[];
	/** The claim(s) after the step, when it changed the claim and left goals open. */
	after: Formula[];
	closes: boolean;
	/** Library facts used, head first. */
	facts: FactChip[];
	/** Hypotheses (propositions) the step read. */
	using: string[];
	/** Hint terms given to automation, or rewrite rules, as written. */
	hints: string[];
	flags: Choice[];
	caseTag?: string;
	/** Case tag of the arm this row alone makes up (an arm of `induction … with`, a goal of `<;>`). */
	arm?: string;
	/** What this row proves, for blocks and the "still to show" chain. */
	label: Formula | null;
	/** Goal key the step worked on, for the board. */
	goal?: string;
	children: Row[];
	parentId: string | null;
	depth: number;
	/** Number of step rows inside, recursively. */
	weight: number;
	/** Steps folded into this row: nested `a <;> b <;> c` operators read as one. */
	merged?: number[];
	/** Sibling blocks with the same shape: [position in group, group size]. */
	same?: { group: number; size: number; index: number };
}

export interface ProofModel {
	decl: Declaration;
	mode: 'tactic' | 'term' | 'none';
	/** The statement exactly as Lean prints it. */
	statement: string;
	/** Signature binders, as Lean displays the initial context. */
	given: GivenRow | null;
	rows: Row[];
	byId: Map<string, Row>;
	/** Step rows (not headers) in the whole proof. */
	steps: number;
	/** All rows, headers included. */
	totalRows: number;
	/** Source lines of the declaration from its keyword line to its end (docstring excluded). */
	sourceLines: number;
	/** Exact source of the declaration, docstring excluded. */
	source: string;
	/** Line on which `source` starts. */
	firstLine: number;
}

export interface GivenRow {
	objects: FactLine[];
	facts: FactLine[];
	instances: number;
	lean: string;
	range: Range | null;
}
