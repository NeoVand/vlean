/**
 * How a proof moves (a trial, briefShape.md): one row per step, what is known
 * on the left, what is left to prove on the right, the step between them.
 *
 * Everything is read from the model and Lean's data:
 * - rows: `allRows` in page order, steps only (a header that only opens a
 *   block is not a row), with a first row for the start;
 * - facts and their uses: `threadsOf`; a use draws a line when the row names
 *   the fact, or when the reading of a step Lean checks by itself names it as
 *   a fact the proof used (Lean's `directFVars` that are statements with a
 *   name the reader sees: "Lean checks this by calculation (omega), using h.");
 * - what is left to prove, in a tactic proof: the goals each step worked on
 *   and produced (`goalMvar`, `producedMvars`, the goals' printed types); in a
 *   term proof, which has no goals, the expected type Lean recorded for the
 *   body after a `fun` (the row's `label`), a claim's own statement, and the
 *   row that closes it.
 * Nothing is read from the text.
 */
import {
	allRows,
	boardAfter,
	indexOf,
	threadsOf,
	type Formula,
	type ProofModel,
	type Row
} from '#lib/derive/index.js';
import {
	KIND_WORDS,
	MADE,
	SHAPE,
	knownFact,
	knownLine,
	prop,
	stepSay,
	type Part,
	type ReadKind,
	type Say
} from '#lib/reading/sentences.js';
import { readLead, readLeadKind } from '#lib/reading/read.js';

/**
 * A box's name and words. A name Lean made up (`h✝`) is no name a reader can use:
 * the box has none, and says so in the reading's own words ("a fact with no name: …").
 */
function named(name: string, type: Formula, kind: 'fact' | 'object'): { name: string; say: Say } {
	if (!MADE.test(name))
		return {
			name,
			say: [
				{ t: 'text', s: ': ' },
				...(kind === 'fact' ? prop(type) : [{ t: 'math' as const, f: type }])
			]
		};
	return { name: '', say: kind === 'fact' ? knownFact(name, type) : knownLine(name, type) };
}

/** A box of the left lane: a fact (its name and statement), or an object the proof defined. */
export interface KnownBox {
	id: string;
	kind: 'fact' | 'object';
	name: string;
	say: Say;
	/** The box this one replaces (a fact rewritten in place): drawn under it, joined. */
	from: string | null;
	/** A claim proved inside: the goal box whose thread closed here. */
	proved: string | null;
	/** The induction hypothesis of a case of an induction (`isHypothesis`): labelled so. */
	hypothesis?: boolean;
	/** Supposed inside a claim, to prove it (`suffices h : P by …`): known there, proved nowhere. */
	supposed?: boolean;
	/** Lean's own local it draws: its name and its type as Lean prints them (none for a sentence). */
	lean?: { name: string; type: string; fvar?: string };
	/**
	 * No line of the picture touches it: no step uses it, it was not proved inside, and it
	 * is not rewritten in place. Such boxes may stand side by side; a box with a line keeps
	 * a line of the lane to itself, so that its line leaves it clear of the others.
	 */
	quiet?: boolean;
	/** A later box replaces it (a fact rewritten in place): the line between them leaves its left side. */
	replaced?: boolean;
}

/** A box of the right lane: what is left to prove, a part of a split, or "nothing left". */
export interface LeftBox {
	id: string;
	kind: 'goal' | 'claim' | 'done';
	/** Column of the right lane (0 is the main thread; a split or a claim inside takes the next free). */
	col: number;
	/** A small label over the box: "Claim", or "Case" for a part Lean names by a tag. */
	label: string;
	/** The tag of such a part, in the code face (`h₁.refine_1`). */
	code: string;
	/** A part's name in the reading's own words ("First direction, left to right."). */
	title: Say;
	say: Say;
	/** The box above it in the same thread, joined by a line. */
	from: string | null;
	/** The goal it shows (Lean's metavariable), where it is one: the rows that work on it name it too. */
	goal?: string;
	/**
	 * A claim inside a term (a `have` written as a term, a link of a `calc`), which has no
	 * goal: its statement, and the row whose record it is (the term's expected type, the
	 * link's relation).
	 */
	stated?: { text: string; row: string };
}

export interface MoveRow {
	/** -1 for the start. */
	at: number;
	row: Row | null;
	kind: ReadKind | null;
	/** The kind's word alone ("By"). */
	word: string | null;
	/** What the step column says: the reading's lead, kept short ("By `Nat.le_trans`"). */
	step: Say;
	depth: number;
	known: KnownBox[];
	left: LeftBox[];
	/** Fact boxes this step names, or its reading names as used (a line from each to the step). */
	uses: string[];
	/** Small checks inside the step's term that have no rows of their own (`movesOf`'s `checks`). */
	checks?: number;
}

export interface Moves {
	rows: MoveRow[];
	/** Columns the right lane needs. */
	cols: number;
	/** Where the data did not give what a rule needs: row id and what was missing. */
	gaps: { row: string; what: string }[];
	/** The rows of small checks that have no rows of their own (`checks: false`): no row is drawn for them. */
	folded: Set<string>;
}

interface GoalThread {
	col: number;
	last: string;
	text: string;
	/** The claim row whose inside this thread is, when it is a claim's. */
	claim: Row | null;
}

const sayLength = (s: Say) =>
	s.reduce((n, p) => n + (p.t === 'math' ? p.f.text.length : p.s.length), 0);

/** The longest the step column's words may be before the kind's word stands alone. */
const STEP_MAX = 40;

/** The tactic a step runs, as written (`simp`, `linarith`): its first word, if it is a name. */
const tacticOf = (r: Row): string | null => /^[a-z_][\w'?!]*/u.exec(r.lean.trim())?.[0] ?? null;

/**
 * The step column's words, whole, never a piece cut out of a sentence: the reading's lead
 * without the name it gives ("Fact", "Claim": the name is on the box beside it) and
 * without its closing mark; for "By", the library fact the reading names next; for a
 * step Lean checks by itself, its lead and the tactic in brackets ("Lean simplifies
 * (`simp`)"). A step the reading has no word of its own for ("The step `left`.") is the
 * tactic's name, in code. Too long, the kind's word alone.
 */
export function stepWords(r: Row): Say {
	const s = stepSay(r);
	const word: Say = [{ t: 'text', s: KIND_WORDS[s.kind] }];
	const tactic = tacticOf(r);
	if (s.kind === 'step') return tactic ? [{ t: 'code', s: tactic }] : word;
	// the lead's own words, without the name it gives and without its closing mark
	const lead = s.lead
		.filter((p) => p.t === 'text')
		.map((p) => (p.t === 'text' ? p.s : ''))
		.join('')
		.replace(/[\s.,;:]+$/u, '')
		.trim();
	const named = s.say.find((p): p is Extract<Part, { t: 'code' }> => p.t === 'code');
	let out: Say = lead ? [{ t: 'text', s: lead }] : word;
	// (a library fact's name breaks where a name may: never cut down to "By" alone)
	if (named && s.kind === 'by') return [{ t: 'text', s: 'By ' }, named];
	else if (s.kind === 'checks' && tactic)
		out = [...out, { t: 'text', s: ' (' }, { t: 'code', s: tactic }, { t: 'text', s: ')' }];
	return sayLength(out) > STEP_MAX ? word : out;
}

/** A statement without its spaces: two printings of one statement compare equal. */
const flat = (t: string) => t.replace(/\s+/gu, '');

const formulaOfGoal = (g: {
	type: string;
	targetTerms?: Formula['terms'];
	targetTermsText?: string;
}): Formula =>
	g.targetTermsText === undefined && g.targetTerms?.length
		? { text: g.type, terms: g.targetTerms }
		: { text: g.type };

/** A statement's tokens: names whole, every other mark alone, spaces left out. */
const tokensOf = (s: string) => s.match(/[\p{L}_][\p{L}\p{N}_'.!?₀-₉]*|\S/gu) ?? [];

/** The same statement but for its names, renamed one for one (`k < 2 ^ k`, `n < 2 ^ n`). */
function sameUpToNames(a: string, b: string): boolean {
	const x = tokensOf(a);
	const y = tokensOf(b);
	if (x.length !== y.length) return false;
	const to = new Map<string, string>();
	const from = new Map<string, string>();
	const name = /^[\p{L}_]/u;
	return x.every((t, i) => {
		const u = y[i];
		if (!name.test(t) || !name.test(u)) return t === u;
		if ((to.get(t) ?? u) !== u || (from.get(u) ?? t) !== t) return false;
		to.set(t, u);
		from.set(u, t);
		return true;
	});
}

/**
 * Whether a fact an induction brings into a case is its induction hypothesis: the
 * statement the induction proves, for another value, as Lean prints the two. Read
 * after the fact's own leading quantifiers and premises (a strong induction's
 * `∀ m < n, …`, the premises an induction carries along, `(∀ n ∈ s, …) → …`).
 */
export function isHypothesis(fact: string, proves: string): boolean {
	// where the statement may be cut: after a top-level `→` or after a quantifier's `,`
	const cuts = [0];
	let depth = 0;
	for (let i = 0; i < fact.length; i++) {
		const c = fact[i];
		if ('([{⟨'.includes(c)) depth++;
		else if (')]}⟩'.includes(c)) depth--;
		else if (depth === 0 && (c === '→' || c === ',')) cuts.push(i + 1);
	}
	return cuts.some((at) => sameUpToNames(fact.slice(at).trim(), proves));
}

/**
 * The cases a structured induction opens (`induction n with | zero => … | succ k ih => …`):
 * Lean records no goals made by the step itself, each arm working on a goal of its own.
 * The arm's first row (its header, or its one step) and that goal, in the order written.
 */
function armsOf(r: Row): { row: Row; goal: string }[] {
	if (stepSay(r).kind !== 'induction' || r.producedMvars?.length) return [];
	return r.children.flatMap((c) =>
		c.goalMvar && c.goalMvar !== r.goalMvar && c.caseTag ? [{ row: c, goal: c.goalMvar }] : []
	);
}

/**
 * A small check inside a term: a `by` written inside a step's term (`(by norm_num1)`), all on
 * one line of Lean. A `by` the author spread over lines of its own is a proof laid out to be
 * read, and keeps its rows.
 */
export function smallCheck(side: Row): boolean {
	return !!side.range && side.range[0] === side.range[3];
}

export interface MovesOptions {
	/**
	 * Whether the small checks inside a term have rows of their own (detail "Steps and reasons"
	 * and "Everything"). When not, the step whose term holds them says how many there are, and
	 * what they use is used at its row.
	 */
	checks?: boolean;
}

export function movesOf(model: ProofModel, opts: MovesOptions = {}): Moves {
	const f = indexOf(model.data);
	const threads = threadsOf(model);
	const all = allRows(model);
	// the rows of a small check, when they have none of their own: each to the step that holds it
	const folded = new Map<string, Row>();
	if (opts.checks === false) {
		const under = (r: Row, host: Row) => {
			folded.set(r.id, host);
			for (const sd of r.side ?? []) under(sd, host);
			for (const c of r.children) under(c, host);
		};
		for (const r of all)
			if (!folded.has(r.id)) for (const sd of r.side ?? []) if (smallCheck(sd)) under(sd, r);
	}
	const gaps: Moves['gaps'] = [];
	let nextBox = 0;
	const box = (p: string) => `${p}${nextBox++}`;

	// columns of the right lane: taken while a thread is open
	const taken: boolean[] = [];
	const take = (from = 0) => {
		let c = from;
		while (taken[c]) c++;
		taken[c] = true;
		return c;
	};
	const free = (c: number) => (taken[c] = false);

	const start: MoveRow = {
		at: -1,
		row: null,
		kind: null,
		word: null,
		step: [],
		depth: 0,
		known: [],
		left: [],
		uses: []
	};
	const out: MoveRow[] = [start];
	const rowOf = new Map<string, MoveRow>();

	// the facts' boxes: the latest box of each thread variable
	const factBox = new Map<string, string>(); // fvarId -> box id
	const known = (
		t: (typeof threads.list)[number],
		v: number,
		mr: MoveRow,
		proved: string | null
	) => {
		const vr = t.vars[v];
		// brought in again with the same statement: the same fact, no second box
		const prev = v > 0 ? factBox.get(t.vars[v - 1].fvarId) : undefined;
		if (prev && t.vars[v - 1].type === vr.type) {
			factBox.set(vr.fvarId, prev);
			return;
		}
		const id = box('k');
		mr.known.push({
			id,
			kind: 'fact',
			...named(vr.name, { text: vr.type }, 'fact'),
			from: v > 0 ? (factBox.get(t.vars[v - 1].fvarId) ?? null) : null,
			proved,
			lean: { name: vr.name, type: vr.type, fvar: vr.fvarId }
		});
		factBox.set(vr.fvarId, id);
	};
	for (const t of threads.list) if (t.made === null) known(t, 0, start, null);

	// what is left to prove at the start
	const open = new Map<string, GoalThread>();
	const startText = model.start?.goal !== undefined ? f.goal(model.start.goal) : undefined;
	const claim0: Formula | null = startText
		? formulaOfGoal(startText)
		: model.conclusion
			? { text: model.conclusion }
			: null;
	if (claim0) {
		const id = box('g');
		start.left.push({
			id,
			kind: 'goal',
			col: take(),
			label: '',
			code: '',
			title: [],
			say: prop(claim0),
			from: null,
			goal: model.start?.goal
		});
		open.set(model.start?.goal ?? 'root', { col: 0, last: id, text: claim0.text, claim: null });
	} else gaps.push({ row: 'start', what: 'no initial goal and no conclusion' });

	const steps = all.filter((r) => r.role === 'step' && !folded.has(r.id));
	// a fact proved inside a claim appears where the claim closes
	const deferred = new Map<string, string>(); // claim row id -> its thread key
	const claimGoal = new Map<string, string>(); // claim row id -> the goal Lean opens for the claim
	const headerOf = new Map<string, Row>(); // goal mvar -> the header that takes it up
	for (const r of all) if (r.role === 'header' && r.goalMvar) headerOf.set(r.goalMvar, r);
	// a part with no header: the first row that works on it and names its case (`caseTag`)
	const caseRowOf = new Map<string, Row>();
	for (const r of all)
		if (r.goalMvar && r.caseTag && !caseRowOf.has(r.goalMvar)) caseRowOf.set(r.goalMvar, r);
	// the row a part was opened at, for each part's first row: what its header brings in is known there
	const caseHost = new Map<string, MoveRow>();
	// what an induction proves, at its row and at its parts' first rows (`isHypothesis`)
	const proves = new Map<string, string>();

	/** A claim's box: its name, if it has one, and its statement ("np: n ≤ p"). */
	const claimSay = (parent: Row | undefined, statement: Formula): Say => {
		// the name of the fact the claim's row makes, where that fact is what the claim proves
		// (`have h : P := by`); not where the row makes it of another statement (a `suffices`
		// supposes it inside, an `obtain … : P := by` takes it apart)
		const v = parent ? threads.list.find((t) => t.made === parent.id)?.vars[0] : undefined;
		const name = v && flat(v.type) === flat(statement.text) ? v.name : undefined;
		return name && !MADE.test(name)
			? [{ t: 'code', s: name }, { t: 'text', s: ': ' }, ...prop(statement)]
			: prop(statement);
	};
	/** A part's title: the reading's words, or "Case" and the tag Lean gave it. */
	/**
	 * A part's title: the words the reading gives the part ("First direction, left to right.",
	 * "First case.", "Case 0.", "Right side."), from the row that takes it up, where the reading
	 * made that row a part of its own. A row said once for every part ("In each of the four
	 * parts:") or a step of its own ("Lean checks") titles none; and where the reading has no
	 * words (or only a bare "Part."), no title: never Lean's tag as it stands (`hf.hf`).
	 * A name in the words is said where the Lean writes it: on the row (`case mul =>`), or on
	 * the step that made the part (`have h : …` and "The proof of `h`.").
	 */
	const partTitle = (
		h: Row | undefined,
		split?: Row
	): Pick<LeftBox, 'label' | 'code' | 'title'> => {
		// the reading's record of the row; where the reading has not run, the sentence of its header
		const read = h ? readLead(h) : undefined;
		const said = h?.role === 'header' && !read ? stepSay(h) : undefined;
		const kind = h ? (read ? readLeadKind(h) : said?.kind) : undefined;
		const lead = kind === 'part' || kind === 'side' ? (read ?? said?.lead) : undefined;
		// a bare "Part." says nothing the box does not; and a tag Lean made is said only where
		// the Lean on the row writes it (`case mul =>`, `| zero =>`)
		const bare = lead?.every((p) => p.t === 'text' && /^\s*Part\.?\s*$/u.test(p.s));
		// (`this`: the name Lean gives a fact that the Lean leaves unnamed, `have : …`)
		const written = (name: string) =>
			name === 'this' ||
			[h, split].some((x) => x?.lean.split(/[^\p{L}\p{N}_'.!?₀-₉]+/u).some((w) => w === name));
		const tag = lead?.some((p) => p.t === 'code' && !written(p.s));
		return { label: '', code: '', title: lead && !bare && !tag ? lead : [] };
	};

	/**
	 * The row the reading made the part: from the row that takes it up, out through the rows
	 * around it (a bullet around its `<;>`), the outermost the reading leads as a part, short
	 * of the step that made the split and the rows around that.
	 */
	const partRow = (x: Row | undefined, split: Row): Row | undefined => {
		const over = new Set<string>();
		for (let y: Row | undefined = split; y; y = y.parentId ? model.byId.get(y.parentId) : undefined)
			over.add(y.id);
		let found: Row | undefined;
		for (let y = x; y && !over.has(y.id); y = y.parentId ? model.byId.get(y.parentId) : undefined) {
			const k = readLeadKind(y);
			if (k === 'part' || k === 'side') found = y;
		}
		return found;
	};

	/** Where each open term thread began (its claim's box, or the statement's), once a term row is in it. */
	const termStart = new Map<string, { last: string; text: string; th: GoalThread }>();
	/** What was left after each term row (by Lean's id of its term), and in which thread. */
	const termState = new Map<number, { last: string; text: string; th: GoalThread }>();
	/** The term thread a row belongs to: its nearest ancestor claim, or the root. */
	const termKey = (r: Row): string => {
		for (
			let p = r.parentId ? model.byId.get(r.parentId) : undefined;
			p;
			p = p.parentId ? model.byId.get(p.parentId) : undefined
		)
			if (p.role === 'step' && p.children.length) return p.id;
		return 'root';
	};

	const close = (key: string, th: GoalThread, mr: MoveRow, from = th.last) => {
		const id = box('d');
		mr.left.push({
			id,
			kind: 'done',
			col: th.col,
			label: '',
			code: '',
			title: [],
			say: [],
			from
		});
		open.delete(key);
		termStart.delete(key);
		free(th.col);
		if (th.claim) deferred.set(th.claim.id, id);
	};

	steps.forEach((r, at) => {
		const s = stepSay(r);
		const mr: MoveRow = {
			at,
			row: r,
			kind: s.kind,
			word: KIND_WORDS[s.kind],
			step: stepWords(r),
			depth: r.depth,
			known: [],
			left: [],
			uses: []
		};
		out.push(mr);
		rowOf.set(r.id, mr);

		if (r.origin === 'tactic') {
			const g = r.goalMvar;
			let th = g ? open.get(g) : undefined;
			if (g && !th) {
				// a goal no step produced: the inside of a claim (`have … := by`), opened at its parent
				const goal = f.goal(g);
				const parent = r.parentId ? model.byId.get(r.parentId) : undefined;
				const host = parent ? (rowOf.get(parent.id) ?? mr) : mr;
				const outer = parent?.goalMvar ? open.get(parent.goalMvar) : undefined;
				if (goal) {
					const id = box('c');
					const col = take((outer?.col ?? 0) + 1);
					const f1 = formulaOfGoal(goal);
					host.left.push({
						id,
						kind: 'claim',
						col,
						label: SHAPE.claim,
						code: '',
						title: [],
						say: claimSay(parent, f1),
						from: null,
						goal: g
					});
					th = { col, last: id, text: f1.text, claim: parent ?? null };
					open.set(g, th);
					if (parent) claimGoal.set(parent.id, g);
				} else gaps.push({ row: r.id, what: `goal ${g} not in the data` });
			}
			if (!g) gaps.push({ row: r.id, what: 'a tactic step without the goal it worked on' });
			if (th && g) {
				const produced = r.producedMvars ?? [];
				const arms = armsOf(r);
				if (stepSay(r).kind === 'induction' && f.goal(g))
					for (const id of [r.id, ...arms.map((a) => a.row.id)]) proves.set(id, f.goal(g)!.type);
				if (!produced.length && !arms.length) {
					// a step left unproved (`sorry`) closes its goal for Lean, but proves nothing:
					// no "Nothing left" there, the thread just ends
					if (s.kind === 'unproved') {
						open.delete(g);
						free(th.col);
					} else close(g, th, mr);
				} else if (produced.length === 1) {
					const p = produced[0];
					const goal = f.goal(p);
					open.delete(g);
					if (goal && goal.type !== th.text) {
						const id = box('g');
						const f1 = formulaOfGoal(goal);
						mr.left.push({
							id,
							kind: 'goal',
							col: th.col,
							label: '',
							code: '',
							title: [],
							say: prop(f1),
							from: th.last,
							goal: p
						});
						th = { ...th, last: id, text: f1.text };
					} else if (!goal) gaps.push({ row: r.id, what: `goal ${p} not in the data` });
					open.set(p, th);
				} else {
					open.delete(g);
					free(th.col);
					// the parts side by side: the goals the step made, or the arms of a structured
					// induction, each with the first row that takes it up (its header, or its one step)
					const parts = arms.length
						? arms
						: produced.map((p) => ({ goal: p, row: headerOf.get(p) ?? caseRowOf.get(p) }));
					for (const { goal: p, row: h } of parts) {
						// the part is drawn at the first row that takes it up (column.ts), so it shows
						// the goal as Lean has it there: a metavariable another part has filled in
						// since the split (`?b ≤ z`, then `y ≤ z`) is Lean's own later record of it
						const takes = steps.slice(at + 1).find((x) => x.goalMvar === p);
						const ts =
							takes?.origin === 'tactic' && takes.stepId !== undefined
								? f.tactics.get(takes.stepId)
								: undefined;
						const key = ts?.goalsBefore.find((k) => k === p || k.startsWith(`${p}#`)) ?? p;
						// its title: the reading's lead for the part, on its header, or with no header
						// on the first step that takes it up ("Part 2 of 2.", "The proof of `h`.")
						const title = partTitle(partRow(h ?? takes, r) ?? h, r);
						const goal = f.goal(key);
						if (!goal) {
							gaps.push({ row: r.id, what: `goal ${p} not in the data` });
							continue;
						}
						const col = take(th.col);
						const id = box('g');
						const f1 = formulaOfGoal(goal);
						mr.left.push({
							id,
							kind: 'goal',
							col,
							...title,
							say: prop(f1),
							from: th.last,
							goal: key
						});
						open.set(p, { col, last: id, text: f1.text, claim: th.claim });
						// a fact the part's header brings in (an induction's hypothesis) is known from here
						if (h) caseHost.set(h.id, mr);
					}
				}
			}
		} else {
			// a term proof: no goals; the claim of a block, the expected type after a `fun`
			const key = termKey(r);
			let th = open.get(key);
			if (!th && key !== 'root') {
				const parent = model.byId.get(key)!;
				const host = rowOf.get(parent.id) ?? mr;
				const outer = open.get(termKey(parent));
				// a link of a `calc` proves its own relation, not the block's statement: the
				// row that carries the link (this one, or the block of its rows above it)
				let link: Row | undefined;
				for (let p: Row | undefined = r; p && p !== parent && !link;)
					if (p.link) link = p;
					else p = p.parentId ? model.byId.get(p.parentId) : undefined;
				const statement = link?.link?.relation ?? parent.label;
				if (statement) {
					const id = box('c');
					const col = take((outer?.col ?? 0) + 1);
					host.left.push({
						id,
						kind: 'claim',
						col,
						label: SHAPE.claim,
						code: '',
						title: [],
						say: claimSay(parent, statement),
						from: null,
						stated: { text: statement.text, row: (link ?? parent).id }
					});
					th = { col, last: id, text: statement.text, claim: parent };
					open.set(key, th);
				} else gaps.push({ row: parent.id, what: 'a claim without its statement' });
			}
			if (th) {
				// what was left just before this row: the box of the nearest term above it in Lean's
				// own tree that drew one, or else where the thread began; never the row written
				// above it, which may stand in another branch (another arm of a `match`)
				if (termStart.get(key)?.th !== th) termStart.set(key, { last: th.last, text: th.text, th });
				let base = termStart.get(key)!;
				const lean = r.stepId !== undefined ? f.terms.get(r.stepId) : undefined;
				if (!lean) gaps.push({ row: r.id, what: 'a term row without its record' });
				for (let p = lean?.parentId ?? null; p !== null; p = f.terms.get(p)?.parentId ?? null) {
					const at = termState.get(p);
					if (at?.th === th) {
						base = at;
						break;
					}
				}
				// after a `fun`, what is left is the body's expected type, as Lean recorded it
				if (r.tag === 'fun' && r.label && r.label.text !== base.text) {
					const id = box('g');
					mr.left.push({
						id,
						kind: 'goal',
						col: th.col,
						label: '',
						code: '',
						title: [],
						say: prop(r.label),
						from: base.last
					});
					base = { last: id, text: r.label.text, th };
					th.last = id;
					th.text = r.label.text;
				}
				if (lean) termState.set(lean.id, base);
				if (r.closes && !r.children.length) close(key, th, mr, base.last);
			}
		}

		// objects the step introduced or defined
		for (const l of r.lines)
			if (!l.isProp && !l.inst)
				mr.known.push({
					id: box('o'),
					kind: 'object',
					...(l.value
						? {
								name: l.name,
								say: [
									{ t: 'text', s: ' is ' },
									{ t: 'math', f: { text: l.value } }
								] as Say
							}
						: named(l.name, l.type, 'object')),
					from: null,
					proved: null,
					lean: { name: l.name, type: l.type.text }
				});
		// a definition the lines do not carry (a `let`, a `set`): the reading's own sentence
		if (s.kind === 'define' && !mr.known.some((k) => k.kind === 'object'))
			mr.known.push({
				id: box('o'),
				kind: 'object',
				name: '',
				say: [...s.lead, ...s.say],
				from: null,
				proved: null
			});
		// the objects Lean's context gains at the step, from its record (`intro n`, `rintro ⟨x, hx⟩`,
		// `obtain`, the arms of a `rcases`, a `fun x ↦` of a term): each named one that is not a
		// proposition, not an instance and not a name Lean made up, where the lines and a
		// definition's sentence (which says the object and its value) leave it out. A tactic
		// step: the locals of its goals after that none of its goals before has; a term: its board
		if (!mr.known.some((k) => k.kind === 'object' && !k.lean)) {
			const listed = new Set(mr.known.map((k) => k.lean?.name));
			const seen = new Set<string>();
			const ts =
				r.origin === 'tactic' && r.stepId !== undefined ? f.tactics.get(r.stepId) : undefined;
			const locals = (keys: string[]) =>
				keys.flatMap((k) => {
					const g = f.goal(k);
					return g ? f.goalLocals(g) : [];
				});
			let gained: { name: string; type: Formula }[];
			if (ts) {
				const before = new Set(locals(ts.goalsBefore).map((l) => l.fvarId));
				gained = locals(ts.goalsAfter)
					.filter((l) => !l.isProp && !l.isInst && !before.has(l.fvarId))
					.map((l) => ({ name: l.name, type: { text: l.type, terms: l.terms } }));
			} else
				gained = boardAfter(model, r).goals.flatMap((g) =>
					g.objects.filter((o) => o.added && !o.inst)
				);
			for (const o of gained) {
				if (MADE.test(o.name) || listed.has(o.name)) continue;
				const key = `${o.name}|${o.type.text}`;
				if (seen.has(key)) continue;
				seen.add(key);
				mr.known.push({
					id: box('o'),
					kind: 'object',
					...named(o.name, o.type, 'object'),
					from: null,
					proved: null,
					lean: { name: o.name, type: o.type.text }
				});
			}
		}
	});

	// a small check without rows: counted at the step that holds it, and what it makes or uses
	// stands at that step's row
	for (const [id, host] of folded) {
		const mr = rowOf.get(host.id);
		if (!mr) {
			gaps.push({ row: id, what: 'a small check in a row the picture does not have' });
			continue;
		}
		rowOf.set(id, mr);
		if ((host.side ?? []).some((sd) => sd.id === id)) mr.checks = (mr.checks ?? 0) + 1;
	}

	// facts: made at a row, or where the claim that proves them closes
	for (const t of threads.list) {
		if (t.made === null) continue;
		// a fact made inside a small check the picture folds lives only inside that check (the
		// variable of a `fun h ↦ by …`): the steps after it never have it, so it is not drawn,
		// as when the check is drawn and the row that makes it is not one of the picture's
		if (folded.has(t.made)) {
			gaps.push({ row: t.made, what: `fact ${t.vars[0].name} made inside a folded check` });
			continue;
		}
		const made = model.byId.get(t.made);
		// a fact the claim's row makes that Lean's context already has inside the claim is not
		// proved by it: it is supposed there, to prove the claim (`suffices h : P by …`)
		const inner = made ? claimGoal.get(made.id) : undefined;
		const innerGoal = inner ? f.goal(inner) : undefined;
		const v0 = t.vars[0];
		const supposed =
			!!innerGoal &&
			f.goalLocals(innerGoal).some((l) => l.name === v0.name && flat(l.type) === flat(v0.type));
		if (supposed) {
			const host = rowOf.get(t.made);
			if (!host) {
				gaps.push({ row: t.made, what: `fact ${v0.name} made at a row the picture does not have` });
				continue;
			}
			known(t, 0, host, null);
			const k = host.known.find((b) => b.id === factBox.get(v0.fvarId));
			if (k) k.supposed = true;
			continue;
		}
		const closedAt = made && made.children.length ? deferred.get(made.id) : undefined;
		const host = closedAt
			? out.find((m) => m.left.some((b) => b.id === closedAt))
			: (rowOf.get(t.made) ?? caseHost.get(t.made));
		if (!host) {
			gaps.push({
				row: t.made,
				what: `fact ${t.vars[0].name} made at a row the picture does not have`
			});
			continue;
		}
		known(t, 0, host, closedAt ?? null);
		const goal = proves.get(t.made);
		if (goal && isHypothesis(t.vars[0].type, goal)) {
			const k = host.known.find((b) => b.id === factBox.get(t.vars[0].fvarId));
			if (k) k.hypothesis = true;
		}
	}
	// order: page order of the rows; successors after their first box
	for (const t of threads.list)
		t.vars.forEach((v, i) => {
			if (i === 0 || !v.from || (t.made !== null && folded.has(t.made))) return;
			const host = rowOf.get(v.from);
			if (host) known(t, i, host, null);
			else
				gaps.push({
					row: v.from,
					what: `fact ${v.name} rewritten at a row the picture does not have`
				});
		});
	// uses: from the variable in force at the row
	for (const t of threads.list)
		for (const u of t.uses) {
			if (!u.named) continue;
			const host = rowOf.get(u.row);
			if (!host) continue;
			let v = 0;
			t.vars.forEach((vr, i) => {
				if (vr.from && (threads.index.get(vr.from) ?? Infinity) <= u.at) v = i;
			});
			const id = factBox.get(t.vars[v].fvarId);
			if (id && !host.uses.includes(id)) host.uses.push(id);
		}

	// the facts a step's proof used, where its reading names them: a step Lean checks by itself
	// (`omega`, `linarith`, `simp` with no facts given) says "using h" from Lean's record
	// (`usedFactsIn` in read.ts, `machineSay` in sentences.ts): the statements among `directFVars`
	// whose name the reader sees, each the variable in force. A step given its facts (`simp [h]`)
	// names those, and their lines are the named uses above.
	const hyps = model.data.hyps;
	for (const r of all) {
		if (r.origin !== 'tactic' || r.stepId == null) continue;
		if (r.hints.some((h) => !/^using!?\s/u.test(h)) || stepSay(r).kind !== 'checks') continue;
		const host = rowOf.get(r.id);
		if (!host) continue;
		for (const fv of (f.tactics.get(r.stepId)?.directFVars as string[] | undefined) ?? []) {
			const h = hyps[fv];
			if (!h?.isProp || h.isImplementationDetail || h.inaccessible) continue;
			const id = factBox.get(fv);
			if (id && !host.uses.includes(id)) host.uses.push(id);
		}
	}

	// the start's facts in the order the statement gives them: Lean's context at the start, else
	// the order Lean made them in (`_uniq.1129` before `_uniq.1130`)
	const fvarOf = new Map<string, string>();
	for (const t of threads.list) {
		const id = factBox.get(t.vars[0].fvarId);
		if (t.made === null && id) fvarOf.set(id, t.vars[0].fvarId);
	}
	const context = boardAfter(model, null).goals[0]?.facts.map((x) => x.fvarId) ?? [];
	const made = (fv: string) => Number(/(\d+)$/.exec(fv)?.[1] ?? Infinity);
	const startRank = (k: KnownBox) => {
		const fv = fvarOf.get(k.id) ?? '';
		const i = context.indexOf(fv);
		return i >= 0 ? i : context.length + made(fv);
	};
	start.known.sort((a, b) => startRank(a) - startRank(b));

	// within a row, facts in the order the step introduced them; for a split, in the order of its
	// cases, which is the order the step names them (`rcases h with h₁ | h₂`)
	for (const m of out.slice(1)) {
		const lines = (m.row?.lines ?? []).map((l) => l.name);
		const lean = m.row?.lean ?? '';
		const at = (n: string) =>
			lean.search(
				new RegExp(
					`(?<![\\p{L}\\p{N}_'.])${n.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}_'])`,
					'u'
				)
			);
		const order =
			m.row?.move === 'split' && m.known.every((k) => at(k.name) >= 0)
				? m.known.map((k) => k.name).sort((a, b) => at(a) - at(b))
				: lines;
		const rank = (k: KnownBox) => {
			const i = order.indexOf(k.name);
			return k.kind === 'object' ? -1 : i < 0 ? order.length : i;
		};
		m.known.sort((a, b) => rank(a) - rank(b));
	}
	const touched = new Set(out.flatMap((m) => m.uses));
	for (const m of out)
		for (const k of m.known) {
			if (k.proved || k.from) touched.add(k.id);
			if (k.from) touched.add(k.from);
		}
	const replaced = new Set(out.flatMap((m) => m.known.flatMap((k) => (k.from ? [k.from] : []))));
	for (const m of out)
		for (const k of m.known) {
			k.quiet = !touched.has(k.id);
			if (replaced.has(k.id)) k.replaced = true;
		}
	return { rows: out, cols: Math.max(1, taken.length), gaps, folded: new Set(folded.keys()) };
}

/**
 * The proof has a calculation in it (a `calc` block or one of its steps). The
 * picture has no form for a chain yet: a `calc`'s steps are terms with no goal
 * of their own, so the picture read each as the claim of the whole block and
 * drew the same claim once per step, which is untrue of the proof.
 */
export function hasChain(model: ProofModel): boolean {
	return allRows(model).some(
		(r) => !!r.calc || !!r.link || r.move === 'chain' || stepSay(r).kind === 'calculation'
	);
}

/**
 * A proof by induction. The picture has no form for its cases yet: it drew each
 * case as a claim under the hypothesis's name, the induction hypothesis as a fact
 * "proved here", and "nothing left" at the induction itself (chapter 7's
 * `lt_two_pow`, seen on the site 2026-12-05). Until it has one, no picture.
 */
export function hasInduction(model: ProofModel): boolean {
	return allRows(model).some((r) => stepSay(r).kind === 'induction');
}

/**
 * A guard for what the derivation did not foresee: two boxes in the right lane,
 * one directly under the other in the same column, of the same kind and with
 * the same statement. The picture would say the same thing twice, as if a step
 * had changed nothing, or had been taken twice.
 */
export function repeats(m: Moves): boolean {
	const last = new Map<number, string>();
	const textOf = (s: Say) => s.map((p) => (p.t === 'math' ? p.f.text : p.s)).join('');
	for (const r of m.rows)
		for (const b of r.left) {
			const key = `${b.kind}|${b.label}|${b.code}|${textOf(b.title)}|${textOf(b.say)}`;
			if (last.get(b.col) === key) return true;
			last.set(b.col, key);
		}
	return false;
}

/** Below this width (CSS pixels) the right lane has room for two columns only. */
export const NARROW = 640;

/**
 * Whether the picture is worth drawing: 4 to 30 rows, at most 3 columns on the
 * right (2 on a page narrower than `NARROW`: no picture is better than a
 * cramped one), and something to see (a line from a fact to a step, or what
 * is left to prove changing at least twice). Not for a proof with a
 * calculation in it (`hasChain`: no form for a chain yet), nor for a proof by
 * induction (`hasInduction`: no form for its cases yet), nor when the picture
 * would draw the same box twice, one under the other (`repeats`). The page asks
 * with its own width; without one, the wide rule.
 */
export function movesWorth(
	model: ProofModel,
	{ width }: { width?: number } = {},
	m: Moves = movesOf(model)
): boolean {
	const most = width !== undefined && width < NARROW ? 2 : 3;
	// at least the start and three steps: a picture of two steps restates two lines of the
	// reading beside it and pushes the prose apart, showing no shape the reading does not
	if (m.rows.length < 4 || m.rows.length > 30 || m.cols > most) return false;
	if (hasChain(model) || hasInduction(model) || repeats(m)) return false;
	const uses = m.rows.some((r) => r.uses.length > 0);
	const changes = m.rows.reduce(
		(n, r) => n + r.left.filter((b) => b.kind !== 'done' && b.from !== null).length,
		0
	);
	return uses || changes >= 2;
}
