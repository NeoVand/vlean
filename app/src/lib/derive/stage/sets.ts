/**
 * Part 3 of the stage: sets and maps. Types are shapes, sets are parts of a
 * shape, elements are dots, functions are arrows between shapes (between
 * regions when an image is drawn). Read only from the typed term trees.
 *
 * Regions are parts of a shape cut by plain lines, never free blobs: a set
 * and its complement split the shape in two; a second set unrelated to the
 * first overlaps it, dashed, with the words "relation not known"; a third and
 * later ones are chips beside the shape. Nothing suggests a size.
 */
import type { PNode } from '../pieces';
import type { Formula } from '../types';
import type { Source, StageFact } from './layout';
import { formulaOf, nodeKids, ORDERED, quantified, rootOf, treeOf } from './read';

type LocalType = (fvarId: string) => Formula | undefined;

export interface SetLabel {
	text: string;
	formula: Formula;
}

export interface SetRegion {
	/** The class of equal sets (an equation merges two regions into one with both labels). */
	key: string;
	labels: SetLabel[];
	/** The facts that put it there (equations, memberships, images). */
	sources: Source[];
	/** A context variable that is one of its labels. */
	fvar?: string;
	claim: boolean;
	added: boolean;
	touched: boolean;
}

export interface SetDot {
	key: string;
	labels: SetLabel[];
	/**
	 * Where the granted memberships put it: in a half (0, 1) and not in the second
	 * region; in the second region, half not known; in both the second region and
	 * a half; outside the second region, half not known; or the margin when no
	 * membership places it, or when they cannot be laid out together.
	 */
	where:
		| { k: 'half'; half: number }
		| { k: 'second' }
		| { k: 'both'; half: number }
		| { k: 'outside' }
		| { k: 'margin' };
	hollow: boolean;
	/** Its memberships in drawn regions, as the facts give them (the tests check the place against them). */
	memberships: SetMembership[];
	/** The memberships could not be laid out together: drawn as tags beside the hollow dot. */
	tags: boolean;
	fvar?: string;
	sources: Source[];
	claim: boolean;
	added: boolean;
	touched: boolean;
}

export interface SetMembership {
	/** The drawn region: a half, the second region, or a chip (no place in the shape). */
	place: 'part0' | 'part1' | 'second' | 'chip';
	not: boolean;
	source: Source;
	/** The fact as written, `e ∈ B b`. */
	text: string;
}

export interface SetShape {
	key: string;
	/** The type, as Lean prints it. */
	label: string;
	fvar?: string;
	/** The first set and its complement split the shape: two halves. One region alone: one part. */
	parts: SetRegion[];
	split: boolean;
	/** A second set: inside a part (`⊆`), apart (`Disjoint`), or overlapping with its relation not known. */
	second?: { region: SetRegion; relation: 'inside' | 'apart' | 'unknown'; part?: number };
	/** Third and later sets, as chips beside the shape. */
	chips: SetRegion[];
	dots: SetDot[];
}

export interface ArrowEnd {
	shape: string;
	/** The region the arrow runs from or to (an image is drawn). */
	region?: string;
}

export interface SetArrow {
	key: string;
	name: string;
	fvar?: string;
	from: ArrowEnd;
	to: ArrowEnd;
	injective?: Source;
	surjective?: Source;
	/** Left to right above the row of shapes, right to left below. */
	above: boolean;
	sources: Source[];
	added: boolean;
	touched: boolean;
}

/** `f x` drawn as a dot in the target shape, joined to `x` by a thin arrow labelled `f`. */
export interface SetMap {
	fn: string;
	from: string;
	to: string;
	fromShape: string;
	toShape: string;
}

export interface SetsPicture {
	shapes: SetShape[];
	arrows: SetArrow[];
	maps: SetMap[];
	/** The claim `x = y` between two dots: a dashed gold join. */
	claimJoins: { a: string; b: string; text: string }[];
	/** Something in the picture comes from the claim. */
	claim: boolean;
	/** The step touches the picture: a fact it draws was used or added, or an object in it was added (always at the start). */
	touched: boolean;
}

/** What a rule of this part makes of one proposition. */
type SetFact =
	| { k: 'seteq'; a: PNode; b: PNode }
	| { k: 'mem'; elem: PNode; set: PNode; not: boolean }
	| { k: 'subset'; a: PNode; b: PNode }
	| { k: 'disjoint'; a: PNode; b: PNode }
	| { k: 'elemeq'; a: PNode; b: PNode }
	| { k: 'fun'; prop: 'injective' | 'surjective' | 'bijective'; fn: PNode };

const PROPS: Record<string, 'injective' | 'surjective' | 'bijective'> = {
	'Function.Injective': 'injective',
	'Function.Surjective': 'surjective',
	'Function.Bijective': 'bijective'
};

/** A node's text without parentheses that only group it. */
function bare(text: string): string {
	let t = text.trim();
	for (;;) {
		if (!t.startsWith('(') || !t.endsWith(')')) return t;
		let depth = 0;
		const cps = Array.from(t);
		for (let i = 0; i < cps.length; i++) {
			if (cps[i] === '(') depth++;
			else if (cps[i] === ')') depth--;
			if (depth === 0 && i < cps.length - 1) return t;
		}
		t = cps.slice(1, -1).join('').trim();
	}
}

/** A formula without the parentheses that only group it (its pieces shifted to match). */
function bareFormula(f: Formula): Formula {
	const b = bare(f.text);
	if (b === f.text) return f;
	const cs = Array.from(f.text);
	const n = Array.from(b).length;
	let o = 0;
	while (o < cs.length && cs.slice(o, o + n).join('') !== b) o++;
	return {
		text: b,
		terms: (f.terms ?? [])
			.map((t) => ({ ...t, s: t.s - o, e: t.e - o }))
			.filter((t) => t.s >= 0 && t.e <= n)
	};
}

/** The type of a node: its own, or a context variable's, as Lean prints it. */
function typeText(n: PNode, lt: LocalType): string | undefined {
	if (n.term.type) return n.term.type;
	if (n.term.k === 'fvar' && n.term.ref) return lt(n.term.ref)?.text;
	return undefined;
}

/** `Set X` → `X`. */
function setOf(n: PNode, lt: LocalType): string | null {
	const t = typeText(n, lt);
	return t?.startsWith('Set ') ? bare(t.slice(4)) : null;
}

function readAt(n: PNode, lt: LocalType, elementTypes: Set<string>): SetFact | null {
	const head = n.term.head;
	const kids = nodeKids(n);
	if (head === 'Not' && kids.length === 1 && kids[0].term.head === 'Membership.mem') {
		const m = readAt(kids[0], lt, elementTypes);
		return m && m.k === 'mem' ? { ...m, not: true } : null;
	}
	if (head === 'Membership.mem' && kids.length === 2 && setOf(kids[1], lt))
		return { k: 'mem', elem: kids[0], set: kids[1], not: false };
	if ((head === 'Eq' || head === 'HasSubset.Subset' || head === 'Disjoint') && kids.length === 2) {
		const [a, b] = kids;
		if (setOf(a, lt) || setOf(b, lt))
			return head === 'Eq'
				? { k: 'seteq', a, b }
				: head === 'Disjoint'
					? { k: 'disjoint', a, b }
					: { k: 'subset', a, b };
		const ta = typeText(a, lt) ?? typeText(b, lt);
		if (head === 'Eq' && ta && elementTypes.has(bare(ta))) return { k: 'elemeq', a, b };
		return null;
	}
	if (head && PROPS[head] && kids.length === 1 && kids[0].term.k === 'fvar')
		return { k: 'fun', prop: PROPS[head], fn: kids[0] };
	return null;
}

/** A function object `f : A → B` between two types: its domain and codomain, as Lean prints them. */
function arrowType(t: Formula): [string, string] | null {
	const tree = treeOf(t);
	const root = tree ? rootOf(tree) : null;
	if (!root || root.term.k !== 'sub' || root.term.head) return null;
	const kids = nodeKids(root);
	const ops = root.kids
		.filter((k) => k.kind === 'text')
		.map((k) => k.text.trim())
		.filter(Boolean);
	if (kids.length !== 2 || ops.length !== 1 || ops[0] !== '→') return null;
	return [bare(kids[0].text), bare(kids[1].text)];
}

export interface SetsInput {
	objects: { fvarId: string; name: string; type: Formula; added: boolean; used: boolean }[];
	/** The granted facts no other part draws. */
	facts: StageFact[];
	claim: Formula | null;
	lt: LocalType;
	start: boolean;
}

function uniq(sources: Source[]): Source[] {
	return sources.filter(
		(s, i) =>
			sources.findIndex(
				(x) => x.fvarId === s.fvarId && x.claim === s.claim && x.text === s.text
			) === i
	);
}

/**
 * A set the picture can draw as a region: a named set, a complement, an
 * image, the empty set or the whole type; a member of a family (`f a` with
 * `f : α → Set X`, `B i`) and a set written by a condition (`{x | p x}`). A
 * union, an intersection or a difference would need regions of a size the
 * facts do not give.
 */
function drawable(n: PNode): boolean {
	const kids = nodeKids(n);
	if (n.term.k === 'fvar' || n.term.k === 'const') return true;
	// a family's member: a context function applied (its type, `Set X`, is checked by the caller)
	if (n.term.k === 'sub' && !n.term.head && kids.length >= 2 && kids[0].term.k === 'fvar')
		return true;
	switch (n.term.head) {
		// a set written by a condition, `{x | p x}`
		case 'setOf':
		case 'Set.ofPred':
			return true;
		case 'Compl.compl':
			return kids.length === 1 && drawable(kids[0]);
		case 'Set.image':
			return kids.length === 2 && kids[0].term.k === 'fvar' && drawable(kids[1]);
		case 'EmptyCollection.emptyCollection':
		case 'Set.univ':
			return true;
		default:
			return false;
	}
}

/** Union-find with parity: a set and its complement are one class, opposite sides. */
class Classes {
	up = new Map<string, string>();
	par = new Map<string, number>();
	find(k: string): [string, number] {
		if (!this.up.has(k)) {
			this.up.set(k, k);
			this.par.set(k, 0);
		}
		let r = k;
		let p = 0;
		while (this.up.get(r) !== r) {
			p ^= this.par.get(r)!;
			r = this.up.get(r)!;
		}
		return [r, p];
	}
	/** `a` is `b` (p = 0) or the complement of `b` (p = 1). Returns false on a contradiction. */
	join(a: string, b: string, p: number): boolean {
		const [ra, pa] = this.find(a);
		const [rb, pb] = this.find(b);
		if (ra === rb) return (pa ^ pb) === p;
		this.up.set(rb, ra);
		this.par.set(rb, pa ^ pb ^ p);
		return true;
	}
}

/**
 * Plan the sets picture: which facts it draws, and the picture. Returns null
 * when nothing of this part applies (no shape would hold anything).
 */
/**
 * Where a dot goes, from its memberships in drawn regions: which half (`h`) and
 * whether in the second region (`s`). Each membership fixes one of them; the
 * second region's relation to the halves links them. Null when they cannot all
 * hold in the drawing (the dot is then hollow in the margin, its memberships
 * tags): never a place that contradicts a granted fact.
 */
export function placeDot(shape: SetShape, mems: SetMembership[]): SetDot['where'] | null {
	let h: number | null = null;
	let sec: boolean | null = null;
	let clash = false;
	const setH = (v: number) => {
		if (h !== null && h !== v) clash = true;
		h = v;
	};
	const setS = (v: boolean) => {
		if (sec !== null && sec !== v) clash = true;
		sec = v;
	};
	for (const m of mems) {
		if (m.place === 'part0') setH(m.not ? 1 : 0);
		else if (m.place === 'part1') setH(m.not ? 0 : 1);
		else if (m.place === 'second') setS(!m.not);
	}
	if (!clash && sec === true && shape.second) {
		// inside a part: in the second region is in that part; apart: in the other half
		if (shape.second.relation === 'inside') setH(shape.second.part ?? 0);
		else if (shape.second.relation === 'apart') setH(1);
	}
	if (clash) return null;
	if (h === null && sec === null) return { k: 'margin' };
	if (sec === true) {
		if (h === null) return { k: 'second' };
		return shape.second?.relation === 'unknown' ? { k: 'both', half: h } : { k: 'second' };
	}
	if (h === null) return { k: 'outside' };
	return { k: 'half', half: h };
}

export function planSets(input: SetsInput): { drawn: Set<string>; picture: SetsPicture | null } {
	const { lt } = input;
	const typeObjects = input.objects.filter((o) => {
		const tree = treeOf(o.type);
		const root = tree ? rootOf(tree) : null;
		return root?.term.k === 'sort' && root.text !== 'Prop';
	});
	const typeNames = new Set(typeObjects.map((o) => o.name));
	// A function into sets (`f : α → Set X`) draws no arrow: there is no shape for it
	// to land in. Its values that facts mention are regions of `X`.
	/** Element types: context types, and the element types of any set the facts mention. */
	const elementTypes = new Set(typeNames);

	// read the facts and the claim
	const read: { fact: StageFact | null; f: Formula; node: PNode; set: SetFact }[] = [];
	const readFormula = (fact: StageFact | null, f: Formula, claim: boolean) => {
		const tree = treeOf(f);
		const root = tree ? rootOf(tree) : null;
		if (!root) return;
		if (!claim && quantified(root)) return;
		const nodes: PNode[] = [];
		const walk = (n: PNode) => {
			if (claim && n.term.head === 'And' && nodeKids(n).length === 2) nodeKids(n).forEach(walk);
			else nodes.push(n);
		};
		if (claim && root.term.head === 'Exists') return; // `∃ h, …`: listed, not drawn
		walk(root);
		for (const n of nodes) {
			const s = readAt(n, lt, elementTypes);
			if (s) read.push({ fact, f, node: n, set: s });
		}
	};
	for (const f of input.facts) {
		const tree = treeOf(f.formula);
		for (const n of tree?.nodes ?? []) {
			const t = n.term.type;
			if (t?.startsWith('Set ')) elementTypes.add(bare(t.slice(4)));
		}
	}
	for (const f of input.facts) readFormula(f, f.formula, false);
	if (input.claim) readFormula(null, input.claim, true);

	const src = (fact: StageFact | null, text: string): Source =>
		fact
			? {
					fvarId: fact.fvarId,
					name: fact.name,
					text: fact.formula.text,
					added: fact.added,
					used: fact.used,
					claim: false
				}
			: { fvarId: null, name: '', text, added: false, claim: true };

	// sets: classes with parity, their shapes, their labels, images
	const classes = new Classes();
	const setShape = new Map<string, string>();
	const setLabel = new Map<string, SetLabel>();
	const setSources = new Map<string, Source[]>();
	const setFvar = new Map<string, string>();
	const images: { fn: string; fnFvar?: string; of: string; is: string; source: Source | null }[] =
		[];
	const order: string[] = [];
	const complements = new Set<string>();
	let contradiction = false;
	const addSource = (map: Map<string, Source[]>, key: string, s: Source | null) => {
		if (!s) return;
		const l = map.get(key) ?? [];
		if (!l.some((x) => x.fvarId === s.fvarId && x.claim === s.claim && x.text === s.text))
			l.push(s);
		map.set(key, l);
	};
	const registerSet = (f: Formula, n: PNode, source: Source | null): string | null => {
		const shape = setOf(n, lt);
		if (!shape || !drawable(n)) return null;
		const key = bare(n.text);
		if (!setShape.has(key)) {
			setShape.set(key, shape);
			setLabel.set(key, { text: key, formula: bareFormula(formulaOf(f, n)) });
			order.push(key);
			classes.find(key);
		}
		if (n.term.k === 'fvar' && n.term.ref) setFvar.set(key, n.term.ref);
		addSource(setSources, key, source);
		const kids = nodeKids(n);
		if (n.term.head === 'Compl.compl' && kids.length === 1) {
			complements.add(key);
			const c = registerSet(f, kids[0], null);
			if (c && !classes.join(key, c, 1)) contradiction = true;
		} else if (n.term.head === 'Set.image' && kids.length === 2 && kids[0].term.k === 'fvar') {
			const of = registerSet(f, kids[1], null);
			if (of && !images.some((i) => i.fnFvar === kids[0].term.ref && i.of === of && i.is === key))
				images.push({
					fn: kids[0].text,
					fnFvar: kids[0].term.ref,
					of,
					is: key,
					source
				});
		}
		return key;
	};

	// context sets the step touches are regions; the others only through the facts
	for (const o of input.objects) {
		const tree = treeOf(o.type);
		const root = tree ? rootOf(tree) : null;
		if (root?.term.head !== 'Set') continue;
		// a named set no drawn fact mentions is drawn while the step touches it
		if (!(o.added || o.used || input.start)) continue;
		const elem = bare(root.text.slice(4));
		const key = o.name;
		setShape.set(key, elem);
		setLabel.set(key, {
			text: key,
			formula: { text: key, terms: [{ s: 0, e: Array.from(key).length, k: 'fvar', ref: o.fvarId }] }
		});
		setFvar.set(key, o.fvarId);
		order.push(key);
		classes.find(key);
	}

	const drawn = new Set<string>();
	const memberships: { elem: PNode; f: Formula; set: string; not: boolean; source: Source }[] = [];
	const elemEqs: { a: PNode; b: PNode; f: Formula; source: Source }[] = [];
	const subsets: { a: string; b: string; source: Source }[] = [];
	const disjoints: { a: string; b: string; source: Source }[] = [];
	const props: { fn: string; prop: 'injective' | 'surjective' | 'bijective'; source: Source }[] =
		[];
	const claimRegions: string[] = [];

	for (const r of read) {
		const s = src(r.fact, r.node.text);
		const isClaim = !r.fact;
		const id = r.fact?.fvarId;
		switch (r.set.k) {
			case 'seteq': {
				const a = registerSet(r.f, r.set.a, s);
				const b = registerSet(r.f, r.set.b, s);
				if (!a || !b) break;
				if (isClaim) claimRegions.push(a, b);
				else {
					if (!classes.join(a, b, 0)) contradiction = true;
					drawn.add(id!);
				}
				break;
			}
			case 'mem': {
				const set = registerSet(r.f, r.set.set, null);
				if (!set) break;
				memberships.push({ elem: r.set.elem, f: r.f, set, not: r.set.not, source: s });
				break;
			}
			case 'subset':
			case 'disjoint': {
				if (isClaim) break;
				const a = registerSet(r.f, r.set.a, s);
				const b = registerSet(r.f, r.set.b, s);
				if (!a || !b) break;
				(r.set.k === 'subset' ? subsets : disjoints).push({ a, b, source: s });
				break;
			}
			case 'elemeq':
				elemEqs.push({ a: r.set.a, b: r.set.b, f: r.f, source: s });
				break;
			case 'fun':
				if (!isClaim) props.push({ fn: r.set.fn.term.ref!, prop: r.set.prop, source: s });
				break;
		}
	}
	if (contradiction) return { drawn: new Set(), picture: null };

	// shapes: context types, and element types of drawn sets and dots, in order of first appearance
	const shapeOrder: string[] = [];
	const addShape = (t: string) => {
		if (!shapeOrder.includes(t)) shapeOrder.push(t);
	};
	for (const o of typeObjects) addShape(o.name);
	for (const k of order) addShape(setShape.get(k)!);

	const focus = (sources: Source[], fvar?: string) =>
		input.start ||
		sources.some((s) => s.claim || s.added || s.used) ||
		(!!fvar && input.objects.some((o) => o.fvarId === fvar && (o.added || o.used)));

	const regionOf = (root: string, side: number): SetRegion => {
		const keys = order.filter((k) => {
			const [r, p] = classes.find(k);
			return r === root && p === side;
		});
		const sources = uniq(keys.flatMap((k) => setSources.get(k) ?? []));
		const fvar = keys.map((k) => setFvar.get(k)).find((x) => x);
		// the shortest name first (a context set's own name, then the shorter expression)
		const labels = keys
			.map((k) => setLabel.get(k)!)
			.sort((a, b) => Array.from(a.text).length - Array.from(b.text).length);
		return {
			key: `${root}\u0000${side}`,
			labels,
			sources,
			fvar,
			claim: keys.some((k) => claimRegions.includes(k)),
			added:
				(!!fvar && input.objects.some((o) => o.fvarId === fvar && o.added)) ||
				(sources.length > 0 && sources.every((s) => s.added)),
			touched: focus(sources, fvar)
		};
	};

	// where each set key is drawn: shape, part (half), or second region, or a chip
	const placeOf = new Map<
		string,
		{ shape: string; where: 'part' | 'second' | 'chip'; part: number }
	>();
	const shapes: SetShape[] = [];
	for (const sk of shapeOrder) {
		const roots: string[] = [];
		for (const k of order) {
			if (setShape.get(k) !== sk) continue;
			const [r] = classes.find(k);
			if (!roots.includes(r)) roots.push(r);
		}
		const sides = (r: string) =>
			new Set(order.filter((k) => classes.find(k)[0] === r).map((k) => classes.find(k)[1]));
		const primary = roots.find((r) => sides(r).size === 2) ?? roots[0];
		const split = !!primary && sides(primary).size === 2;
		const parts: SetRegion[] = [];
		if (primary) {
			// the side holding the earliest-mentioned set that is not a complement goes first
			const inClass = order.filter((k) => classes.find(k)[0] === primary);
			const firstKey = inClass.find((k) => !complements.has(k)) ?? inClass[0];
			const firstSide = classes.find(firstKey)[1];
			parts.push(regionOf(primary, firstSide));
			if (split) parts.push(regionOf(primary, 1 - firstSide));
			for (const k of order)
				if (classes.find(k)[0] === primary)
					placeOf.set(k, {
						shape: sk,
						where: 'part',
						part: classes.find(k)[1] === firstSide ? 0 : 1
					});
		}
		let second: SetShape['second'];
		const chips: SetRegion[] = [];
		for (const r of roots) {
			if (r === primary) continue;
			const region = regionOf(r, 0);
			const keysOfR = order.filter((k) => classes.find(k)[0] === r);
			if (!second) {
				// inside a part (`⊆`), apart from it (`Disjoint`), or relation not known
				let relation: 'inside' | 'apart' | 'unknown' = 'unknown';
				let part: number | undefined;
				for (const s of subsets) {
					if (!keysOfR.includes(s.a)) continue;
					const at = placeOf.get(s.b);
					if (at?.where === 'part') {
						relation = 'inside';
						part = at.part;
						region.sources.push(s.source);
						if (s.source.fvarId) drawn.add(s.source.fvarId);
					}
				}
				if (relation === 'unknown')
					for (const d of disjoints) {
						const other = keysOfR.includes(d.a) ? d.b : keysOfR.includes(d.b) ? d.a : null;
						const at = other ? placeOf.get(other) : undefined;
						if (at?.where === 'part' && !split) {
							relation = 'apart';
							region.sources.push(d.source);
							if (d.source.fvarId) drawn.add(d.source.fvarId);
						}
					}
				second = { region, relation, part };
				for (const k of keysOfR) placeOf.set(k, { shape: sk, where: 'second', part: 0 });
			} else {
				chips.push(region);
				for (const k of keysOfR) placeOf.set(k, { shape: sk, where: 'chip', part: 0 });
			}
		}
		shapes.push({
			key: sk,
			label: sk,
			fvar: typeObjects.find((o) => o.name === sk)?.fvarId,
			parts,
			split,
			second,
			chips,
			dots: []
		});
	}

	// dots: elements in memberships and equations, applied `f x` when a drawn fact mentions it,
	// and elements of a shape's type that the step touches (hollow in the margin when nothing places them)
	const dotKey = new Map<string, string>();
	const dotLabels = new Map<string, SetLabel[]>();
	const dotSources = new Map<string, Source[]>();
	const dotShape = new Map<string, string>();
	const dotFvar = new Map<string, string>();
	const dotOrder: string[] = [];
	const maps: SetMap[] = [];
	const eqUp = new Map<string, string>();
	const dotFind = (k: string): string => {
		while (eqUp.has(k) && eqUp.get(k) !== k) k = eqUp.get(k)!;
		return k;
	};
	const registerDot = (f: Formula, n: PNode, source: Source | null): string | null => {
		const t = typeText(n, lt);
		if (!t) return null;
		const shape = bare(t);
		if (!shapeOrder.includes(shape)) return null;
		const key = `${shape}\u0000${bare(n.text)}`;
		if (!dotShape.has(key)) {
			dotShape.set(key, shape);
			dotLabels.set(key, [{ text: bare(n.text), formula: bareFormula(formulaOf(f, n)) }]);
			dotOrder.push(key);
		}
		if (n.term.k === 'fvar' && n.term.ref) dotFvar.set(key, n.term.ref);
		addSource(dotSources, key, source);
		// `f x`: a dot in the target, joined to `x`
		const kids = nodeKids(n);
		if (n.term.k === 'sub' && !n.term.head && kids.length === 2 && kids[0].term.k === 'fvar') {
			const from = registerDot(f, kids[1], null);
			if (from)
				maps.push({
					fn: kids[0].text,
					from,
					to: key,
					fromShape: dotShape.get(from)!,
					toShape: shape
				});
		}
		dotKey.set(key, key);
		return key;
	};
	const claimJoins: SetsPicture['claimJoins'] = [];
	const dotMembers = new Map<string, SetMembership[]>();
	for (const m of memberships) {
		const k = registerDot(m.f, m.elem, m.source);
		if (!k) continue;
		if (m.source.fvarId) drawn.add(m.source.fvarId);
		const at = placeOf.get(m.set);
		if (!at) continue;
		const place: SetMembership['place'] =
			at.where === 'part' ? (at.part ? 'part1' : 'part0') : at.where;
		dotMembers.set(k, [
			...(dotMembers.get(k) ?? []),
			{ place, not: m.not, source: m.source, text: m.source.text }
		]);
	}
	// an equation between elements is drawn when it is about the picture: a side is a map's
	// value `f x`, or both sides are elements a membership places
	const placed = new Set(memberships.map((m) => bare(m.elem.text)));
	const mapped = (n: PNode) => {
		const kids = nodeKids(n);
		return (
			n.term.k === 'sub' &&
			!n.term.head &&
			kids.length === 2 &&
			kids[0].term.k === 'fvar' &&
			!!kids[0].term.ref &&
			!!arrowType(lt(kids[0].term.ref) ?? { text: '' })
		);
	};
	for (const e of elemEqs) {
		if (!mapped(e.a) && !mapped(e.b) && !(placed.has(bare(e.a.text)) && placed.has(bare(e.b.text))))
			continue;
		const a = registerDot(e.f, e.a, e.source);
		const b = registerDot(e.f, e.b, e.source);
		if (!a || !b) continue;
		if (e.source.fvarId) drawn.add(e.source.fvarId);
		if (e.source.claim) claimJoins.push({ a, b, text: e.source.text });
		else {
			const ra = dotFind(a);
			const rb = dotFind(b);
			if (ra !== rb) eqUp.set(rb, ra);
		}
	}
	for (const o of input.objects) {
		if (!(o.added || o.used || input.start)) continue;
		const tree = treeOf(o.type);
		const root = tree ? rootOf(tree) : null;
		if (!root || !shapeOrder.includes(bare(o.type.text)) || root.term.k === 'sort') continue;
		// numbers the line draws are not repeated as loose dots
		if (Object.values(ORDERED).includes(bare(o.type.text))) continue;
		if ([...dotFvar.values()].includes(o.fvarId)) continue;
		const key = `${bare(o.type.text)}\u0000${o.name}`;
		if (dotShape.has(key)) continue;
		dotShape.set(key, bare(o.type.text));
		dotLabels.set(key, [
			{
				text: o.name,
				formula: {
					text: o.name,
					terms: [{ s: 0, e: Array.from(o.name).length, k: 'fvar', ref: o.fvarId }]
				}
			}
		]);
		dotFvar.set(key, o.fvarId);
		dotOrder.push(key);
	}
	// merged dots: one dot, both labels; its place is the first known
	const roots = [...new Set(dotOrder.map(dotFind))];
	for (const r of roots) {
		const members = dotOrder.filter((k) => dotFind(k) === r);
		const shape = shapes.find((s) => s.key === dotShape.get(r));
		const mems = members.flatMap((k) => dotMembers.get(k) ?? []);
		// granted memberships place the dot; the claim's only when nothing granted does
		const granted = mems.filter((m) => !m.source.claim);
		const where = shape ? placeDot(shape, granted.length ? granted : mems) : null;
		const sources = uniq(members.flatMap((k) => dotSources.get(k) ?? []));
		const fvar = members.map((k) => dotFvar.get(k)).find((x) => x);
		const grantedSources = sources.filter((s) => !s.claim);
		const dot: SetDot = {
			key: r,
			labels: members.flatMap((k) => dotLabels.get(k)!),
			where: where ?? { k: 'margin' },
			hollow: !where || where.k === 'margin',
			memberships: mems.filter((m) => m.place !== 'chip'),
			tags: where === null && mems.some((m) => m.place !== 'chip'),
			fvar,
			sources,
			claim: granted.length === 0 && sources.length > 0,
			added:
				(!!fvar && input.objects.some((o) => o.fvarId === fvar && o.added)) ||
				(grantedSources.length > 0 && grantedSources.every((s) => s.added)),
			touched: focus(sources, fvar)
		};
		shapes.find((s) => s.key === dotShape.get(r))?.dots.push(dot);
	}
	for (const m of maps) {
		m.from = dotFind(m.from);
		m.to = dotFind(m.to);
	}
	for (const j of claimJoins) {
		j.a = dotFind(j.a);
		j.b = dotFind(j.b);
	}

	// arrows: functions between two shapes; region to region for each image drawn
	const arrows: SetArrow[] = [];
	for (const o of input.objects) {
		const ab = arrowType(o.type);
		if (!ab || !shapeOrder.includes(ab[0]) || !shapeOrder.includes(ab[1])) continue;
		const above = shapeOrder.indexOf(ab[0]) <= shapeOrder.indexOf(ab[1]);
		const mine = images.filter((i) => i.fnFvar === o.fvarId);
		const ends: Pick<SetArrow, 'injective' | 'surjective'> = {};
		for (const p of props.filter((p) => p.fn === o.fvarId)) {
			if (p.prop !== 'surjective') ends.injective = p.source;
			if (p.prop !== 'injective') ends.surjective = p.source;
			if (p.source.fvarId) drawn.add(p.source.fvarId);
		}
		const regionKey = (k: string) => {
			const at = placeOf.get(k);
			if (!at || at.where === 'chip') return undefined;
			return at.where === 'second' ? 'second' : `part${at.part}`;
		};
		const base = {
			name: o.name,
			fvar: o.fvarId,
			above,
			...ends,
			added: o.added,
			touched: input.start || o.added || o.used
		};
		if (!mine.length)
			arrows.push({
				...base,
				key: o.fvarId,
				from: { shape: ab[0] },
				to: { shape: ab[1] },
				sources: []
			});
		for (const [i, im] of mine.entries())
			arrows.push({
				...base,
				key: `${o.fvarId}:${i}`,
				from: { shape: ab[0], region: regionKey(im.of) },
				to: { shape: ab[1], region: regionKey(im.is) },
				sources: im.source ? [im.source] : [],
				touched: base.touched || (!!im.source && focus([im.source]))
			});
	}

	// a shape is drawn when it holds something or an arrow touches it
	const used = new Set(arrows.flatMap((a) => [a.from.shape, a.to.shape]));
	const kept = shapes.filter(
		(s) => s.parts.length || s.dots.length || s.second || s.chips.length || used.has(s.key)
	);
	// nothing but hollow dots says nothing about sets; a shape with nothing in it is not a picture
	if (!kept.some((s) => s.parts.length || s.second || s.dots.some((d) => !d.hollow)))
		return { drawn: new Set(), picture: null };
	const inPicture = new Set<string>(
		[
			...kept.flatMap((s) => [
				...s.parts.map((p) => p.fvar),
				...s.dots.map((d) => d.fvar),
				s.second?.region.fvar
			]),
			...arrows.map((a) => a.fvar)
		].filter((x): x is string => !!x)
	);
	const touched =
		input.start ||
		input.facts.some((f) => drawn.has(f.fvarId) && (f.added || f.used)) ||
		input.objects.some((o) => o.added && inPicture.has(o.fvarId));
	return {
		drawn,
		picture: {
			touched,
			shapes: kept,
			arrows,
			maps,
			claimJoins,
			claim:
				claimJoins.length > 0 ||
				claimRegions.length > 0 ||
				kept.some((s) => s.dots.some((d) => d.claim))
		}
	};
}
