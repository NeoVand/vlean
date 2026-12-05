/**
 * The chain: an equation at work, written the way it is written by hand. One
 * line per expression, the reason between two lines. See `design/chain.md`.
 *
 * One small model feeds one drawing. Three sources are meant to produce it:
 * a rewrite (`rw [a, b, c]`: built here, from the per-rule nodes the
 * extractor records under each rewrite), a lemma applied to a lemma
 * (`nestedChain`, from the anatomy's `prop`s), and a `calc` block, which is
 * drawn as a block of rows in the chain's alignment instead (`calc.ts`).
 *
 * Everything comes from Lean's record: the lines are the goals (or the
 * hypothesis) before the first rule and after each one; the marks are the
 * diff's spans; the reason is what the rule node names (`namedConstants`,
 * `namedFVars`); the end is read from the goals the step leaves and, for
 * `rwa`, the hypothesis the closing `assumption` used (`directFVars`). The
 * only text read is the rule's own source, shown as written, and its leading
 * `←`, which is the author's.
 */
import type { FileIndex, Local } from './file';
import { goalTerms } from './file';
import { shorten, type FieldUse } from './facts';
import { WORDS } from './phrasebook';
import { kindKey } from './kinds';
import { pieceTree, type PNode } from './pieces';
import type {
	Anatomy,
	AnatomyArg,
	Diff,
	GoalDiff,
	GoalDiffHyp,
	Span,
	TacticStep,
	Term
} from './schema';
import type { FactChip, Formula } from './types';

/** [s, e) in codepoints of the line's text. */
export type Cut = [number, number];

/**
 * The recorded state a line of a chain is: the goals before or after one
 * recorded step (a rewrite's rule node; a `calc` step or a nested lemma's
 * term, when those sources come). Selecting the line puts the board there.
 */
export interface StepState {
	step: number;
	side: 'before' | 'after';
}

export interface ChainLine {
	f: Formula;
	/** The state this line shows, if the data records one. */
	state?: StepState;
	/** What the rule below this line replaces (its `willChange` spans). */
	replaced: Span[];
	/** What the rule above this line produced (its `wasChanged` spans). */
	produced: Span[];
	/** The line split at its root relation, when its root is one. */
	rel: { lhs: Cut; sign: Cut; rhs: Cut } | null;
	/** The side the rule above did not touch, when its marks fall on one side only. */
	pale: 'lhs' | 'rhs' | null;
	/** A first line's source (nested lemmas): the hypothesis, the lemma, or the term as written. */
	from?: ChainReason;
	/**
	 * Several inner proofs feed the reason under them (nested lemmas): each is its
	 * own short chain, drawn indented above this line; `via` is the lemma that
	 * takes them, drawn between them and this line.
	 */
	sub?: Chain[];
	via?: ChainReason;
}

export interface ChainReason {
	/** The rule as the author wrote it, without `←` and the trailing comma. */
	text: string;
	/** Written right to left (`←`). */
	rtl: boolean;
	/** The lemma it names, with its kind's name card. */
	lemma?: FactChip;
	/** A hypothesis used as a rule: a handle on its thread. */
	fact?: { fvarId: string; name: string };
	/** The lemma's other explicit arguments, as Lean prints them (nested lemmas). */
	args?: string[];
	/** The source is a term as written, not a name (`mem_range.mp hi`). */
	code?: boolean;
	/** Where the rule stands in the file (a rewrite's rule): Lean's range of its node. */
	range?: number[];
	/**
	 * No lemma: the line below is what Lean accepted the line above as, where the
	 * two print differently (nested lemmas). Drawn as the fixed words "accepted by
	 * Lean as".
	 */
	accepted?: boolean;
}

export type ChainEnd =
	/** `rw` closed the goal with `rfl` and the two printed sides are identical. */
	| { k: 'same' }
	/** `rw` closed the goal with `rfl`; the sides print differently. */
	| { k: 'rfl' }
	/** Closed, and the data cannot tell by what: the check mark alone. */
	| { k: 'closed' }
	/** `rwa`: the result is a hypothesis already there. */
	| { k: 'which'; fvarId: string; name: string };

export interface Chain {
	source: 'rw' | 'calc' | 'nested';
	/** What the lines are: the goal, or a hypothesis (`rw … at h`). */
	what: { k: 'goal' } | { k: 'hyp'; fvarId: string; name: string };
	lines: ChainLine[];
	/** reasons[i] stands between lines[i] and lines[i + 1]. */
	reasons: ChainReason[];
	end: ChainEnd | null;
	/** A function's chain (nested lemmas): its binders, from the anatomy. */
	binders?: { objects: string[]; props: { name: string; prop: string }[] };
}

/** Row kinds that rewrite, and get a chain where the per-rule nodes exist. */
export const CHAIN_KINDS = new Set([
	'rwSeq',
	'rewriteSeq',
	'rwa',
	'rwaAt',
	'nthRewriteSeq',
	'simpRw',
	'tacticSimp_rw___',
	'erw',
	'tacticErw__'
]);
/** The nodes the per-rule nodes hang from. */
const RULE_PARENTS = new Set([
	'rewriteSeq',
	'rwaAt',
	'tacticSimp_rw___',
	'nthRewriteSeq',
	'rewrite'
]);

/** Relations a chain aligns on: the root of the line is one of these. */
const RELATIONS = new Set([
	'Eq',
	'Ne',
	'LE.le',
	'LT.lt',
	'GE.ge',
	'GT.gt',
	'Iff',
	'HEq',
	'Dvd.dvd',
	'HasSubset.Subset',
	'HasSSubset.SSubset'
]);

/** The per-rule nodes under a rewriting step, in order. */
/** A rewrite's chips with the equations of a definition each rule used (`rule.equations`). */
export function withEquations(f: FileIndex, s: TacticStep, chips: FactChip[]): FactChip[] {
	const rules = ruleNodes(f, s);
	return chips.map((c) => {
		const eqs = rules.flatMap((n) =>
			((n.namedConstants as string[] | undefined) ?? [])[0] === c.full
				? ((n.rule as { equations?: string[] } | undefined)?.equations ?? [])
				: []
		);
		return eqs.length ? { ...c, equations: [...new Set(eqs)] } : c;
	});
}

export function ruleNodes(f: FileIndex, s: TacticStep): TacticStep[] {
	const out: TacticStep[] = [];
	const walk = (p: TacticStep) => {
		for (const c of f.childrenOf.get(p.id) ?? []) {
			if (!f.tactics.has(c.id)) continue;
			const t = c as TacticStep;
			if (t.discarded) continue;
			if (kindKey(t.kind) === 'null' && RULE_PARENTS.has(kindKey(p.kind))) {
				const named =
					((t.namedConstants as string[] | undefined)?.length ?? 0) +
					((t.namedFVars as string[] | undefined)?.length ?? 0);
				// the node at the opening bracket changes nothing and names nothing
				if (t.diff !== undefined || named > 0) out.push(t);
			} else walk(t);
		}
	};
	walk(s);
	return out;
}

/** The line split at its root relation, from the pieces Lean tagged. */
export function relationOf(text: string, terms: Term[] | undefined): ChainLine['rel'] {
	if (!terms?.length) return null;
	const n = Array.from(text).length;
	const tree = pieceTree(text, terms);
	const root = tree.kids.length === 1 && tree.kids[0].kind === 'node' ? tree.kids[0] : null;
	if (!root || root.s !== 0 || root.e !== n) return null;
	if (root.term.k !== 'sub' || !RELATIONS.has(root.term.head ?? '')) return null;
	const kids = root.kids;
	const nodes = kids.filter((k): k is PNode => k.kind === 'node');
	if (nodes.length !== 2) return null;
	const [a, b] = nodes;
	const gap = kids.filter((k) => k.kind === 'text' && k.s >= a.e && k.e <= b.s);
	const outside = kids.some(
		(k) => k.kind === 'text' && (k.e <= a.s || k.s >= b.e) && k.text.trim()
	);
	if (outside || !gap.length) return null;
	return { lhs: [0, a.e], sign: [a.e, b.s], rhs: [b.s, n] };
}

function paleSide(rel: ChainLine['rel'], spans: Span[]): ChainLine['pale'] {
	if (!rel || !spans.length) return null;
	if (spans.every((sp) => sp.e <= rel.lhs[1])) return 'rhs';
	if (spans.every((sp) => sp.s >= rel.rhs[0])) return 'lhs';
	return null;
}

function line(text: string, terms: Term[] | undefined): ChainLine {
	return {
		f: { text, terms },
		replaced: [],
		produced: [],
		rel: relationOf(text, terms),
		pale: null
	};
}

function at(l: ChainLine, node: TacticStep, side: StepState['side']): ChainLine {
	l.state = { step: node.id, side };
	return l;
}

/** Spans recorded against exactly this text; none if the diff printed it differently. */
function spansFor(
	d: { type: string; spans: Span[] } | undefined,
	text: string,
	tag: string
): Span[] {
	if (!d || d.type !== text) return [];
	return d.spans.filter((sp) => sp.tag === tag);
}

/** A rule's reason, from what its node names. */
function reasonOf(f: FileIndex, node: TacticStep, namespaces: string[]): ChainReason {
	let text = f.text(node.range).trim().replace(/,$/, '').trim();
	let rtl = false;
	const arrow = /^(←|<-)\s*/u.exec(text);
	if (arrow) {
		rtl = true;
		text = text.slice(arrow[0].length);
	}
	const r: ChainReason = { text, rtl, range: node.range as number[] | undefined };
	const consts = (node.namedConstants as string[] | undefined) ?? [];
	const fvars = (node.namedFVars as string[] | undefined) ?? [];
	if (consts.length) {
		const full = consts[0];
		r.lemma = { full, name: shorten(full, namespaces) };
		const eqs = (node.rule as { equations?: string[] } | undefined)?.equations;
		if (eqs?.length) r.lemma.equations = eqs;
	} else {
		// a hypothesis used as a rule: the first proposition the rule names
		const id = fvars.find((v) => f.hyp(v)?.isProp);
		const h = id ? f.hyp(id) : undefined;
		if (id && h) r.fact = { fvarId: id, name: h.userName };
	}
	return r;
}

interface Thing {
	key: string;
	what: Chain['what'];
	lines: ChainLine[];
	reasons: ChainReason[];
}

function goalDiff(d: Diff | undefined, side: 'before' | 'after', mvarId: string | undefined) {
	const list: GoalDiff[] = d?.[side] ?? [];
	return list.find((g) => g.mvarId === mvarId) ?? list[0];
}

/**
 * The chains of a rewriting step: one for the goal, one for each hypothesis a
 * rule changed (`rw … at h ⊢`, `at *`), each with the rules that changed it.
 * Null when the step has no per-rule nodes.
 */
export function rewriteChains(f: FileIndex, s: TacticStep, namespaces: string[]): Chain[] | null {
	if (!CHAIN_KINDS.has(kindKey(s.kind))) return null;
	const rules = ruleNodes(f, s);
	if (!rules.length) return null;
	const things = new Map<string, Thing>();
	const order: string[] = [];
	const thing = (key: string, what: Chain['what'], first: ChainLine): Thing => {
		let t = things.get(key);
		if (!t) {
			t = { key, what, lines: [first], reasons: [] };
			things.set(key, t);
			order.push(key);
		}
		return t;
	};

	for (const node of rules) {
		const gb = f.goal(node.goalsBefore[0] ?? '');
		const ga = f.goal(node.goalsAfter[0] ?? '');
		const d = f.diff(node.diff);
		const reason = reasonOf(f, node, namespaces);
		const db = goalDiff(d, 'before', gb?.mvarId);
		const da = goalDiff(d, 'after', ga?.mvarId);

		// The goal: changed when its printed target changed.
		if (gb && ga && gb.type !== ga.type) {
			const t = thing('⊢', { k: 'goal' }, at(line(gb.type, goalTerms(gb)), node, 'before'));
			const above = t.lines[t.lines.length - 1];
			if (above.f.text === gb.type) above.replaced = spansFor(db, gb.type, 'willChange');
			const below = at(line(ga.type, goalTerms(ga)), node, 'after');
			below.produced = spansFor(da, ga.type, 'wasChanged');
			below.pale = paleSide(below.rel, below.produced);
			t.lines.push(below);
			t.reasons.push(reason);
		}

		// Hypotheses: the diff lists the ones that changed, by name.
		const before = new Map<string, GoalDiffHyp>();
		for (const h of db?.hyps ?? []) for (const nm of h.names) before.set(nm, h);
		const localsBefore = gb ? f.goalLocals(gb) : [];
		const localsAfter = ga ? f.goalLocals(ga) : [];
		for (const h of da?.hyps ?? []) {
			if (h.inserted || h.removed || !h.spans.length) continue;
			for (let i = 0; i < h.names.length; i++) {
				const name = h.names[i];
				const now = localsAfter.find((l) => l.fvarId === h.fvarIds[i]);
				const old = findOld(localsBefore, before.get(name), name);
				if (!now || !old || old.type === now.type) continue;
				const t = thing(
					`h:${name}`,
					{ k: 'hyp', fvarId: now.fvarId, name },
					at(line(old.type, old.terms), node, 'before')
				);
				const above = t.lines[t.lines.length - 1];
				if (above.f.text === old.type)
					above.replaced = spansFor(before.get(name), old.type, 'willChange');
				const below = at(line(now.type, now.terms), node, 'after');
				below.produced = spansFor(h, now.type, 'wasChanged');
				below.pale = paleSide(below.rel, below.produced);
				t.lines.push(below);
				t.reasons.push(reason);
			}
		}
	}
	if (!order.length) return null;

	const end = endOf(f, s, rules[rules.length - 1]);
	const chains = order.map((k) => {
		const t = things.get(k) as Thing;
		return { source: 'rw' as const, what: t.what, lines: t.lines, reasons: t.reasons, end: null };
	});
	// The end belongs to the goal's chain, or to the only chain.
	const goal = chains.find((c) => c.what.k === 'goal') ?? (chains.length === 1 ? chains[0] : null);
	if (goal && end) {
		const last = goal.lines[goal.lines.length - 1];
		(goal as Chain).end =
			end.k === 'rfl' && goal.what.k === 'goal' && sameSides(last) ? { k: 'same' } : end;
	}
	return chains;
}

function findOld(locals: Local[], d: GoalDiffHyp | undefined, name: string): Local | undefined {
	if (d) {
		const byId = locals.find((l) => d.fvarIds.includes(l.fvarId));
		if (byId) return byId;
	}
	const named = locals.filter((l) => l.name === name);
	return named[named.length - 1];
}

function sameSides(l: ChainLine): boolean {
	if (!l.rel) return false;
	const cps = Array.from(l.f.text);
	const side = (c: Cut) => cps.slice(c[0], c[1]).join('').trim();
	return side(l.rel.lhs) === side(l.rel.rhs);
}

/**
 * How the step ends, read from goals: a rule leaves its goal open (it is
 * rewritten, not proved); if the step as a whole leaves none of it, what came
 * after the last rule closed it. For `rw` that is its `rfl`; for `rwa`, the
 * `assumption`, whose term names the hypothesis.
 */
function endOf(f: FileIndex, s: TacticStep, last: TacticStep): ChainEnd | null {
	const lastGoal = last.goalsAfter[0];
	if (!lastGoal) return last.goalsBefore.length ? { k: 'closed' } : null;
	const lastMvar = f.goal(lastGoal)?.mvarId;
	const left = s.goalsAfter.some((k) => k === lastGoal || f.goal(k)?.mvarId === lastMvar);
	if (left) return null;
	const kids = descendants(f, s);
	const assumption = kids.find((k) => kindKey(k.kind) === 'assumption' && !k.discarded);
	if (assumption) {
		const used = (assumption.directFVars as string[] | undefined) ?? [];
		const h = used.length === 1 ? f.hyp(used[0]) : undefined;
		if (h) return { k: 'which', fvarId: used[0], name: h.userName };
		return { k: 'closed' };
	}
	const rfl = kids.find(
		(k) =>
			(kindKey(k.kind) === 'tacticRfl' || kindKey(k.kind) === 'withReducible') &&
			k.goalsBefore.some((g) => g === lastGoal || f.goal(g)?.mvarId === lastMvar) &&
			k.goalsAfter.length === 0
	);
	if (rfl) return { k: 'rfl' };
	return { k: 'closed' };
}

function descendants(f: FileIndex, s: TacticStep): TacticStep[] {
	const out: TacticStep[] = [];
	const walk = (id: number) => {
		for (const c of f.childrenOf.get(id) ?? []) {
			const t = f.tactics.get(c.id);
			if (!t) continue;
			out.push(t);
			walk(t.id);
		}
	};
	walk(s.id);
	return out;
}

/**
 * A lemma applied to a lemma (`iff_not_self <| .of_eq <| congrArg (a ∈ ·) ha`),
 * read from the inside out (`design/chain.md`, "a third source"). The lines
 * are what each inner proof proves, innermost first, from the anatomy's
 * `prop`; between two lines, the lemma applied with its other explicit
 * arguments as Lean prints them. A node is a line when its head is a
 * constant the step's text names (`namedConstants`) or a hypothesis applied
 * to an argument: never a node Lean generated. A proof that is not such a
 * node is a first line, from its printed text. Lines are plain strings until
 * the record gives them typed (`propRel`).
 */
export function nestedChain(
	f: FileIndex,
	root: AnatomyArg | Anatomy,
	named: ReadonlySet<string>,
	namespaces: string[],
	fields: FieldUse[] = []
): { chain: Chain; lemmas: number } | null {
	let lemmas = 0;
	const plain = (text: string, from?: ChainReason): ChainLine => ({
		f: { text },
		replaced: [],
		produced: [],
		rel: null,
		pale: null,
		from
	});
	const argText = (a: AnatomyArg): string | null => {
		if (a.text) return a.text;
		if (a.kind === 'hyp' && a.ref) return f.hyp(a.ref)?.userName ?? null;
		if (a.kind === 'bound' && a.ref) return a.ref;
		return null;
	};
	const explicit = (n: AnatomyArg | Anatomy) =>
		(n.args ?? []).filter((a) => a.binder === 'explicit');
	const isLine = (n: AnatomyArg | Anatomy) =>
		(n.headKind === 'const' && !!n.head && named.has(n.head)) ||
		(n.headKind === 'fvar' && !!n.head && explicit(n).length > 0);
	const reasonOfNode = (n: AnatomyArg | Anatomy, others: AnatomyArg[]): ChainReason => {
		const args = others.map(argText).filter((t): t is string => !!t);
		if (n.headKind === 'const' && n.head) {
			const name = shorten(n.head, namespaces);
			// reached by field notation: the suffix as written (`.symm`), with the lemma's card
			const field = fields.find((u) => u.full === n.head);
			return { text: field?.suffix ?? name, rtl: false, lemma: { full: n.head, name }, args };
		}
		const h = n.head ? f.hyp(n.head) : undefined;
		return {
			text: h?.userName ?? n.head ?? '',
			rtl: false,
			fact: h && n.head ? { fvarId: n.head, name: h.userName } : undefined,
			args
		};
	};
	const empty = (): Chain => ({
		source: 'nested',
		what: { k: 'goal' },
		lines: [],
		reasons: [],
		end: null
	});
	const walk = (n: AnatomyArg | Anatomy): Chain | null => {
		if (!n.isProof || n.prop === undefined) return null;
		const c = empty();
		const a = n as AnatomyArg;
		// a hypothesis fed in: a handle on its thread
		if ((a.kind === 'hyp' || a.kind === 'bound') && a.ref) {
			const h = a.kind === 'hyp' ? f.hyp(a.ref) : undefined;
			c.lines.push(
				plain(n.prop, {
					text: h?.userName ?? a.ref,
					rtl: false,
					fact: h ? { fvarId: a.ref, name: h.userName } : undefined
				})
			);
			return c;
		}
		// a proof that is a function: its own short chain, under its binders
		if (a.lambda && a.body) {
			const body = walk(a.body);
			if (!body) {
				c.lines.push(plain(n.prop, { text: a.text ?? '', rtl: false, code: true }));
				return c;
			}
			const props = new Map<string, string>();
			const seen = (x: AnatomyArg) => {
				if (x.kind === 'bound' && x.ref && x.isProof && x.prop) props.set(x.ref, x.prop);
				for (const y of x.args ?? []) seen(y);
				if (x.body) seen(x.body);
			};
			seen(a.body);
			body.binders = {
				objects: a.lambda.filter((b) => !props.has(b)),
				props: a.lambda.filter((b) => props.has(b)).map((b) => ({ name: b, prop: props.get(b)! }))
			};
			const l = plain(n.prop);
			l.sub = [body];
			c.lines.push(l);
			return c;
		}
		if (!isLine(n)) {
			c.lines.push(plain(n.prop, { text: a.text ?? '', rtl: false, code: true }));
			return c;
		}
		if (n.headKind === 'const') lemmas++;
		const args = explicit(n);
		const inner = args.filter((x) => x.isProof);
		const reason = reasonOfNode(
			n,
			args.filter((x) => !x.isProof)
		);
		const subs = inner.map((x) => {
			const s = walk(x) ?? empty();
			if (!s.lines.length)
				s.lines.push(plain(x.prop ?? '', { text: argText(x) ?? '', rtl: false, code: true }));
			if (x.expected && x.expected !== x.prop) {
				s.reasons.push({ text: WORDS.acceptedAs, rtl: false, accepted: true });
				s.lines.push(plain(x.expected));
			}
			return s;
		});
		if (!subs.length) {
			c.lines.push(plain(n.prop, reason));
			return c;
		}
		if (subs.length === 1 && !subs[0].binders) {
			const s = subs[0];
			s.reasons.push(reason);
			s.lines.push(plain(n.prop));
			return s;
		}
		const l = plain(n.prop);
		l.sub = subs;
		l.via = reason;
		c.lines.push(l);
		return c;
	};
	const chain = walk(root);
	if (!chain || lemmas < 2) return null;
	return { chain, lemmas };
}

/** The part [s, e) of a formula, with the pieces and spans that fall inside it, re-indexed. */
export function sliceFormula(f: Formula, cut: Cut, spans: Span[] = []): Formula {
	const [a, b] = cut;
	const text = Array.from(f.text).slice(a, b).join('');
	const terms = f.terms
		?.filter((t) => t.s >= a && t.e <= b)
		.map((t) => ({ ...t, s: t.s - a, e: t.e - a }));
	const sp = spans
		.filter((x) => x.e > a && x.s < b)
		.map((x) => ({ ...x, s: Math.max(x.s, a) - a, e: Math.min(x.e, b) - a }));
	return { text, terms, spans: sp };
}

/** Which lines a long chain shows: all up to 8; past that the first three and the last two. */
export function shownLines(n: number, all: boolean): { at: number[]; hidden: number } {
	if (all || n <= 8) return { at: Array.from({ length: n }, (_, i) => i), hidden: 0 };
	return { at: [0, 1, 2, n - 2, n - 1], hidden: n - 5 };
}
