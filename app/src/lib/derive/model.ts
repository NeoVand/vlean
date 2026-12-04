/**
 * The derived model of one declaration's proof: rows, blocks, weights,
 * choices and sameness, all computed from the extractor's data.
 */
import { namespacesOf } from './facts';
import { FileIndex } from './file';
import { kindKey } from './kinds';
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
function declStart(f: FileIndex, decl: Declaration): { byte: number; line: number } {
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
	const cx: BuildContext = { f, namespaces, tree };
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

	if (bodyTerm) {
		mode = 'term';
		const tcx: TermContext = { ...cx, byRoots: byRootsOf(f, rootTactics) };
		rows = termRows(tcx, bodyTerm);
		given = givenOf(f.termLocals(bodyTerm));
		bodyByte = bodyTerm.range?.[2] ?? bodyByte;
	} else if (rootTactics.length) {
		mode = 'tactic';
		rows = tacticRows(cx, rootTactics);
		const first = rootTactics[0];
		const key = first.goalsBefore[0];
		const g = key ? f.goal(key) : undefined;
		given = g ? givenOf(f.goalLocals(g)) : null;
		bodyByte = first.range?.[2] ?? bodyByte;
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
			const inner = walk(r.children, r, depth + 1);
			r.weight = inner;
			if (r.role === 'step') {
				steps++;
				weight += 1;
			}
			weight += inner;
		}
		markSame(list);
		return weight;
	};
	walk(rows, null, 0);

	return {
		decl,
		mode,
		statement: decl.type,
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
		isProp: l.isProp
	});
	return {
		objects: locals.filter((l) => !l.isProp && !l.isInst).map(line),
		facts: locals.filter((l) => l.isProp && !l.isInst).map(line),
		instances: locals.filter((l) => l.isInst).length,
		lean: '',
		range: null
	};
}

/** Shape of a block: move, syntax kind and head library fact of every row, in order. */
export function shapeOf(r: Row): string {
	const own = `${r.move ?? r.role}/${kindKey(r.kind)}/${r.facts[0]?.full ?? ''}`;
	return r.children.length ? `${own}(${r.children.map(shapeOf).join(',')})` : own;
}

/** Sibling branches with the same shape form a group. */
function markSame(list: Row[]) {
	const groups = new Map<string, Row[]>();
	for (const r of list) {
		if (r.role !== 'header' || !r.children.length) continue;
		const key = r.children.map(shapeOf).join(',');
		const g = groups.get(key) ?? [];
		g.push(r);
		groups.set(key, g);
	}
	let gi = 0;
	for (const g of groups.values()) {
		if (g.length < 2) continue;
		g.forEach((r, index) => (r.same = { group: gi, size: g.length, index }));
		gi++;
	}
}

/** All declarations of a file with their models (cheap enough to do on load). */
export function buildFile(data: LeanFile): ProofModel[] {
	return data.declarations.map((d) => buildProof(data, d));
}
