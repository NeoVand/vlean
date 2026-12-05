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
import { tokenize } from '../reading/lean-tokens';
import type { Declaration, LeanFile } from './schema';
import type { ProofModel, Row } from './types';

/** A comment as written: its kind by its opening (`/-!`, `/--`, `--` or `/-`) and its text. */
export interface BlockComment {
	kind: 'moduleDoc' | 'doc' | 'line' | 'block';
	text: string;
}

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
	comment?: BlockComment;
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
	comment?: BlockComment;
	bodyUnread?: boolean;
	word?: string;
}

/** The steps of a model in source order, nesting flattened, side proofs included. */
export function stepsOf(rows: Row[]): Row[] {
	const out: Row[] = [];
	const walk = (rs: Row[]) => {
		for (const r of rs) {
			// a case's bar on a line above its one step: read on its own line
			if (r.armHead) out.push(r.armHead);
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
	const owner = new Array<string | null>(n + 2).fill(null);
	const cuts = new Map<number, Cut>();
	const cut = (c: Cut) => {
		if (!cuts.has(c.line)) cuts.set(c.line, c);
	};
	/** Readings that start mid-line: the line they start on. */
	const extra: { line: number; row: Row }[] = [];
	/**
	 * The steps already given a place. Two declarations can hold the same step of Lean's record
	 * (the two instances of `deriving DecidableEq, Repr`; a function and the `go` of its `where`):
	 * it is read once, with the declaration that comes first.
	 */
	const placed = new Set<string>();

	const declOf = new Map<Declaration, ProofModel>(models.map((m) => [m.decl, m]));

	// comments that start a line: a block each. Read from the text itself: the
	// data records only some (not a file's licence header, not the docstrings
	// of declarations it did not read).
	const lineAt: number[] = [];
	let off = 0;
	for (const t of lines) {
		lineAt.push(off);
		off += t.length + 1;
	}
	const lineOf = (u: number) => {
		let lo = 0;
		let hi = lineAt.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (lineAt[mid] <= u) lo = mid;
			else hi = mid - 1;
		}
		return lo + 1;
	};
	let run: { cut: Cut; line: number } | null = null;
	for (const t of tokenize(data.source)) {
		if (t.kind !== 'comment' && t.kind !== 'doc') continue;
		const l0 = lineOf(t.start);
		if (data.source.slice(lineAt[l0 - 1], t.start).trim() !== '') continue; // after code: stays with it
		const l1 = lineOf(t.start + t.text.length - 1);
		const kind: BlockComment['kind'] = t.text.startsWith('/-!')
			? 'moduleDoc'
			: t.text.startsWith('/--')
				? 'doc'
				: t.text.startsWith('--')
					? 'line'
					: 'block';
		// a run of `--` lines is one comment
		if (kind === 'line' && run && run.line === l0 - 1) {
			run.cut.comment!.text += '\n' + t.text;
			run.line = l0;
			owner[l0] = 'comment';
			continue;
		}
		const bk: BlockKind = kind === 'moduleDoc' ? 'moduleDoc' : kind === 'doc' ? 'doc' : 'comment';
		const c: Cut = { line: l0, kind: bk, depth: 0, comment: { kind, text: t.text } };
		cut(c);
		run = kind === 'line' ? { cut: c, line: l0 } : null;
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
		const all = m ? stepsOf(m.rows) : [];
		// a body written as one term that Lean records as a single root step (an application,
		// `<|`, the dot, a bare name): read from its text, as a proof of one term
		const sole =
			all.length === 1 &&
			all[0].origin === 'term' &&
			!all[0].children.length &&
			/^(?:Lean\.Parser\.Term\.(?:app|proj|explicit)|ident|«term_<\|_»)$/u.test(all[0].kind);
		// a definition whose value is one term, on its own line or after `:=`: the value has no
		// steps of its own to read, so the definition and its value are one block
		const value =
			!d.isProof &&
			all.length > 0 &&
			all.every(
				(r) =>
					r.origin === 'term' &&
					!r.children.length &&
					(r.range![0] === start ||
						(r.range![0] === start + 1 &&
							/(?::=|↦|=>)\s*$/u.test(lines[start - 1].replace(/--.*$/u, ''))))
			);
		const steps = sole || value ? [] : all;
		cut({ line: start, kind: 'statement', decl: d.name, depth: 0, bodyUnread: !steps.length });
		// a body with no steps is read whole: a comment inside it (`-- apply? suggests …` above the
		// term) stays in the statement's block, so the term after it is not taken for comment
		if (!steps.length)
			for (let l = start + 1; l <= l1; l++) if (cuts.get(l)?.kind === 'comment') cuts.delete(l);
		for (const r of steps) {
			if (placed.has(r.id)) continue;
			placed.add(r.id);
			const [rl, rc] = r.range!;
			const pre = lines[rl - 1].slice(0, rc);
			// a bullet `·` before a step is the step's own mark; so is an arm's `| zero =>`
			// an `open … in` or `set_option … in` on the line above belongs to the step
			let at = rl;
			while (at - 1 > start && /^\s*(?:open|set_option)\b.*\bin\s*$/u.test(lines[at - 2])) at--;
			// a definition's value on the line after its `=>` or `:=` stays with the line it ends
			const continues = !d.isProof && /(?:=>|:=)\s*$/u.test(lines[rl - 2] ?? '');
			if (!continues && /^\s*(?:·\s*|\|[^=|]*=>\s*)?$/u.test(pre) && rl > start && !cuts.has(at))
				cut({ line: at, kind: 'step', decl: d.name, row: r, depth: r.depth + 1 });
			else extra.push({ line: rl, row: r });
		}
	}

	// lines that are neither: a block from each line that starts at the margin
	// the command block lines may still join: only blank lines stand between
	let open: Cut | null = null;
	for (let l = 1; l <= n; l++) {
		const t = lines[l - 1];
		if (owner[l] || cuts.has(l)) {
			open = null;
			continue;
		}
		if (!t.trim()) continue;
		if (/^\s/u.test(t)) {
			open = null;
			continue;
		}
		const word = /^\S+/u.exec(t)![0];
		// (`noncomputable section` and `attribute [simp] f` start with a declaration's word but are commands)
		const kind: BlockKind =
			DECL_WORD.test(t) && !/^(?:noncomputable\s+section\b|attribute\s*\[)/u.test(t)
				? 'other'
				: 'command';
		// lines of the same command in a row (`import`s, `open`s) are one block,
		// blank lines between them included
		if (kind === 'command' && open?.word === word) continue;
		const c: Cut = { line: l, kind, depth: 0, word };
		cut(c);
		open = kind === 'command' ? c : null;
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
