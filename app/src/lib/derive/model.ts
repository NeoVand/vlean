/**
 * The derived model of one declaration's proof: rows, blocks, weights,
 * choices and sameness, all computed from the extractor's data.
 */
import { namespacesOf } from './facts';
import { FileIndex } from './file';
import { kindKey } from './kinds';
import { WORDS } from './phrasebook';
import type { Declaration, LeanFile, TacticStep, TermStep } from './schema';
import { seqTree, tacticRows, type BuildContext } from './tactic';
import { byRootsOf, termRows, type TermContext } from './term';
import type { FactLine, GivenRow, ProofModel, Row } from './types';

const indexes = new WeakMap<LeanFile, FileIndex>();

export function indexOf(data: LeanFile): FileIndex {
	let f = indexes.get(data);
	if (!f) {
		f = new FileIndex(data);
		indexes.set(data, f);
	}
	return f;
}

/** Where the declaration's own text starts: after its docstring. */
export function declStart(f: FileIndex, decl: Declaration): { byte: number; line: number } {
	const text = f.text(decl.range);
	let i = 0;
	if (text.startsWith('/-')) {
		const end = text.indexOf('-/');
		i = end < 0 ? 0 : end + 2;
	}
	while (i < text.length && /\s/.test(text[i])) i++;
	const before = text.slice(0, i);
	const byte = decl.range[2] + new TextEncoder().encode(before).length;
	const line = decl.range[0] + (before.match(/\n/g)?.length ?? 0);
	return { byte, line };
}

export function buildProof(data: LeanFile, decl: Declaration): ProofModel {
	const f = indexOf(data);
	const tree = seqTree(f);
	const namespaces = namespacesOf(decl.name);
	const cx: BuildContext = { f, namespaces, tree, declType: decl.type };
	cx.termRowsOf = (t, kids) => termRows({ ...cx, byRoots: byRootsOf(f, kids, false) }, t);
	const { byte: startByte, line: firstLine } = declStart(f, decl);
	const source = f.text([firstLine, 0, startByte, decl.range[3], decl.range[4], decl.range[5]]);

	const inDecl = (s: TacticStep | TermStep) => f.inDecl(decl, s.range);
	const rootTactics = data.tacticSteps.filter(
		(s) => s.isSeqItem && tree.parent.get(s.id) === null && inDecl(s)
	);
	const bodyTerm = data.termSteps
		.filter(
			(t) =>
				t.parentId === null &&
				t.parentTacticId === null &&
				inDecl(t) &&
				t.range &&
				t.range[5] === decl.range[5]
		)
		.sort((a, b) => (a.range?.[2] ?? 0) - (b.range?.[2] ?? 0))[0];

	let mode: ProofModel['mode'] = 'none';
	let rows: Row[] = [];
	let given: GivenRow | null = null;
	let bodyByte = decl.range[5];
	let conclusion: string | null = null;
	let startAt: ProofModel['start'] = null;

	if (bodyTerm) {
		mode = 'term';
		const tcx: TermContext = { ...cx, byRoots: byRootsOf(f, rootTactics) };
		rows = termRows(tcx, bodyTerm);
		// a theorem by equations (`| 0 => rfl | n + 1 => by …`): the steps of each arm proved `by`
		const eqs = (decl.info as { equations?: { rhs: number[] }[] } | undefined)?.equations ?? [];
		for (const eq of eqs) {
			const inArm = (s: TacticStep) =>
				!!s.range && s.range[2] >= eq.rhs[2] && s.range[5] <= eq.rhs[5];
			const arm = rootTactics.filter(inArm);
			if (
				arm.length &&
				!rows.some((r) => r.range && r.range[2] >= eq.rhs[2] && r.range[5] <= eq.rhs[5])
			)
				rows.push(...tacticRows(cx, arm));
		}
		given = givenOf(f.termLocals(bodyTerm));
		bodyByte = bodyTerm.range?.[2] ?? bodyByte;
		conclusion = bodyTerm.expectedType ?? null;
		startAt = { term: bodyTerm.id };
	} else if (rootTactics.length) {
		mode = 'tactic';
		rows = tacticRows(cx, rootTactics);
		const first = rootTactics[0];
		const key = first.goalsBefore[0];
		const g = key ? f.goal(key) : undefined;
		given = g ? givenOf(f.goalLocals(g)) : null;
		bodyByte = first.range?.[2] ?? bodyByte;
		conclusion = g?.type ?? null;
		startAt = key ? { goal: key } : null;
	}

	if (given) {
		const sig = f.text([0, 0, startByte, 0, 0, bodyByte]).replace(/\s*:=\s*(by)?\s*$/u, '');
		given.lean = sig;
		if (!given.objects.length && !given.facts.length && !given.instances) given = null;
	}

	const byId = new Map<string, Row>();
	let steps = 0;
	let total = 0;
	const walk = (list: Row[], parent: Row | null, depth: number): number => {
		let weight = 0;
		for (const r of list) {
			r.parentId = parent?.id ?? null;
			r.depth = depth;
			byId.set(r.id, r);
			total++;
			let inner = walk(r.children, r, depth + 1);
			for (const sd of r.side ?? []) {
				sd.parentId = r.id;
				sd.depth = depth + 1;
				byId.set(sd.id, sd);
				total++;
				sd.weight = walk(sd.children, sd, depth + 2);
				inner += sd.weight;
			}
			r.weight = inner;
			if (r.role === 'step') {
				steps++;
				weight += 1;
			}
			weight += inner;
		}
		carryGoals(list);
		markSame(list);
		return weight;
	};
	walk(rows, null, 0);

	return {
		data,
		decl,
		mode,
		statement: decl.type,
		conclusion,
		start: startAt,
		given,
		rows,
		byId,
		steps,
		totalRows: total,
		sourceLines: decl.range[3] - firstLine + 1,
		source,
		firstLine
	};
}

function givenOf(locals: ReturnType<FileIndex['locals']>): GivenRow {
	const line = (l: (typeof locals)[number]): FactLine => ({
		name: l.name,
		type: { text: l.type },
		value: l.value,
		isProp: l.isProp,
		...(l.isInst ? { inst: true } : {})
	});
	// an instance argument that is a proposition (`[Fact (Nat.Prime p)]`) is a condition
	return {
		objects: locals.filter((l) => !l.isProp && !l.isInst).map(line),
		facts: locals.filter((l) => l.isProp).map(line),
		instances: locals.filter((l) => l.isInst && !l.isProp).length,
		lean: '',
		range: null
	};
}

/** Shape of a block: move, syntax kind and head library fact of every row, in order. */
export function shapeOf(r: Row): string {
	const own = `${r.move ?? r.role}/${kindKey(r.kind)}/${r.facts[0]?.full ?? ''}`;
	return r.children.length ? `${own}(${r.children.map(shapeOf).join(',')})` : own;
}

/** The Lean text of a block's body: what must be identical for two blocks to share a deck. */
function bodyText(r: Row): string {
	return r.children.map((c) => c.lean.trim()).join('\n');
}

/**
 * Sibling branch blocks whose bodies have the same shape and exactly the same
 * Lean text form one deck. Blocks of the same shape whose text differs are not
 * merged: nothing here can show what differs yet.
 */
function markSame(list: Row[]) {
	const groups = new Map<string, Row[]>();
	for (const r of list) {
		if (r.role !== 'header' || !r.children.length) continue;
		const key = `${r.children.map(shapeOf).join(',')}\u0000${bodyText(r)}`;
		const g = groups.get(key) ?? [];
		g.push(r);
		groups.set(key, g);
	}
	for (const g of groups.values()) {
		if (g.length < 2) continue;
		const members = g.map((r) => r.id);
		g.forEach((r, index) => (r.same = { lead: g[0].id, size: g.length, index, members }));
	}
}

/**
 * When the goals a step produced are each taken up by a branch block right
 * after it (bullets, `case`, arms), the blocks carry the goals: the step says
 * only how many, and each case's new facts move to its block's header.
 */
function carryGoals(list: Row[]) {
	list.forEach((r, i) => {
		const produced = r.producedMvars ?? [];
		if (!produced.length || (!r.after.length && !r.cases.length)) return;
		const takers = new Map<string, Row>();
		for (const c of r.children) if (c.role === 'header' && c.goalMvar) takers.set(c.goalMvar, c);
		for (let j = i + 1; j < list.length && list[j].role === 'header'; j++) {
			const h = list[j];
			if (h.goalMvar && !takers.has(h.goalMvar)) takers.set(h.goalMvar, h);
		}
		if (!produced.every((m) => takers.has(m))) return;
		for (const c of r.cases) {
			const m = produced[r.cases.indexOf(c)];
			const h = m ? takers.get(m) : undefined;
			if (h && c.added.length) h.lines = [...c.added, ...h.lines];
		}
		r.cases = [];
		r.after = [];
		r.below = produced.length;
		if (r.move === 'split') return;
		const last = r.phrase[r.phrase.length - 1];
		const below = { k: 'word' as const, s: WORDS.enoughBelow(produced.length) };
		if (last?.k === 'word' && last.s === WORDS.enoughAfter) r.phrase[r.phrase.length - 1] = below;
		else r.phrase.push({ k: 'word', s: ',' }, below);
	});
}

/** All declarations of a file with their models (cheap enough to do on load). */
export function buildFile(data: LeanFile): ProofModel[] {
	return data.declarations.map((d) => buildProof(data, d));
}

/** The exact source text of a row, as written in the file. */
export function sourceText(model: ProofModel, row: Row): string {
	return indexOf(model.data).text(row.range);
}
