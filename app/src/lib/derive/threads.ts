/**
 * Threads: each fact of a proof as a line from the row that makes it to the
 * last row that uses it. Read from the extractor's goals, `replaces` links
 * and anatomies, and whether a row names a fact from `namedFVars`; nothing
 * here is guessed from the text.
 *
 * - A fact is a hypothesis that is a proposition, not an instance, not an
 *   implementation detail and not an auxiliary declaration. Objects are not
 *   threads: they occur in almost every term.
 * - A hypothesis rewritten in place is a new variable in Lean. Its thread
 *   follows `replaces` (new to old) back to the first variable, and keeps each
 *   variable with the row where it took over.
 * - Made at: the first row whose produced goals (or, for term rows, whose
 *   body's context) hold it while the goals it worked on did not. Facts
 *   present at the start are made in the statement.
 * - Used at: the rows whose step mentions it (`anatomy.usedFVars`). A block's
 *   recorded term contains its inner steps' terms, so a use is counted at the
 *   innermost row only: each row loses whatever its inner rows use.
 *   Known limit: a fact used both by a block directly and inside it is
 *   counted inside only. The extractor would have to record direct uses.
 * - A use is named when Lean's record says the row's own text names it
 *   (`namedFVars` of the steps the row owns, not of its inner rows); otherwise
 *   silent: an instance argument, or automation taking it from the context.
 * - A row whose text names a fact that is not in the proof term Lean built
 *   (`simp [h]` where `h` was not needed) is a use of a third kind: named,
 *   not in the term. Nothing here reads the text.
 */
import type { FileIndex } from './file';
import { allRows } from './folding';
import { indexOf } from './model';
import type { Hyp, TacticStep, TermStep } from './schema';
import type { ProofModel, Row } from './types';

/** One variable of a thread: the first, or one that took over at a row. */
export interface ThreadVar {
	fvarId: string;
	name: string;
	type: string;
	/** The row where this variable took over; null for the first variable. */
	from: string | null;
	/** The link to the previous variable is the infoview's same-name heuristic. */
	heuristic?: boolean;
}

export interface ThreadUse {
	row: string;
	/** Index of the row in page order (everything unfolded). */
	at: number;
	/** Named by the row's own text, per Lean's record (`namedFVars`). */
	named: boolean;
	/** In the proof term the row built; false: named here, not in the proof Lean built. */
	inTerm: boolean;
}

export interface Thread {
	/** The first variable's fvar id. */
	id: string;
	vars: ThreadVar[];
	/** The row that makes it; null when it is in the statement. */
	made: string | null;
	/** Index of `made` in page order; -1 for the statement. */
	madeAt: number;
	uses: ThreadUse[];
}

export interface Threads {
	list: Thread[];
	/** Thread of any of its variables. */
	byFVar: Map<string, Thread>;
	/** Rows in page order, everything unfolded. */
	rows: Row[];
	index: Map<string, number>;
	/** Per row, the hypotheses its own text names (innermost), per Lean's record. */
	namedAt: Map<string, Set<string>>;
	/** Per row, the hypotheses in the term it built itself (innermost). */
	usedAt: Map<string, Set<string>>;
}

const cache = new WeakMap<ProofModel, Threads>();

export function isFact(h: Hyp | undefined): boolean {
	return !!h && h.isProp && !h.isInstImplicit && !h.isImplementationDetail && !h.isAuxDecl;
}

function goalHyps(f: FileIndex, keys: string[] | undefined): string[] {
	const out: string[] = [];
	for (const k of keys ?? []) out.push(...(f.goal(k)?.hyps ?? []));
	return out;
}

function anatomies(s: TacticStep | TermStep): number[] {
	const a = s.anatomy as number | number[] | undefined;
	return typeof a === 'number' ? [a] : (a ?? []);
}

export function threadsOf(model: ProofModel): Threads {
	const hit = cache.get(model);
	if (hit) return hit;
	const t = buildThreads(model);
	cache.set(model, t);
	return t;
}

/**
 * Which row each recorded step belongs to, page order, and the rule that
 * counts a use at the innermost row only. Shared by the threads of a proof's
 * facts and by the uses of a constant (a result of the file, on the file page).
 */
interface Owners {
	rows: Row[];
	index: Map<string, number>;
	/** The nearest row above a step that can use something (bullets and `<;>` headers skipped). */
	ownerOf: (id: number) => Row | null;
	/** The row whose own text a step is part of; null for a bullet's or side-proof header's. */
	namerOf: (id: number) => Row | null;
	inDecl: (s: TacticStep | TermStep) => boolean;
	/** Per row, what it uses itself: `raw` minus what its inner rows use. */
	innermost: (raw: Map<string, Set<string>>) => Map<string, Set<string>>;
}

const ownersCache = new WeakMap<ProofModel, Owners>();

function ownersOf(model: ProofModel): Owners {
	const hit = ownersCache.get(model);
	if (hit) return hit;
	const f = indexOf(model.data);
	const rows = allRows(model);
	const index = new Map(rows.map((r, i) => [r.id, i]));

	// Which row a step id belongs to.
	const rowOfStep = new Map<number, Row>();
	for (const r of rows) {
		if (r.stepId === undefined) continue;
		rowOfStep.set(r.stepId, r);
		for (const m of r.merged ?? []) rowOfStep.set(m, r);
	}
	const parentOf = (id: number): number | null =>
		f.tactics.get(id)?.parentId ?? f.terms.get(id)?.parentId ?? null;
	/**
	 * The nearest row above a step that can use something. Bullets and `<;>`
	 * headers are skipped; a `calc` header is kept: its relation steps proved by
	 * terms are recorded in its own term.
	 */
	const ownerOf = (id: number): Row | null => {
		let p: number | null = id;
		while (p !== null) {
			const r = rowOfStep.get(p);
			if (r && (r.role === 'step' || r.tag === 'calc')) return r;
			p = parentOf(p);
		}
		return null;
	};
	// A step belongs to the nearest row above it of any kind; what a bullet or
	// a side-proof header names is its inner rows' (they record it themselves).
	const namerOf = (id: number): Row | null => {
		let p: number | null = id;
		while (p !== null) {
			const r = rowOfStep.get(p);
			if (r) return r.role === 'step' ? r : null;
			p = parentOf(p);
		}
		return null;
	};
	const inDecl = (s: TacticStep | TermStep) => f.inDecl(model.decl, s.range);

	// Innermost only: take away from each row what its inner rows use. A
	// wrapper (`classical`) is drawn flat, its block's rows following it as
	// siblings; those count as inside it, as its range says.
	const inside = (a: Row, b: Row) =>
		!a.children.length &&
		!!a.range &&
		!!b.range &&
		b.range[2] >= a.range[2] &&
		b.range[5] <= a.range[5] &&
		!(b.range[2] === a.range[2] && b.range[5] === a.range[5]);
	const innermost = (raw: Map<string, Set<string>>) => {
		const uses = new Map<string, Set<string>>();
		/** Process a list of siblings; returns everything each row and its inner rows use. */
		const level = (list: Row[]): Set<string>[] => {
			const subtree = Array.from({ length: list.length }, () => new Set<string>());
			for (let i = list.length - 1; i >= 0; i--) {
				const r = list[i];
				const all = new Set<string>();
				for (const sub of level([...(r.side ?? []), ...r.children]))
					for (const id of sub) all.add(id);
				for (let j = i + 1; j < list.length && inside(r, list[j]); j++)
					for (const id of subtree[j]) all.add(id);
				const own = new Set(raw.get(r.id) ?? []);
				for (const id of all) own.delete(id);
				uses.set(r.id, own);
				for (const id of raw.get(r.id) ?? []) all.add(id);
				subtree[i] = all;
			}
			return subtree;
		};
		level(model.rows);
		return uses;
	};
	const out: Owners = { rows, index, ownerOf, namerOf, inDecl, innermost };
	ownersCache.set(model, out);
	return out;
}

function buildThreads(model: ProofModel): Threads {
	const f = indexOf(model.data);
	const data = model.data;
	const { rows, index, ownerOf, namerOf, inDecl, innermost } = ownersOf(model);

	// Raw uses per row: tactic rows gather the anatomies of the steps they own;
	// term rows have the uses of their own term.
	const raw = new Map<string, Set<string>>();
	const add = (r: Row, ids: string[]) => {
		const s = raw.get(r.id) ?? new Set<string>();
		for (const id of ids) s.add(id);
		raw.set(r.id, s);
	};
	for (const s of [...data.tacticSteps, ...data.termSteps]) {
		if (!inDecl(s)) continue;
		const o = ownerOf(s.id);
		if (!o || o.origin !== 'tactic') continue;
		for (const a of anatomies(s)) add(o, data.anatomies[a]?.usedFVars ?? []);
	}
	for (const r of rows) if (r.origin === 'term' && r.usedFVars) add(r, r.usedFVars);

	// What each row's own text names, per Lean's record.
	const rawNamed = new Map<string, Set<string>>();
	for (const s of data.tacticSteps) {
		const ids = s.namedFVars as string[] | undefined;
		if (!ids?.length || !inDecl(s)) continue;
		const o = namerOf(s.id);
		if (!o || o.origin !== 'tactic') continue;
		const set = rawNamed.get(o.id) ?? new Set<string>();
		for (const id of ids) set.add(id);
		rawNamed.set(o.id, set);
	}

	const uses = innermost(raw);
	const namedBy = innermost(rawNamed);

	// Variables that replace earlier ones (new → old), first link wins.
	const alias = new Map<string, { old: string; heuristic: boolean }>();
	for (const s of data.tacticSteps) {
		if (!inDecl(s)) continue;
		for (const rp of s.replaces ?? []) {
			// links matched by name only (`heuristic`) are not followed: two variables Lean's
			// term does not connect stay two threads
			if (rp.newFVar !== rp.oldFVar && !rp.heuristic && !alias.has(rp.newFVar))
				alias.set(rp.newFVar, { old: rp.oldFVar, heuristic: rp.heuristic });
		}
	}
	const root = (h: string): string => {
		const seen = new Set<string>();
		while (alias.has(h) && !seen.has(h)) {
			seen.add(h);
			h = alias.get(h)?.old ?? h;
		}
		return h;
	};

	// Births, in page order.
	const threads = new Map<string, Thread>();
	const byFVar = new Map<string, Thread>();
	const varOf = (h: string, from: string | null): ThreadVar => {
		const hy = data.hyps[h];
		return {
			fvarId: h,
			name: hy?.userName ?? h,
			type: hy?.type ?? '',
			from,
			heuristic: alias.get(h)?.heuristic || undefined
		};
	};
	const meet = (h: string, row: Row | null, at: number) => {
		const r = root(h);
		if (!data.hyps[r]) return;
		let th = threads.get(r);
		if (!th) {
			if (!isFact(data.hyps[r])) return;
			th = { id: r, vars: [varOf(r, null)], made: row?.id ?? null, madeAt: at, uses: [] };
			threads.set(r, th);
			byFVar.set(r, th);
		}
		if (!byFVar.has(h)) {
			th.vars.push(varOf(h, row?.id ?? null));
			byFVar.set(h, th);
		}
	};
	const start = model.start;
	if (start?.goal) for (const h of goalHyps(f, [start.goal])) meet(h, null, -1);
	else if (start?.term !== undefined)
		for (const h of f.terms.get(start.term)?.ctx ?? []) meet(h, null, -1);

	// The row each row sits under (a case's header, the step whose block it is in).
	const parentRow = new Map<string, Row>();
	for (const r of rows) for (const c of [...(r.side ?? []), ...r.children]) parentRow.set(c.id, r);
	/**
	 * The row that opened the context a row works in: its nearest enclosing row
	 * (a case of an induction or a split, the step whose block it is), or the
	 * proof's start (null).
	 */
	const opener = (r: Row): Row | null => parentRow.get(r.id) ?? null;

	rows.forEach((r, i) => {
		// a header that is a tactic (`cases hp : p 0 <;> cases hq : q 0`) makes what its goals gain
		if (r.stepId === undefined || (r.role !== 'step' && r.origin !== 'tactic')) return;
		let before: string[];
		let after: string[];
		if (r.origin === 'tactic') {
			const s = f.tactics.get(r.stepId);
			if (!s) return;
			before = goalHyps(f, s.goalsBefore);
			after = goalHyps(f, s.produced.length ? s.produced : s.goalsAfter);
		} else {
			const own = f.terms.get(r.stepId);
			const st = r.stateTerm !== undefined ? f.terms.get(r.stateTerm) : undefined;
			if (!own || !st || st === own) return;
			before = own.ctx;
			after = st.ctx;
		}
		// a variable this row already finds in its context, never met: the row that opened
		// the context made it (`| succ n ih =>` brings `ih` into its case's rows)
		// (or a copy of a fact `cases` makes for each of its cases: its variable starts there)
		for (const h of before)
			if (!byFVar.has(h)) {
				const o = opener(r);
				meet(h, o, o ? (index.get(o.id) ?? -1) : -1);
			}
		const was = new Set(before);
		for (const h of after) if (!was.has(h)) meet(h, r, i);
	});

	// Uses, after the fact is made: in the term, named, or both.
	rows.forEach((r, i) => {
		const inTerm = uses.get(r.id) ?? new Set<string>();
		const names = namedBy.get(r.id) ?? new Set<string>();
		if (!inTerm.size && !names.size) return;
		const got = new Map<Thread, { named: boolean; inTerm: boolean }>();
		const note = (h: string, how: 'term' | 'name') => {
			const th = threads.get(root(h));
			if (!th || th.madeAt >= i) return;
			const g = got.get(th) ?? { named: false, inTerm: false };
			if (how === 'term') g.inTerm = true;
			else g.named = true;
			got.set(th, g);
		};
		for (const h of inTerm) note(h, 'term');
		for (const h of names) note(h, 'name');
		// term rows: the record has no names for term steps; a use in the term counts as named
		if (r.origin === 'term') for (const g of got.values()) g.named ||= g.inTerm;
		for (const [th, g] of got) th.uses.push({ row: r.id, at: i, ...g });
	});

	const list = [...threads.values()].sort((a, b) => a.madeAt - b.madeAt || lastAt(b) - lastAt(a));
	return { list, byFVar, rows, index, namedAt: namedBy, usedAt: uses };
}

/** Index of the thread's last use, or of where it is made when it has none. */
export function lastAt(t: Thread): number {
	return t.uses.length ? t.uses[t.uses.length - 1].at : t.madeAt;
}

/** The variable of a thread current at a row (page index). */
export function varAt(threads: Threads, t: Thread, at: number): ThreadVar {
	let cur = t.vars[0];
	for (const v of t.vars) {
		if (v.from === null) continue;
		const i = threads.index.get(v.from) ?? Infinity;
		if (i <= at) cur = v;
	}
	return cur;
}

/** Source line of a row, for "made at line 41 · used at 44, 50". */
export function lineOf(r: Row | undefined): number | null {
	return r?.range ? r.range[0] : null;
}

const scopes = new WeakMap<Threads, Map<string, string[]>>();

/** Fvar ids in a row's context: the goal it works on and the goals it leaves (tactic rows), or its terms' contexts. */
export function scopeOf(model: ProofModel, threads: Threads, row: Row): string[] {
	let cache = scopes.get(threads);
	if (!cache) {
		cache = new Map();
		scopes.set(threads, cache);
	}
	const hit = cache.get(row.id);
	if (hit) return hit;
	const f = indexOf(model.data);
	let ids: string[] = [];
	if (row.origin === 'tactic' && row.stepId !== undefined) {
		const s = f.tactics.get(row.stepId);
		if (s)
			ids = [
				...goalHyps(f, s.goalsBefore),
				...goalHyps(f, s.produced.length ? s.produced : s.goalsAfter)
			];
	} else if (row.origin === 'term' && row.stepId !== undefined) {
		ids = [
			...(f.terms.get(row.stepId)?.ctx ?? []),
			...(row.stateTerm !== undefined ? (f.terms.get(row.stateTerm)?.ctx ?? []) : [])
		];
	} else if (row.stateTerm !== undefined) {
		ids = f.terms.get(row.stateTerm)?.ctx ?? [];
	} else if (row.goal) {
		ids = f.goal(row.goal)?.hyps ?? [];
	}
	cache.set(row.id, ids);
	return ids;
}

/**
 * The fact a name written on a row refers to: the variable of that name in the
 * row's context (the latest, as Lean shows shadowed names). Null when the
 * name is not a fact there.
 */
export function factAt(model: ProofModel, threads: Threads, row: Row, name: string): Thread | null {
	const ids = scopeOf(model, threads, row);
	for (let i = ids.length - 1; i >= 0; i--) {
		const h = model.data.hyps[ids[i]];
		if (h?.userName !== name) continue;
		const t = threads.byFVar.get(ids[i]);
		if (t) return t;
	}
	return null;
}

/**
 * What the gutter draws of a thread: its id, how many uses it has, where it
 * runs and its rings. A proof's facts and a file's results are both drawn so.
 */
export interface StrandBase {
	thread: { id: string; uses: readonly unknown[] };
	lane: number;
	from: number;
	to: number;
	made: number;
	rings: Ring[];
	unused: boolean;
	namedOnly: boolean;
}

/** A thread as drawn over the visible rows. Positions are indexes into the visible list; -1 is the statement. */
export interface Strand extends StrandBase {
	thread: Thread;
	lane: number;
	from: number;
	to: number;
	/** Where the dot goes; -1 for a fact made in the statement. */
	made: number;
	/** One ring per visible row that stands for uses. */
	rings: Ring[];
	/** In no step's term (it may still be named somewhere: see `namedOnly`). */
	unused: boolean;
	/** Named somewhere, but in no step's term: "named, never in the proof Lean built". */
	namedOnly: boolean;
}

/**
 * One ring: the uses that land on one visible row. `named`: some use is named
 * by the row's text; `inTerm`: some use is in the term the row built. A ring
 * with `named` and not `inTerm` is the dotted one: named here, not in the
 * proof Lean built.
 */
export interface Ring {
	at: number;
	count: number;
	named: boolean;
	inTerm: boolean;
	folded: boolean;
}

/**
 * Lay threads over the visible rows. A use inside a folded block becomes a
 * ring on the block's row; a thread made and finished inside one folded block
 * is not drawn. Lanes are given first-fit in order of birth, the longer-lived
 * first among threads made at the same row; lane 0 is nearest the rows.
 */
export function weave(
	model: ProofModel,
	threads: Threads,
	visible: Row[],
	only?: ReadonlySet<string>
): { strands: Strand[]; lanes: number } {
	const vis = new Map(visible.map((r, i) => [r.id, i]));
	const rep = (id: string): number => {
		let r = model.byId.get(id);
		while (r) {
			const i = vis.get(r.id);
			if (i !== undefined) return i;
			if (r.same && r.same.index !== 0) {
				const j = vis.get(r.same.lead);
				if (j !== undefined) return j;
			}
			r = r.parentId ? model.byId.get(r.parentId) : undefined;
		}
		return -1;
	};
	const strands: Strand[] = [];
	for (const t of threads.list) {
		if (only && !only.has(t.id)) continue;
		const made = t.made ? rep(t.made) : -1;
		const hiddenBirth = t.made !== null && !vis.has(t.made);
		const rings = new Map<number, Ring>();
		for (const u of t.uses) {
			const at = rep(u.row);
			const g = rings.get(at) ?? { at, count: 0, named: false, inTerm: false, folded: false };
			g.count++;
			g.named ||= u.named;
			g.inTerm ||= u.inTerm;
			g.folded ||= at !== vis.get(u.row);
			rings.set(at, g);
		}
		const list = [...rings.values()].sort((a, b) => a.at - b.at);
		if (hiddenBirth && list.every((g) => g.at === made)) continue;
		strands.push({
			thread: t,
			lane: 0,
			from: made,
			to: list.length ? list[list.length - 1].at : made,
			made,
			rings: list,
			unused: !t.uses.some((u) => u.inTerm),
			namedOnly: t.uses.length > 0 && !t.uses.some((u) => u.inTerm)
		});
	}
	strands.sort((a, b) => a.from - b.from || b.to - a.to);
	const ends: number[] = [];
	for (const s of strands) {
		let k = ends.findIndex((e) => e < s.from);
		if (k < 0) {
			k = ends.length;
			ends.push(s.to);
		} else ends[k] = s.to;
		s.lane = k;
	}
	return { strands, lanes: ends.length };
}

/**
 * Where a proof uses any of some constants (a result of the file and its
 * parts), by row, in page order: in the term a row built (`anatomy.constants`
 * of the steps it owns), named by its text (`namedConstants`), or both.
 * Counted at the innermost row, as for facts. Read from Lean's record only.
 */
export function constantUses(model: ProofModel, names: ReadonlySet<string>): ThreadUse[] {
	const f = indexOf(model.data);
	const data = model.data;
	const { rows, ownerOf, namerOf, inDecl, innermost } = ownersOf(model);
	const raw = new Map<string, Set<string>>();
	const rawNamed = new Map<string, Set<string>>();
	const add = (to: Map<string, Set<string>>, r: Row, n: string) => {
		const s = to.get(r.id) ?? new Set<string>();
		s.add(n);
		to.set(r.id, s);
	};
	for (const s of [...data.tacticSteps, ...data.termSteps]) {
		if (!inDecl(s)) continue;
		const o = ownerOf(s.id);
		if (o)
			for (const a of anatomies(s))
				for (const c of data.anatomies[a]?.constants ?? []) {
					const n = f.constantName(c);
					if (names.has(n)) add(raw, o, n);
				}
		const named = (s.namedConstants as string[] | undefined) ?? [];
		if (!named.some((n) => names.has(n))) continue;
		const w = namerOf(s.id);
		if (w) for (const n of named) if (names.has(n)) add(rawNamed, w, n);
	}
	for (const r of rows) for (const n of r.usedConstants ?? []) if (names.has(n)) add(raw, r, n);
	const inTerm = innermost(raw);
	const named = innermost(rawNamed);
	const out: ThreadUse[] = [];
	rows.forEach((r, i) => {
		const t = (inTerm.get(r.id)?.size ?? 0) > 0;
		const n = (named.get(r.id)?.size ?? 0) > 0;
		if (t || n) out.push({ row: r.id, at: i, named: n, inTerm: t });
	});
	return out;
}
