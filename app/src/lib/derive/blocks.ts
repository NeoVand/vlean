/**
 * A file's source cut into blocks, in order, for the page that shows the Lean
 * and its reading side by side (`design/side-by-side.md`).
 *
 * A block is whole lines of the source: every line is in exactly one block, so
 * the blocks' texts joined give the source back. A block starts where one thing
 * starts at the beginning of a line: a comment, a command, a declaration's
 * statement, a step of a proof. A step that starts in the middle of a line
 * another block already holds is read in that block (one block, two readings).
 * Blank lines belong to the block before them.
 */
import type { Comment, Declaration, LeanFile } from './schema';
import type { ProofModel, Row } from './types';

export type BlockKind =
	/** The file's own prose: `/-! … -/`. */
	| 'moduleDoc'
	/** A declaration's docstring, `/-- … -/`. */
	| 'doc'
	/** An author's comment, `--` or `/- … -/`. */
	| 'comment'
	/** A line that is not a declaration: `import`, `open`, `namespace`, `end`… */
	| 'command'
	/** A declaration of the file the data has not read (no model). */
	| 'other'
	/** A declaration's statement (and, when it has no steps, its whole body). */
	| 'statement'
	/** One step of a proof. */
	| 'step';

export interface Block {
	kind: BlockKind;
	/** First and last line, 1-based, inclusive. */
	from: number;
	to: number;
	/** The block's exact source, its final line break included (none at the file's end). */
	text: string;
	/** The declaration the block belongs to, when the data reads it. */
	decl?: string;
	/** The steps read in this block, in source order: the first starts the block, others start inside it. */
	rows: Row[];
	/** How deep in its proof: 0 for a statement, 1 for a proof's own steps. */
	depth: number;
	/** The comment the block is, for comment kinds. */
	comment?: Comment;
	/** A statement whose declaration has no steps in the data: its body has no reading. */
	bodyUnread?: boolean;
	/** For `command` and `other`: the first word of its first line. */
	word?: string;
}

interface Cut {
	line: number;
	kind: BlockKind;
	decl?: string;
	row?: Row;
	depth: number;
	comment?: Comment;
	bodyUnread?: boolean;
	word?: string;
}

/** The steps of a model in source order, nesting flattened, side proofs included. */
export function stepsOf(rows: Row[]): Row[] {
	const out: Row[] = [];
	const walk = (rs: Row[]) => {
		for (const r of rs) {
			out.push(r);
			for (const s of r.side ?? []) walk(s.children);
			walk(r.children);
		}
	};
	walk(rows);
	return out.filter((r) => r.range).sort((a, b) => a.range![2] - b.range![2]);
}

const DECL_WORD =
	/^(?:@\[|private\b|protected\b|noncomputable\b|nonrec\b|partial\b|unsafe\b|theorem\b|lemma\b|def\b|abbrev\b|instance\b|example\b|structure\b|class\b|inductive\b|alias\b|opaque\b|axiom\b|irreducible_def\b|notation\b|infix[lr]?\b|prefix\b|postfix\b|macro\b|syntax\b|elab\b|attribute\b|scoped\b|local\b)/u;

/** Cut a file into blocks. `models` are the data's declarations with their proofs. */
export function blocksOf(data: LeanFile, models: ProofModel[]): Block[] {
	const lines = data.source.split('\n');
	const n = lines.length;
	/** What each line is already part of: a comment, an extracted declaration. */
	const owner: (string | null)[] = new Array(n + 2).fill(null);
	const cuts = new Map<number, Cut>();
	const cut = (c: Cut) => {
		if (!cuts.has(c.line)) cuts.set(c.line, c);
	};
	/** Readings that start mid-line: the line they start on. */
	const extra: { line: number; row: Row }[] = [];

	const comments = [...(data.comments ?? [])].sort((a, b) => a.range[2] - b.range[2]);
	const declOf = new Map<Declaration, ProofModel>(models.map((m) => [m.decl, m]));

	// comments that start a line: a block each
	for (const c of comments) {
		const [l0, c0, , l1] = c.range;
		if (lines[l0 - 1].slice(0, c0).trim() !== '') continue; // a comment after code stays with it
		const kind: BlockKind =
			c.kind === 'moduleDoc' ? 'moduleDoc' : c.kind === 'doc' ? 'doc' : 'comment';
		cut({ line: l0, kind, depth: 0, comment: c });
		for (let l = l0; l <= l1; l++) owner[l] = 'comment';
	}

	// the declarations the data reads
	for (const d of data.declarations) {
		const m = declOf.get(d);
		const [l0, , , l1] = d.range;
		// the statement starts after the docstring, if the declaration's range holds it
		let start = l0;
		while (start <= l1 && owner[start] === 'comment') start++;
		for (let l = start; l <= l1; l++) if (owner[l] !== 'comment') owner[l] = d.name;
		const steps = m ? stepsOf(m.rows) : [];
		cut({ line: start, kind: 'statement', decl: d.name, depth: 0, bodyUnread: !steps.length });
		for (const r of steps) {
			const [rl, rc] = r.range!;
			const pre = lines[rl - 1].slice(0, rc);
			// a bullet `·` before a step is the step's own mark
			if (/^\s*(?:·\s*)?$/u.test(pre) && rl > start && !cuts.has(rl))
				cut({ line: rl, kind: 'step', decl: d.name, row: r, depth: r.depth + 1 });
			else extra.push({ line: rl, row: r });
		}
	}

	// lines that are neither: a block from each line that starts at the margin
	for (let l = 1; l <= n; l++) {
		if (owner[l] || cuts.has(l)) continue;
		const t = lines[l - 1];
		if (!t.trim() || /^\s/u.test(t)) continue;
		const word = /^\S+/u.exec(t)![0];
		cut({ line: l, kind: DECL_WORD.test(t) ? 'other' : 'command', depth: 0, word });
	}
	// the file's first line always starts a block
	const sorted = [...cuts.keys()].sort((a, b) => a - b);
	if (!cuts.has(1)) {
		cuts.set(1, { line: 1, kind: 'command', depth: 0 });
		sorted.unshift(1);
	}

	const blocks: Block[] = [];
	for (let i = 0; i < sorted.length; i++) {
		const c = cuts.get(sorted[i])!;
		const from = c.line;
		const to = (sorted[i + 1] ?? n + 1) - 1;
		const text = lines.slice(from - 1, to).join('\n') + (to < n ? '\n' : '');
		const b: Block = {
			kind: c.kind,
			from,
			to,
			text,
			rows: c.row ? [c.row] : [],
			depth: c.depth
		};
		if (c.decl) b.decl = c.decl;
		if (c.comment) b.comment = c.comment;
		if (c.bodyUnread) b.bodyUnread = true;
		if (c.word) b.word = c.word;
		blocks.push(b);
	}
	// a step that starts mid-line is read in the block that holds its line
	for (const e of extra) {
		const b = blocks.find((x) => x.from <= e.line && e.line <= x.to);
		if (b) b.rows.push(e.row);
	}
	for (const b of blocks) b.rows.sort((a, x) => a.range![2] - x.range![2]);
	return blocks;
}
