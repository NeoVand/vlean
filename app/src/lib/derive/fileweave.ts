/**
 * A whole file seen from far away: its declarations in source order, its
 * results (theorems) as threads to the later declarations that use them, and
 * its definitions, structures and instances as the file's cast. The same
 * reading as a proof's facts, one scale up. Read from Lean's record only:
 *
 * - A declaration whose source range lies inside another's (constructors, a
 *   generated `ext_iff`, lemmas made by `simps`) is part of that one; its uses
 *   count for it.
 * - A use of a result is in the term Lean built for a later declaration
 *   (`valueConstants`, `typeConstants`), named by that declaration's text
 *   (`namedConstants`), or both: the same three kinds as inside a proof.
 * - A result nothing later in the file uses is "not used in this file": a dot
 *   with no line. No other mark and no judgement.
 * - Definitions are not threads: they are in almost every later statement.
 *   Each is counted by the later declarations that mention it, told apart by
 *   whether the statement mentions it (the declaration is about it) or only
 *   the proof does.
 */
import type { Declaration, LeanFile } from './schema';
import type { StrandBase } from './threads';

/** The kinds that state a result another declaration can use. */
export const RESULT_KINDS = new Set(['theorem', 'lemma']);
/** Kinds that are neither results nor the file's cast: they cannot be used. */
const NOT_CAST = new Set([...RESULT_KINDS, 'example']);

export interface WeaveDecl {
	name: string;
	kind: string;
	/** Declarations folded into this one, in source order: constructors, a recursor, `ext_iff`, … */
	parts: { name: string; kind: string }[];
}

/** A use of a result by a later declaration. */
export interface ResultUse {
	/** Index of the using declaration. */
	at: number;
	/** In the term Lean built for it. */
	inTerm: boolean;
	/** Named by its text. */
	named: boolean;
}

export interface ResultThread {
	name: string;
	/** Index of the declaration that states it. */
	at: number;
	uses: ResultUse[];
	lane: number;
}

export interface CastMention {
	at: number;
	/** The statement mentions it; false: only the proof or body does. */
	about: boolean;
}

export interface CastMember {
	name: string;
	kind: string;
	at: number;
	mentions: CastMention[];
}

export interface FileWeave {
	decls: WeaveDecl[];
	/** Declarations counted with their parts. */
	withParts: number;
	results: ResultThread[];
	/** Lanes of the results some later declaration uses (the drawing's width). */
	lanes: number;
	cast: CastMember[];
}

const start = (d: Declaration) => d.range[2];
const end = (d: Declaration) => d.range[5];

/** Declarations in source order, the outer one first; each inner one folded into the outer. */
export function foldDecls(decls: Declaration[]): {
	tops: Declaration[];
	outer: Map<string, string>;
} {
	const ds = decls
		.map((d, i) => ({ d, i }))
		.filter(({ d }) => !!d.range)
		.sort((a, b) => start(a.d) - start(b.d) || end(b.d) - end(a.d) || a.i - b.i)
		.map(({ d }) => d);
	const tops: Declaration[] = [];
	const outer = new Map<string, string>();
	for (const x of ds) {
		let host: Declaration | undefined;
		for (let k = tops.length - 1; k >= 0; k--) {
			const t = tops[k];
			if (start(t) <= start(x) && end(x) <= end(t)) {
				host = t;
				break;
			}
		}
		if (host) outer.set(x.name, host.name);
		else {
			tops.push(x);
			outer.set(x.name, x.name);
		}
	}
	return { tops, outer };
}

/** First-fit lanes in order of birth; returns the lane count. */
function laneUp(threads: ResultThread[]): number {
	const ends: number[] = [];
	for (const t of threads) {
		const last = t.uses[t.uses.length - 1].at;
		let k = ends.findIndex((e) => e < t.at);
		if (k < 0) {
			k = ends.length;
			ends.push(last);
		} else ends[k] = last;
		t.lane = k;
	}
	return ends.length;
}

export function fileWeave(data: LeanFile): FileWeave {
	// a notation's parser declaration has its own page, but no place in the file's weave
	const decls = data.declarations.filter(
		(d) => !(d.info as { syntaxCommand?: string } | undefined)?.syntaxCommand
	);
	const { tops, outer } = foldDecls(decls);
	const idx = new Map(tops.map((t, i) => [t.name, i]));
	const members = new Map<string, Declaration[]>(tops.map((t) => [t.name, []]));
	for (const d of decls) {
		const o = outer.get(d.name);
		if (o) members.get(o)?.push(d);
	}
	const name = (c: string | number) => (typeof c === 'number' ? (data.constantNames[c] ?? '') : c);
	/** Top-level declarations of this file a list of constants holds, folded. */
	const ofFile = (list: unknown) => {
		const out = new Set<string>();
		for (const c of (list as (string | number)[] | undefined) ?? []) {
			const o = outer.get(name(c));
			if (o) out.add(o);
		}
		return out;
	};

	const results: ResultThread[] = [];
	const cast: CastMember[] = [];
	const threadOf = new Map<string, ResultThread>();
	const castOf = new Map<string, CastMember>();
	tops.forEach((t, i) => {
		if (RESULT_KINDS.has(t.kind)) {
			const th: ResultThread = { name: t.name, at: i, uses: [], lane: -1 };
			results.push(th);
			threadOf.set(t.name, th);
		} else if (!NOT_CAST.has(t.kind)) {
			const c: CastMember = { name: t.name, kind: t.kind, at: i, mentions: [] };
			cast.push(c);
			castOf.set(t.name, c);
		}
	});

	tops.forEach((t, i) => {
		const type = new Set<string>();
		const value = new Set<string>();
		const named = new Set<string>();
		for (const m of members.get(t.name) ?? []) {
			for (const n of ofFile(m.typeConstants)) type.add(n);
			for (const n of ofFile(m.valueConstants)) value.add(n);
			for (const n of ofFile(m.namedConstants)) named.add(n);
		}
		const earlier = (n: string) => n !== t.name && (idx.get(n) ?? Infinity) < i;
		for (const n of new Set([...type, ...value, ...named])) {
			if (!earlier(n)) continue;
			const inTerm = type.has(n) || value.has(n);
			const th = threadOf.get(n);
			if (th) th.uses.push({ at: i, inTerm, named: named.has(n) });
			const c = castOf.get(n);
			if (c && inTerm) c.mentions.push({ at: i, about: type.has(n) });
		}
	});
	for (const th of results) th.uses.sort((a, b) => a.at - b.at);
	for (const c of cast) c.mentions.sort((a, b) => a.at - b.at);

	const lanes = laneUp(results.filter((t) => t.uses.length));
	// a result nothing uses is a dot alone: put it in the lowest lane free at its row
	for (const t of results) {
		if (t.uses.length) continue;
		let k = 0;
		const busy = (lane: number) =>
			results.some(
				(o) =>
					o.lane === lane && o.uses.length && o.at <= t.at && t.at <= o.uses[o.uses.length - 1].at
			);
		while (busy(k)) k++;
		t.lane = k;
	}

	return {
		decls: tops.map((t) => ({
			name: t.name,
			kind: t.kind,
			parts: (members.get(t.name) ?? [])
				.filter((m) => m !== t)
				.map((m) => ({ name: m.name, kind: m.kind }))
		})),
		withParts: outer.size,
		results,
		lanes,
		cast
	};
}

/** The names a result answers to: itself and its parts (a generated `ext_iff` is the result's too). */
export function namesOf(w: FileWeave, at: number): Set<string> {
	const d = w.decls[at];
	return new Set(d ? [d.name, ...d.parts.map((p) => p.name)] : []);
}

/**
 * The results as the thread gutter draws them, over the file's declarations.
 * With `only`, just those results, laid out again in as few lanes as they need
 * (a phone shows the selected one only).
 */
export function fileStrands(
	w: FileWeave,
	only?: ReadonlySet<string>
): { strands: StrandBase[]; lanes: number } {
	const list = only ? w.results.filter((r) => only.has(r.name)) : w.results;
	const strands: StrandBase[] = list.map((r) => ({
		thread: { id: r.name, uses: r.uses },
		lane: r.lane,
		from: r.at,
		to: r.uses.length ? r.uses[r.uses.length - 1].at : r.at,
		made: r.at,
		rings: r.uses.map((u) => ({
			at: u.at,
			count: 1,
			named: u.named,
			inTerm: u.inTerm,
			folded: false
		})),
		namedOnly: r.uses.length > 0 && !r.uses.some((u) => u.inTerm),
		// named only: dashed, as in a proof; a result nothing uses is its dot alone, not the hollow mark
		unused: false
	}));
	for (const st of strands) st.unused = st.namedOnly;
	if (only) {
		const ends: number[] = [];
		for (const s of strands) {
			let k = ends.findIndex((e) => e < s.from);
			if (k < 0) {
				k = ends.length;
				ends.push(s.to);
			} else ends[k] = s.to;
			s.lane = k;
		}
	}
	return { strands, lanes: strands.reduce((n, s) => Math.max(n, s.lane + 1), 0) };
}
