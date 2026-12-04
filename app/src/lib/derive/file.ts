/**
 * An indexed view of one extractor file: source slicing, goals with their
 * displayed hypotheses, and parent/child maps of the step trees.
 */
import type {
	Anatomy,
	Declaration,
	Diff,
	Goal,
	Hyp,
	HypOverride,
	LeanFile,
	Range,
	TacticStep,
	Term,
	TermStep
} from './schema';

/** A local as one particular goal displays it. */
export interface Local {
	fvarId: string;
	name: string;
	type: string;
	value?: string;
	isProp: boolean;
	isInst: boolean;
	/** The pieces of `type`, when they index this very text. */
	terms?: Term[];
}

/** The pieces of a goal's target, when they index its printed text. */
export function goalTerms(g: Goal): Term[] | undefined {
	return g.targetTermsText === undefined ? g.targetTerms : undefined;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class FileIndex {
	readonly data: LeanFile;
	readonly bytes: Uint8Array;
	readonly lines: string[];
	readonly tactics = new Map<number, TacticStep>();
	readonly terms = new Map<number, TermStep>();
	/** Children (tactic or term) of any step id, through `parentId`, in source order. */
	readonly childrenOf = new Map<number, (TacticStep | TermStep)[]>();
	/** Term steps recorded under each tactic step (`parentTacticId`). */
	readonly termsOfTactic = new Map<number, TermStep[]>();
	/** The goal record for an mvar id (first rendering), for looking up `assigned` ids. */
	private readonly goalByMvar = new Map<string, Goal>();

	constructor(data: LeanFile) {
		this.data = data;
		this.bytes = encoder.encode(data.source);
		this.lines = data.source.split('\n');
		for (const s of data.tacticSteps) this.tactics.set(s.id, s);
		for (const t of data.termSteps) this.terms.set(t.id, t);
		for (const s of [...data.tacticSteps, ...data.termSteps]) {
			if (s.parentId === null) continue;
			const list = this.childrenOf.get(s.parentId) ?? [];
			list.push(s);
			this.childrenOf.set(s.parentId, list);
		}
		for (const t of data.termSteps) {
			if (t.parentTacticId === null) continue;
			const list = this.termsOfTactic.get(t.parentTacticId) ?? [];
			list.push(t);
			this.termsOfTactic.set(t.parentTacticId, list);
		}
		for (const list of this.childrenOf.values())
			list.sort((a, b) => start(a.range) - start(b.range));
		for (const [key, g] of Object.entries(data.goals)) {
			if (!key.includes('#') || !this.goalByMvar.has(g.mvarId)) this.goalByMvar.set(g.mvarId, g);
		}
	}

	/** The exact source text of a range (byte offsets). */
	text(r: Range | null): string {
		if (!r) return '';
		return decoder.decode(this.bytes.subarray(r[2], r[5]));
	}

	/** The source text of a range, with continuation lines dedented by the start column. */
	blockText(r: Range | null): string {
		const t = this.text(r);
		if (!r) return t;
		const col = r[1];
		return t
			.split('\n')
			.map((line, i) => (i === 0 ? line : dedent(line, col)))
			.join('\n');
	}

	goal(key: string): Goal | undefined {
		return this.data.goals[key] ?? this.goalByMvar.get(key);
	}

	/** The goal key in `keys` whose mvar is `mvarId`. */
	keyFor(keys: string[], mvarId: string): string | undefined {
		return keys.find((k) => k === mvarId || this.data.goals[k]?.mvarId === mvarId);
	}

	hyp(fvarId: string): Hyp | undefined {
		return this.data.hyps[fvarId];
	}

	/** The locals of a goal or term context, as Lean displays them there. */
	locals(ids: string[], overrides?: HypOverride[]): Local[] {
		const ov = new Map((overrides ?? []).map((o) => [o.fvarId, o]));
		const out: Local[] = [];
		for (const id of ids) {
			let h = this.data.hyps[id];
			if (!h) continue;
			const o = ov.get(id);
			if (o) h = 'hyp' in o ? o.hyp : { ...h, userName: o.userName };
			if (h.isImplementationDetail || h.isAuxDecl) continue;
			out.push({
				fvarId: id,
				name: h.userName,
				type: h.type,
				value: h.value,
				isProp: h.isProp,
				isInst: h.isInstImplicit,
				terms: h.typeTermsText === undefined ? h.typeTerms : undefined
			});
		}
		return out;
	}

	goalLocals(g: Goal): Local[] {
		return this.locals(g.hyps, g.hypOverrides);
	}

	termLocals(t: TermStep): Local[] {
		return this.locals(t.ctx, t.ctxOverrides);
	}

	anatomy(i: number | undefined): Anatomy | undefined {
		return i === undefined ? undefined : this.data.anatomies[i];
	}

	constantName(i: number): string {
		return this.data.constantNames[i] ?? '';
	}

	diff(i: number | undefined): Diff | undefined {
		return i === undefined ? undefined : this.data.diffs[i];
	}

	/** Steps (tactic or term) whose range lies inside the declaration's range. */
	inDecl(decl: Declaration, r: Range | null): boolean {
		return !!r && r[2] >= decl.range[2] && r[5] <= decl.range[5];
	}
}

export function start(r: Range | null): number {
	return r ? r[2] : Number.MAX_SAFE_INTEGER;
}

function dedent(line: string, col: number): string {
	let i = 0;
	while (i < col && i < line.length && line[i] === ' ') i++;
	return line.slice(i);
}

/** Lean's universe sorts, as printed: the type of a type. */
export function isSort(type: string): boolean {
	return /^(Prop|Type|Sort)\b/.test(type.trim());
}
