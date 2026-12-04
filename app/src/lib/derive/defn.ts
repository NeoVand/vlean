/**
 * Lean that is not a proof (design/not-a-proof.md): what the page of a
 * definition, a type, a record or an instance draws, read from the
 * extractor's `declarations[].info` (spike/README.md, "Declarations that are
 * not proofs") and the `match` term step a definition by cases elaborates to.
 *
 * Everything here is Lean's record or the source as written, cut at ranges
 * the data gives. Nothing is parsed out of Lean's text: where the data has no
 * range for a thing (the value of a definition by one expression), the page
 * shows the declaration as written instead.
 */
import { declStart, indexOf } from './model';
import type { Declaration, Hyp, LeanFile, Range, Skeleton, Term, TermStep } from './schema';
import type { Formula } from './types';

/** A printed expression with its pieces, as the extractor writes it in `info`. */
export interface Printed {
	text: string;
	terms?: Term[];
	spans?: { s: number; e: number; tag: string }[];
	isProof?: boolean;
	/** Round 9b, on a constructor applied: the same term with all notation off. */
	plain?: string;
}

/** `declarations[].info`, as written by round 8 of the extractor. */
export interface DeclInfo {
	/** Round 9b: `patternTerms`, each pattern as Lean elaborated it (its head), or null. */
	equations?: { range: Range; patterns: Range[]; rhs: Range; patternTerms?: (Printed | null)[] }[];
	/** Round 9b: a notation's symbols as written and the constants its right side names, head first. */
	notation?: { symbols: string[]; kind?: string; constants?: string[] };
	recursion?: { kind: 'structural' | 'wellFounded' | (string & {}); block: string[] };
	recursiveCalls?: { range: Range; callee: string; args: Printed[] }[];
	terminationBy?: Range;
	decreasingBy?: Range;
	abbrev?: boolean;
	syntaxCommand?: string;
	inductive?: {
		constructors: {
			name: string;
			args: {
				name?: string;
				type: Printed;
				binder: string;
				recursive: boolean;
				/** Round 9b: the name is Lean's, not the author's. */
				inaccessible?: boolean;
			}[];
			applied?: Printed;
		}[];
		numParams: number;
		numIndices: number;
		recursive: boolean;
		mutual?: string[];
		isStructure: boolean;
		isClass: boolean;
		/** Round 9b: the family's type ends in `Prop`. */
		inProp?: boolean;
	};
	structure?: {
		fields: { name: string; type: Printed; law: boolean; default?: Printed; from?: string }[];
		parents: { structure: string; projection: string; subobject: boolean }[];
	};
	instance?: {
		class: string;
		for?: Printed;
		fields?: { name: string; value: Printed }[];
	};
	instanceGiven?: 'fields' | 'term' | 'tactic' | 'deriving' | (string & {});
	generated?: { count: number; names: string[] };
	parameters?: { goal: string; parameters: string[]; inScopeOnly: string[] };
}

export function infoOf(d: Declaration): DeclInfo {
	return (d.info as DeclInfo | undefined) ?? {};
}

/** A printed expression as a formula: its text and pieces (its `spans` are positions, not changes). */
export function formulaOf(p: Printed): Formula {
	return p.terms?.length ? { text: p.text, terms: p.terms } : { text: p.text };
}

/**
 * What a declaration is, for its page, its card and its sign on the file's
 * page. Chosen by the data (`isProof`, `kind`, `info`), never by the name.
 */
export type DeclSign =
	| 'theorem'
	| 'example'
	| 'cases'
	| 'expression'
	| 'type'
	| 'record'
	| 'class'
	| 'instance'
	| 'notation'
	| 'part';

export function signOf(data: LeanFile, d: Declaration): DeclSign {
	const info = infoOf(d);
	if (d.kind === 'example') return 'example';
	if (d.isProof === true) return 'theorem';
	if (info.syntaxCommand) return 'notation';
	if (info.structure) return info.inductive?.isClass ? 'class' : 'record';
	if (info.inductive) return 'type';
	if (info.instance) return 'instance';
	if (d.kind === 'constructor' || d.kind === 'recursor' || typeof d.generatedBy === 'string')
		return 'part';
	if (info.equations?.length || casesStep(indexOf(data), d)) return 'cases';
	return 'expression';
}

/** Whether the page draws the declaration as a proof (a theorem's page, an example's). */
export function isProofPage(data: LeanFile, d: Declaration): boolean {
	const s = signOf(data, d);
	return s === 'theorem' || s === 'example';
}

// --- a function given by cases -------------------------------------------------

/** A place in a result where the function (or one defined with it) calls itself. */
export interface CallMark {
	/** Codepoint offsets into the result's text. */
	s: number;
	e: number;
	callee: string;
	/** The arguments, as Lean prints them. */
	args: Formula[];
	/** The form the argument is a part of, when the argument is a variable that form introduced. */
	partOf: string | null;
	/** A call of this very function (false: of another in its mutual block). */
	self: boolean;
}

export interface CaseRow {
	/** The forms of the arguments, as written, one per column. */
	cells: Formula[];
	/** The result, as written. */
	result: Formula;
	calls: CallMark[];
	/** The new things the forms bring, with their types (Lean's hypotheses). */
	fresh: { fvarId: string; name: string; type: Formula }[];
	/** Per column: the new things bound inside that column's own pattern. */
	cellFresh: { fvarId: string; name: string; type: Formula }[][];
	/** The equation's own range in the source. */
	range: Range | null;
	/** The right side is a `by` block (a theorem by equations). */
	byTactic: boolean;
	/** Per column: the form it is, when Lean's printed pattern names its constructor. */
	ctors: (PatternForm | null)[];
}

/**
 * The form a pattern is: the constructor Lean's printed pattern names (a
 * term covering it whole, with that head), its places by the constructor's
 * own binder names, and what the pattern puts in each place when the data
 * pairs them (one column, as many new things as places).
 */
export interface PatternForm {
	ctor: string;
	/** A place's name is null where Lean made it up; its value null where the data does not pair them. */
	places: { name: string | null; value: string | null }[];
	/** The type of this file the constructor belongs to. */
	type: string | null;
}

/**
 * A place as its card says it: the author's name and the value, or one word when they are the
 * same (`A`, not `A A`); the value alone when the name is Lean's.
 */
export function placeShown(pl: { name: string | null; value: string | null }): {
	name: string | null;
	value: string | null;
} {
	return pl.name !== null && pl.name === pl.value ? { name: null, value: pl.value } : pl;
}

function patternForm(
	data: LeanFile,
	p: Printed | null | undefined,
	fresh: { name: string }[] | null
): PatternForm | null {
	if (!p?.terms) return null;
	const len = Array.from(p.text).length;
	const t = p.terms.find((x) => x.s === 0 && x.e === len && (x.k === 'const' || x.k === 'sub'));
	const ref = t ? (t.k === 'const' ? t.ref : (t as { head?: string }).head) : undefined;
	if (!ref) return null;
	const owner = data.declarations.find((x) =>
		infoOf(x).inductive?.constructors.some((c) => c.name === ref)
	);
	const c = data.constants[ref];
	if (!owner && c?.kind !== 'constructor') return null;
	// the places: the constructor's explicit arguments, a name Lean made up left unnamed
	const own = owner && infoOf(owner).inductive?.constructors.find((x) => x.name === ref);
	const places: { name: string | null }[] = own
		? own.args
				.filter((a) => a.binder === 'explicit')
				.map((a) => ({ name: a.inaccessible ? null : (a.name ?? null) }))
		: (c?.binders ?? [])
				.filter(([, [b]]) => b === 'explicit')
				.map(([n]) => ({ name: n.includes('✝') ? null : n }));
	// what the pattern puts in each place: its variables in order, when they fill every place
	const vars = p.terms.filter((x) => x.k === 'bound' || x.k === 'fvar').map((x) => x.ref ?? '');
	const values =
		vars.length === places.length
			? vars
			: fresh && fresh.length === places.length
				? fresh.map((x) => x.name)
				: null;
	return {
		ctor: ref,
		places: places
			.map((pl, i) => ({ name: pl.name, value: values?.[i] ?? null }))
			.filter((pl) => pl.name || pl.value),
		type: owner?.name ?? null
	};
}

export interface CasesTable {
	columns: number;
	rows: CaseRow[];
}

export interface Recursion {
	kind: 'structural' | 'wellFounded' | (string & {});
	/** The other functions defined with this one (`mutual`), full names. */
	together: string[];
	/** `termination_by …`, as written. */
	measure: string | null;
	/** The range of `decreasing_by …`: its steps are the page's rows. */
	decreasing: Range | null;
}

/** The `match` term step a definition by cases elaborated to. */
export function casesStep(f: ReturnType<typeof indexOf>, d: Declaration): TermStep | null {
	const eqs = infoOf(d).equations;
	const first = eqs?.[0]?.patterns[0];
	const matches = f.data.termSteps.filter(
		(t) => (t.destructure?.alternatives.length ?? 0) > 0 && f.inDecl(d, t.range)
	);
	if (first) {
		// the equations name their patterns: the match whose first pattern is the first equation's
		return (
			matches.find((t) => {
				const p = t.destructure!.alternatives[0]?.patterns[0];
				return !!p && p[2] === first[2] && p[5] === first[5];
			}) ?? null
		);
	}
	// no equations recorded (a `where` helper): the outermost match of the body, when its
	// alternatives' right sides are written (a match Lean made for a pattern-matching `fun` is not)
	if (!infoOf(d).recursion) return null;
	const outer = matches.filter(
		(t) =>
			t.destructure!.alternatives.length > 1 &&
			t.destructure!.alternatives.every((a) => !!a.rhsRange) &&
			!matches.some((o) => o !== t && contains(o.range, t.range))
	);
	return outer.sort((a, b) => (a.range?.[2] ?? 0) - (b.range?.[2] ?? 0))[0] ?? null;
}

function contains(a: Range | null, b: Range | null): boolean {
	return !!a && !!b && a[2] <= b[2] && b[5] <= a[5] && (a[2] < b[2] || b[5] < a[5]);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Source text of a range, whitespace that holds a line break folded to one
 * space, with a map from the range's byte offsets to codepoint offsets in the
 * folded text (for the calls the data places by byte).
 */
export function foldedSource(
	bytes: Uint8Array,
	r: Range
): { text: string; at: (byte: number) => number } {
	const raw = decoder.decode(bytes.subarray(r[2], r[5]));
	const cps = Array.from(raw);
	let text = '';
	let n = 0; // codepoints written
	let byte = r[2];
	const marks: [number, number][] = []; // [byte, codepoint]
	for (let i = 0; i < cps.length;) {
		if (/\s/u.test(cps[i])) {
			let j = i;
			let breaks = false;
			let bytes = 0;
			while (j < cps.length && /\s/u.test(cps[j])) {
				if (cps[j] === '\n') breaks = true;
				bytes += encoder.encode(cps[j]).length;
				j++;
			}
			const out = breaks ? ' ' : cps.slice(i, j).join('');
			marks.push([byte, n]);
			text += out;
			n += Array.from(out).length;
			byte += bytes;
			i = j;
		} else {
			marks.push([byte, n]);
			text += cps[i];
			n += 1;
			byte += encoder.encode(cps[i]).length;
			i++;
		}
	}
	marks.push([byte, n]);
	const at = (b: number) => {
		let best = 0;
		for (const [mb, mc] of marks) if (mb <= b) best = mc;
		return best;
	};
	return { text, at };
}

/** The table of a definition by cases, or null when the data has no `match` for it. */
export function casesOf(data: LeanFile, d: Declaration): CasesTable | null {
	const f = indexOf(data);
	const step = casesStep(f, d);
	if (!step?.destructure) return null;
	const info = infoOf(d);
	const short = d.name.split('.').pop() ?? d.name;
	const block = info.recursion?.block ?? [];
	const ctx = new Set(step.ctx);
	const columns = Math.max(...step.destructure.alternatives.map((a) => a.patterns.length));
	const printed = (
		step as TermStep & { destructure: { alternatives: { printedPatterns?: (Printed | null)[] }[] } }
	).destructure.alternatives;
	const rows: CaseRow[] = step.destructure.alternatives.map((alt, k) => {
		const pp = printed[k]?.printedPatterns ?? [];
		const cells: Formula[] = alt.patterns.map((r, i) => {
			const text = foldedSource(f.bytes, r).text;
			const p = pp[i];
			// the printed pattern's pieces, when Lean prints it as it is written
			return p && p.text === text && p.terms?.length ? { text, terms: p.terms } : { text };
		});
		const fresh = alt.introduced
			.filter((id) => !ctx.has(id) && !f.hyp(id)?.inaccessible)
			.flatMap((id) => {
				const h: Hyp | undefined = f.hyp(id);
				return h
					? [
							{
								fvarId: id,
								name: h.userName,
								type: h.typeTerms?.length ? { text: h.type, terms: h.typeTerms } : { text: h.type }
							}
						]
					: [];
			});
		const terms = info.equations?.[k]?.patternTerms ?? [];
		// each pattern brings the names bound inside its own tree; without the trees, the last column
		const cellFresh = cells.map((_, i) => {
			if (!terms.length) return i === cells.length - 1 ? fresh : [];
			const bound = new Set(
				(terms[i]?.terms ?? [])
					.filter((t) => t.k === 'bound' || t.k === 'fvar')
					.map((t) => t.ref ?? '')
			);
			return fresh.filter((x) => bound.has(x.name));
		});
		const ctors = cells.map((_, i) =>
			patternForm(data, terms[i], cells.length === 1 ? fresh : cellFresh[i])
		);
		const rhs = alt.rhsRange ?? null;
		const src = rhs ? foldedSource(f.bytes, rhs) : null;
		const calls: CallMark[] = [];
		if (rhs && src && block.length)
			for (const c of info.recursiveCalls ?? []) {
				if (c.range[2] < rhs[2] || c.range[5] > rhs[5]) continue;
				const fv = c.args.length === 1 ? soleVar(c.args[0]) : null;
				let partOf: string | null = null;
				if (fv && fresh.some((x) => x.fvarId === fv)) {
					// the column whose printed form names the variable; with one column, that one
					const col = pp.findIndex((p) => p?.terms?.some((t) => t.k === 'fvar' && t.ref === fv));
					const i = col >= 0 ? col : cells.length === 1 ? 0 : -1;
					if (i >= 0) partOf = cells[i].text;
				}
				calls.push({
					s: src.at(c.range[2]),
					e: src.at(c.range[5]),
					callee: c.callee,
					args: c.args.map(formulaOf),
					partOf,
					self: c.callee === short
				});
			}
		calls.sort((a, b) => a.s - b.s);
		const rhsStep = (alt as { rhs?: { table: string } }).rhs;
		return {
			cells,
			result: src ? { text: src.text } : { text: '' },
			calls,
			fresh,
			cellFresh,
			range: info.equations?.[k]?.range ?? null,
			byTactic: rhsStep?.table === 'tacticSteps',
			ctors
		};
	});
	return { columns, rows };
}

/** The variable an argument is, when it is one variable and nothing else. */
function soleVar(p: Printed): string | null {
	const t = p.terms ?? [];
	const cps = Array.from(p.text).length;
	const v = t.find((x) => x.k === 'fvar' && x.s === 0 && x.e === cps);
	return v?.ref ?? null;
}

export function recursionOf(data: LeanFile, d: Declaration): Recursion | null {
	const info = infoOf(d);
	if (!info.recursion) return null;
	const f = indexOf(data);
	return {
		kind: info.recursion.kind,
		together: info.recursion.block.filter((n) => n !== d.name),
		measure: info.terminationBy ? f.text(info.terminationBy).trim() : null,
		decreasing: info.decreasingBy ?? null
	};
}

// --- given things ---------------------------------------------------------------

export interface GivenThing {
	fvarId: string;
	name: string;
	type: Formula;
	implicit: boolean;
	/** An instance argument: drawn as Lean prints the binder, `[Size α]`. */
	inst?: boolean;
}

/** The binders of a declaration's printed type, outermost first. */
function bindersOf(d: Declaration) {
	const out: {
		name: string;
		type: string;
		binder?: string;
		typeTerms?: Term[];
		nameShown?: boolean;
		inaccessible?: boolean;
	}[] = [];
	for (let s: Skeleton | undefined = d.skeleton; s?.k === 'forall'; s = s.body)
		out.push(...(s.binders as typeof out));
	return out;
}

/**
 * The "given" line of a page that is not a proof: what the declaration takes
 * (`givenOf`) with its instance arguments, in the order of Lean's printed
 * type. An instance argument shows its name only where Lean prints one.
 */
export function givenLineOf(data: LeanFile, d: Declaration): GivenThing[] {
	const given = givenOf(data, d);
	const used = new Set<GivenThing>();
	const out: GivenThing[] = [];
	for (const b of bindersOf(d)) {
		if (b.binder === 'instImplicit') {
			out.push({
				fvarId: '',
				// the author's name for it, when there is one (round 9b); else only where Lean prints one
				name: (b.inaccessible === undefined ? b.nameShown === true : !b.inaccessible) ? b.name : '',
				type: b.typeTerms?.length ? { text: b.type, terms: b.typeTerms } : { text: b.type },
				implicit: false,
				inst: true
			});
			continue;
		}
		const g = given.find((x) => !used.has(x) && x.name === b.name && x.type.text === b.type);
		if (g) {
			used.add(g);
			out.push(g);
		}
	}
	// what the context gives that the printed type does not name: after, in its order
	return [...out, ...given.filter((g) => !used.has(g))];
}

/**
 * What a type takes besides what it is given, in the type's order: its
 * parameters whose names are Lean's, then its indices. Each its type as Lean
 * prints it, no name.
 */
export function typeIndicesOf(data: LeanFile, d: Declaration): Formula[] {
	const ind = infoOf(d).inductive;
	if (!ind) return [];
	return [
		...paramsOf(data, d)
			.filter((p) => !p.author)
			.map((p) => p.thing.type),
		...bindersOf(d)
			.slice(ind.numParams, ind.numParams + ind.numIndices)
			.map((b) => (b.typeTerms?.length ? { text: b.type, terms: b.typeTerms } : { text: b.type }))
	];
}

/**
 * What a definition takes: the variables of its body's context that are its
 * own binders (matched by name and type with the binders of its type), in
 * order. Section variables it does not take are left out.
 */
export function givenOf(data: LeanFile, d: Declaration): GivenThing[] {
	const f = indexOf(data);
	const root = data.termSteps
		.filter((t) => t.parentId === null && t.parentTacticId === null && f.inDecl(d, t.range))
		.sort((a, b) => (a.range?.[2] ?? 0) - (b.range?.[2] ?? 0))[0];
	const binders: { name: string; type: string; binder?: string }[] = [];
	const walk = (s: Skeleton | undefined) => {
		if (s?.k === 'forall') {
			binders.push(...s.binders);
			walk(s.body);
		}
	};
	walk(d.skeleton);
	const params = infoOf(d).parameters?.parameters;
	const ids = params ?? root?.ctx ?? [];
	const out: GivenThing[] = [];
	for (const id of ids) {
		const h = f.hyp(id);
		if (!h || h.isAuxDecl || h.isImplementationDetail) continue;
		const b = binders.find((x) => x.name === h.userName && x.type === h.type);
		if (!params && !b) continue;
		out.push({
			fvarId: id,
			name: h.userName,
			type: h.typeTerms?.length ? { text: h.type, terms: h.typeTerms } : { text: h.type },
			implicit: b?.binder === 'implicit' || b?.binder === 'strictImplicit'
		});
	}
	if (!out.length && !root && !params) {
		// no context recorded (a value Lean elaborated without a structural term): the binders
		// of the constant as Lean records them, where the file's table has it
		for (const [name, [binder, type]] of data.constants[d.name]?.binders ?? []) {
			if (name.includes('✝')) continue;
			out.push({
				fvarId: '',
				name,
				type: { text: type },
				implicit: binder === 'implicit' || binder === 'strictImplicit'
			});
		}
	}
	return out;
}

// --- a type and its forms --------------------------------------------------------

export interface Slot {
	name: string | null;
	type: Formula;
	/** Of the type itself: where induction gets its claims and a function may call itself. */
	recursive: boolean;
	implicit: boolean;
	/** A proposition: a condition the form carries. */
	condition: boolean;
}

export interface Form {
	name: string;
	/** The name as Lean has it, without the type's. */
	short: string;
	slots: Slot[];
	/** The form applied to its arguments, as Lean prints it (its notation, if it has one). */
	applied: Formula | null;
	/** How one is written: Lean's print, when it differs from the plain application (round 9b). */
	written: Formula | null;
	/** For a type that is a proposition: the form's own statement, its shape. */
	statement: { text: string; skeleton: Skeleton | null } | null;
}

export interface Forms {
	forms: Form[];
	/** The type is a proposition: its forms are the ways to prove it. */
	prop: boolean;
	params: number;
	indices: number;
}

export function formsOf(data: LeanFile, d: Declaration): Forms | null {
	const ind = infoOf(d).inductive;
	if (!ind) return null;
	const prop = ind.inProp ?? /(^|→ )Prop$/u.test(d.type.trim());
	const byName = new Map(data.declarations.map((x) => [x.name, x]));
	return {
		prop,
		params: ind.numParams,
		indices: ind.numIndices,
		forms: ind.constructors.map((c) => {
			const own = byName.get(c.name);
			return {
				name: c.name,
				short: c.name.startsWith(`${d.name}.`) ? c.name.slice(d.name.length + 1) : c.name,
				slots: c.args.map((a) => ({
					name: a.name ?? null,
					type: formulaOf(a.type),
					recursive: a.recursive,
					implicit: a.binder === 'implicit' || a.binder === 'strictImplicit',
					condition: a.type.terms?.[0]?.type === 'Prop' && a.type.terms[0].s === 0
				})),
				applied: c.applied ? formulaOf(c.applied) : null,
				written:
					c.applied?.plain !== undefined && c.applied.plain !== c.applied.text
						? formulaOf(c.applied)
						: null,
				statement: prop && own ? { text: own.type, skeleton: own.skeleton ?? null } : null
			};
		})
	};
}

/** Instances a `deriving` clause made for a type (Lean's own, `generatedBy` the type). */
export function derivedOf(data: LeanFile, d: Declaration): { name: string; for: Formula }[] {
	return data.declarations.flatMap((x) => {
		const i = infoOf(x);
		return x.generatedBy === d.name && i.instanceGiven === 'deriving' && i.instance?.for
			? [{ name: x.name, for: formulaOf(i.instance.for) }]
			: [];
	});
}

// --- a record ---------------------------------------------------------------------

export interface Field {
	name: string;
	type: Formula;
	law: boolean;
	default: Formula | null;
	/** The parent it comes from (full name); null: the record's own. */
	from: string | null;
}

export interface RecordView {
	/** Own fields first, then inherited ones, each in Lean's order. */
	data: Field[];
	laws: Field[];
	parents: string[];
	/** How one is written (`{ x := x, y := y }`), when Lean's print differs from the plain `Point.mk x y`. */
	written: Formula | null;
}

export function recordOf(d: Declaration): RecordView | null {
	const st = infoOf(d).structure;
	if (!st) return null;
	const fields: Field[] = st.fields.map((x) => ({
		name: x.name,
		type: formulaOf(x.type),
		law: x.law,
		default: x.default ? formulaOf(x.default) : null,
		from: x.from ?? null
	}));
	const ordered = [...fields.filter((x) => !x.from), ...fields.filter((x) => !!x.from)];
	const applied = infoOf(d).inductive?.constructors[0]?.applied;
	return {
		data: ordered.filter((x) => !x.law),
		laws: ordered.filter((x) => x.law),
		parents: st.parents.map((p) => p.structure),
		written:
			applied?.plain !== undefined && applied.plain !== applied.text ? formulaOf(applied) : null
	};
}

// --- giving a type a structure ------------------------------------------------------

export interface InstanceView {
	class: string;
	/** The class applied, as Lean prints it (`Size ℕ`). */
	for: Formula | null;
	/** The type it is given to: the last argument of the class, by Lean's positions. */
	target: Formula | null;
	/** The class with its other arguments (`Module ℝ`), when `target` is found. */
	structure: Formula | null;
	fields: { name: string; value: Formula; proof: boolean; statement: string | null }[];
	given: DeclInfo['instanceGiven'] | null;
}

export function instanceOf(data: LeanFile, d: Declaration): InstanceView | null {
	const info = infoOf(d);
	const inst = info.instance;
	if (!inst) return null;
	let target: Formula | null = null;
	let structure: Formula | null = null;
	const fo = inst.for;
	if (fo) {
		// SubExpr position /1 is the class's last argument: the type the structure is given to
		const arg = fo.spans?.find((s) => s.tag === '/1');
		if (arg && arg.s > 0) {
			const cps = Array.from(fo.text);
			const cut = (s: number, e: number): Formula => {
				const text = cps.slice(s, e).join('');
				const terms = fo.terms
					?.filter((t) => t.s >= s && t.e <= e)
					.map((t) => ({ ...t, s: t.s - s, e: t.e - s }));
				return terms?.length ? { text, terms } : { text };
			};
			let e = arg.s;
			while (e > 0 && cps[e - 1] === ' ') e--;
			// a parenthesised argument: its brackets are not the type's
			const open = cps[arg.s - 1] === '(' ? 1 : 0;
			if (open) {
				e = arg.s - 1;
				while (e > 0 && cps[e - 1] === ' ') e--;
			}
			target = cut(arg.s, arg.e);
			structure = cut(0, e);
		}
	}
	// the class's constructor, when the file's table has it, states what each law asks
	const mk = Object.entries(data.constants).find(
		([n, c]) => c.kind === 'constructor' && n.startsWith(`${inst.class}.`)
	)?.[1];
	return {
		class: inst.class,
		for: fo ? formulaOf(fo) : null,
		target,
		structure,
		fields: (inst.fields ?? []).map((x) => ({
			name: x.name,
			value: formulaOf(x.value),
			proof: x.value.isProof === true,
			statement:
				x.value.isProof === true ? (mk?.binders.find((b) => b[0] === x.name)?.[1][1] ?? null) : null
		})),
		given: info.instanceGiven ?? null
	};
}

/** The declaration a part (a constructor, a generated name) belongs to. */
export function ownerOf(data: LeanFile, d: Declaration): string | null {
	if (typeof d.generatedBy === 'string') return d.generatedBy;
	for (const x of data.declarations)
		if (infoOf(x).inductive?.constructors.some((c) => c.name === d.name)) return x.name;
	return null;
}

/** Which equation of a definition a rewrite used: `X.eq_2` is the second (from 0: 1). */
export function equationIndex(defn: string, lemma: string): number | null {
	const m = new RegExp(`^${defn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.eq_(\\d+)$`).exec(lemma);
	return m ? Number(m[1]) - 1 : null;
}

// --- as written ---------------------------------------------------------------------

/** A piece of the declaration's text as written; `call` marks a recursive call by its range. */
export interface WrittenPiece {
	text: string;
	call: { callee: string; self: boolean } | null;
}

/**
 * The declaration as written (after its docstring), cut at the ranges of its
 * recursive calls: the one place the data locates something inside a value
 * it does not otherwise give.
 */
export function writtenOf(
	data: LeanFile,
	d: Declaration
): { line: number; pieces: WrittenPiece[] } {
	const f = indexOf(data);
	const start = declStart(f, d);
	const short = d.name.split('.').pop() ?? d.name;
	const calls = infoOf(d).recursion
		? (infoOf(d).recursiveCalls ?? [])
				.filter((c) => c.range[2] >= start.byte && c.range[5] <= d.range[5])
				.sort((a, b) => a.range[2] - b.range[2])
		: [];
	const pieces: WrittenPiece[] = [];
	let at: Range = [start.line, 0, start.byte, 0, 0, 0];
	const cut = (from: Range, to: Range): string =>
		f.text([from[0], from[1], from[2], to[0], to[1], to[2]]);
	for (const c of calls) {
		if (c.range[2] < at[2]) continue;
		const before = cut(at, c.range);
		if (before) pieces.push({ text: before, call: null });
		pieces.push({
			text: f.text(c.range),
			call: { callee: c.callee, self: c.callee === short || c.callee === d.name }
		});
		at = [c.range[3], c.range[4], c.range[5], 0, 0, 0];
	}
	const rest = cut(at, [d.range[3], d.range[4], d.range[5], 0, 0, 0]);
	if (rest) pieces.push({ text: rest, call: null });
	return { line: start.line, pieces };
}

// --- given things of a type, and what a declaration builds ------------------------------

/**
 * A type's parameters: its first `numParams` binders, those whose name is the
 * author's (round 9b `inaccessible`; Lean's names are an index it promoted).
 */
export function typeParamsOf(data: LeanFile, d: Declaration): GivenThing[] {
	return paramsOf(data, d)
		.filter((p) => p.author)
		.map((p) => p.thing);
}

/**
 * A type's parameters, each with whether its name is the author's: the
 * binder's `inaccessible` (round 9b); older data, the constants table's ✝.
 */
function paramsOf(data: LeanFile, d: Declaration): { thing: GivenThing; author: boolean }[] {
	const n = infoOf(d).inductive?.numParams ?? 0;
	const table = data.constants[d.name]?.binders;
	return bindersOf(d)
		.slice(0, n)
		.map((b, i) => {
			const recorded = table?.[i]?.[0];
			// whose name: round 9b's `inaccessible`; older data, the table's ✝
			const author =
				b.inaccessible !== undefined
					? !b.inaccessible
					: recorded !== undefined
						? !recorded.includes('✝')
						: true;
			return {
				author,
				thing: {
					fvarId: '',
					name: author ? b.name : '',
					type: b.typeTerms?.length ? { text: b.type, terms: b.typeTerms } : { text: b.type },
					implicit: b.binder === 'implicit' || b.binder === 'strictImplicit',
					inst: b.binder === 'instImplicit'
				}
			};
		});
}

/**
 * What a declaration builds, after what it is given: the body of its type
 * when every binder is given, the whole type when none is. Otherwise the data
 * gives no place to cut, and the whole type is "its type" (`whole`).
 */
export function toBuildOf(d: Declaration, given: number): { f: Formula; whole: boolean } | null {
	const binders: { typeRange?: [number, number] }[] = [];
	let body: Skeleton | undefined = d.skeleton;
	while (body?.k === 'forall') {
		binders.push(...(body.binders as { typeRange?: [number, number] }[]));
		body = body.body;
	}
	const typeTerms = (d.typeTerms as Term[] | undefined) ?? [];
	const cps = Array.from(d.type);
	const all: Formula = typeTerms.length ? { text: d.type, terms: typeTerms } : { text: d.type };
	const from = (s: number, e: number): Formula => {
		const text = cps.slice(s, e).join('');
		const terms = typeTerms
			.filter((t) => t.s >= s && t.e <= e)
			.map((t) => ({ ...t, s: t.s - s, e: t.e - s }));
		return terms.length ? { text, terms } : { text };
	};
	if (given === 0) return { f: all, whole: false };
	if (given === binders.length && body && 'range' in body && Array.isArray(body.range)) {
		const [s, e] = body.range as [number, number];
		return { f: from(s, e), whole: false };
	}
	// the first binder not given starts what it builds, when the given ones all end before it
	// and it is an arrow's left side (`List α → List α`), not a named binder
	const next = binders[given]?.typeRange;
	const ends = binders.slice(0, given).map((b) => b.typeRange?.[1]);
	if (next && ends.every((e) => e !== undefined && e < next[0])) {
		let i = next[0];
		while (i > 0 && cps[i - 1] === ' ') i--;
		if (cps[i - 1] === '→') return { f: from(next[0], cps.length), whole: false };
	}
	return { f: all, whole: true };
}

/**
 * A notation is named by its command as written (`infix:50 " ≼ " => Le3`),
 * never by the name Lean generates for it; null for any other declaration.
 */
/**
 * The notations that stand for a declaration (round 9b `info.notation`, its head constant):
 * the symbols as written, the line from which they are in force, the command's own text.
 */
export function notationsFor(
	data: LeanFile,
	d: Declaration
): { name: string; symbols: string[]; line: number; text: string | null }[] {
	return data.declarations.flatMap((x) => {
		const n = infoOf(x).notation;
		if (n?.constants?.[0] !== d.name) return [];
		return [
			{
				name: x.name,
				symbols: n.symbols.map((y) => y.trim()).filter(Boolean),
				line: writtenOf(data, x).line,
				text: notationText(data, x)
			}
		];
	});
}

export function notationText(data: LeanFile, d: Declaration): string | null {
	if (!infoOf(d).syntaxCommand) return null;
	return writtenOf(data, d)
		.pieces.map((p) => p.text)
		.join('')
		.trim();
}
