import type { Declaration, LeanFile, Range, Span, Term } from './schema';
import type { Chain } from './chain';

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
	| 'chain'
	| 'split'
	| 'machine'
	| 'restate'
	| 'contradiction'
	| 'sorry'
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
	'chain',
	'split',
	'machine',
	'restate',
	'contradiction',
	'sorry',
	'unknown'
];

/** Where the author supplied something the goal did not determine. */
export type Choice = 'witness' | 'definition' | 'splitOn' | 'induction' | 'reduction' | 'claim';

/** A piece of Lean's printed text, with the subranges (codepoint offsets) Lean's diff marked. */
export interface Formula {
	text: string;
	spans?: Span[];
	/** The tagged pieces of the text (schema 3), when the extractor gave them for exactly this text. */
	terms?: Term[];
	/**
	 * Pieces read from the printed text by its operators alone (`reading/infix.ts`), for a
	 * statement Lean gave none for: used only when the file holds no pieces for the same text.
	 */
	read?: Term[];
	/** What it was before the step drawn (was.ts): shown on pointing at a changed part. */
	was?: Was;
}

/** A statement before the step that changed it (was.ts). */
export interface Was {
	/** The whole statement before. */
	text: string;
	/** The changed parts before, paired one to one with the marked parts after; none when they cannot be. */
	parts?: string[];
	/**
	 * How the two are known to be one: Lean's diff of the same hypothesis or goal, the
	 * proof term's record (`replaces`), or only that they have the same name.
	 */
	how: 'diff' | 'term' | 'sameName';
}

/** A compact `name : type` line for a local the step added. */
export interface FactLine {
	name: string;
	type: Formula;
	value?: string;
	isProp: boolean;
	/** An instance argument that is a proposition: a condition, shown without its made-up name. */
	inst?: boolean;
	/** Name of the hypothesis this one replaces (changes), when the data links them and the name is kept. */
	replaces?: string;
	/**
	 * Name of the hypothesis this one was made from under a new name: it is added, not a
	 * change of the other (defect 93); the row says where it came from.
	 */
	madeFrom?: string;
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
	| {
			k: 'name';
			s: string;
			/** The constant it resolves to, when it is a library fact. */ full?: string;
			/** A lemma reached from it by field notation (`.symm`), with its own card. */
			suffix?: { text: string; full: string };
	  }
	| {
			k: 'code';
			s: string;
			/** Hypotheses the code names: each occurrence is a handle on its thread. */
			handles?: string[];
	  };

/** A library fact a step used: the name the author wrote resolved to Lean's constant. */
export interface FactChip {
	name: string;
	full: string;
	/** Named by the step, not in the proof term it built (Lean's record). */
	notInTerm?: boolean;
	/** A lemma reached from this one by field notation (`.symm`), with its own card. */
	suffix?: { text: string; full: string };
	/** A rewrite with a definition's own equations: which ones it used (Lean's `X.eq_N`). */
	equations?: string[];
}

/** A step the author wrote; the header of a branch block; the header of a side proof. */
export type RowRole = 'step' | 'header' | 'side';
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
	/** The step opens its first `using` fact into parts (`obtain … := h`): the row says "from", not "using". */
	opens?: boolean;
	/** Hint terms given to automation, or rewrite rules, as written. */
	hints: string[];
	/** A rewrite's rules, one per hint when Lean's per-rule nodes match them: the constant each names. */
	hintRules?: (FactChip | null)[];
	/** A rewrite opened into a derivation: one chain per thing it changed (`design/chain.md`). */
	chains?: Chain[];
	/** How many rules the rewrite applied, from the per-rule nodes. */
	rewrites?: number;
	/** How many lemma applications the row's term nests, one inside another (its chain's reasons). */
	lemmas?: number;
	/**
	 * A nested application, folded: what each proof fed to the outermost lemma
	 * proves, in the form the lemma accepted ("from A and B").
	 */
	from?: Formula[];
	/**
	 * A `calc` block: what it proves (and was accepted as), how many links it has,
	 * and the chain's first line (the first relation's left side), which belongs to
	 * the block, not to its first link.
	 */
	calc?: { proves: Formula; expected?: Formula; links: number; start?: Formula };
	/** A link of a `calc` block: this row is the link's justification. */
	link?: CalcLink;
	/** What the row has to show, typed, when the record gives it with its pieces. */
	target?: Formula;
	flags: Choice[];
	caseTag?: string;
	/** Case tag of the arm this row alone makes up (an arm of `induction … with`, a goal of `<;>`). */
	arm?: string;
	/**
	 * The case's header, for the reading only, when its one step is written below its
	 * bar (`| succ k ih =>` alone on its line): the bar's line is read on its own. It is
	 * not a part of the tree (the picture and the outline draw the step alone).
	 */
	armHead?: Row;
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
	/** Sibling blocks whose bodies have the same Lean text: one deck. */
	same?: { lead: string; size: number; index: number; members: string[] };
	/**
	 * Side proofs: `by` blocks written inside a term argument of this step
	 * (`lt_of_lt_of_le (by norm_num1) x_large`). Each is a `side` header row
	 * whose children are the side proof's rows. They are not `children`.
	 */
	side?: Row[];
	/** The block's whole proof is its one child (one automation step or one fact): read as one row. */
	inline?: boolean;
	/** The stated type is exactly the enclosing claim or the declaration's type. */
	restates?: boolean;
	/** Mvar ids of the goals this step produced (tactic rows). */
	producedMvars?: string[];
	/** Mvar id of the goal this row works on. */
	goalMvar?: string;
	/** Produced goals that the branch blocks after this row take up, one each. */
	below?: number;
	/** Term step whose context and expected type are the state after this row. */
	stateTerm?: number;
	/** Locals the row's term read (term rows). */
	usedFVars?: string[];
	/** Constants in the row's term (term rows), from its anatomy. */
	usedConstants?: string[];
}

/** A link of a `calc` block, split at its relation's sign (the text between its two sides). */
export interface CalcLink {
	/** Its number in the block, from 1, and how many links the block has. */
	k: number;
	of: number;
	relation: Formula;
	/** The left side: the first link's is the block's first line. */
	lhs: Formula | null;
	sign: Formula | null;
	/** The right side; the whole relation when it has no two sides. */
	rhs: Formula;
}

export interface ProofModel {
	/** The extractor file the model was built from. */
	data: LeanFile;
	decl: Declaration;
	mode: 'tactic' | 'term' | 'none';
	/** The statement exactly as Lean prints it. */
	statement: string;
	/** The target of the proof's initial goal: what is to show once the givens are granted. */
	conclusion: string | null;
	/** Where the proof starts: the initial goal (tactic proofs) or the body term (term proofs). */
	start: { goal?: string; term?: number } | null;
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
