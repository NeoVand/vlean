/**
 * What each name of the source is, laid over the tokenizer's cut: the
 * library's (a constant the data knows), the proof's own (a hypothesis or
 * object of a goal), or a tactic (the first word of a recorded tactic step).
 * Nothing is guessed: a name the data does not place keeps the plain colour.
 */
import { namespacesOf, resolveName } from '#lib/derive/index.js';
import type { Declaration, LeanFile } from '#lib/derive/index.js';
import { tokenize, type Token } from './lean-tokens';

export type Paint = Token['kind'] | 'library' | 'local' | 'tactic' | 'own' | 'attribute';

export interface Piece {
	text: string;
	paint: Paint;
	/** For a library name: the constant it is. */
	full?: string;
}

/** The namespaces the file opens (`open A B`, `namespace A`), for resolving short names. */
export function opensOf(source: string): string[] {
	const out = new Set<string>();
	for (const m of source.matchAll(/^\s*(?:open|namespace)\s+([^\n]+)/gmu)) {
		for (const w of m[1].replace(/--.*$/u, '').split(/\s+/u)) {
			if (/^[\p{L}_][\p{L}\p{N}_.']*$/u.test(w) && w !== 'in' && w !== 'scoped') out.add(w);
		}
	}
	// `namespace A` inside `namespace B` opens `B.A`
	return [...out];
}

export class Painter {
	private readonly known: (n: string) => boolean;
	private readonly locals = new Set<string>();
	private readonly facts = new Set<string>();
	private readonly tacticAt = new Set<string>();
	private readonly opens: string[];
	private readonly ownNames = new Set<string>();

	constructor(private readonly data: LeanFile) {
		this.known = (n) => n in data.constants;
		for (const h of Object.values(data.hyps ?? {}))
			if (!h.isAuxDecl && !h.isImplementationDetail) {
				this.locals.add(h.userName);
				if (h.isProp) this.facts.add(h.userName);
			}
		for (const t of data.tacticSteps ?? [])
			if (t.range && !t.isContainer) this.tacticAt.add(`${t.range[0]}:${t.range[1]}`);
		this.opens = opensOf(data.source);
		for (const d of data.declarations) this.ownNames.add(d.name);
	}

	/**
	 * The names a declaration binds itself (`{f g : Q n}`, `let coeffs := …`, `intro x`), from Lean's
	 * record of what is in scope at its steps: such a name is the proof's, though the file may also
	 * define something so named (`Sensitivity.f`).
	 */
	private readonly boundCache = new Map<string, Set<string>>();
	private boundIn(decl: Declaration): Set<string> {
		const had = this.boundCache.get(decl.name);
		if (had) return had;
		const out = new Set<string>();
		const [from, to] = [decl.range[0], decl.range[3]];
		const within = (r?: number[] | null) => !!r && r[0] >= from && r[0] <= to;
		const add = (id: string) => {
			const h = this.data.hyps[id];
			if (h && !h.isAuxDecl && !h.isImplementationDetail) out.add(h.userName);
		};
		for (const t of this.data.termSteps ?? [])
			if (within(t.range)) for (const id of (t.ctx as string[] | undefined) ?? []) add(id);
		for (const t of this.data.tacticSteps ?? [])
			if (within(t.range))
				for (const g of [...(t.goalsBefore ?? []), ...(t.goalsAfter ?? [])])
					for (const id of this.data.goals[g]?.hyps ?? []) add(id);
		this.boundCache.set(decl.name, out);
		return out;
	}

	/** A name of a hypothesis or object somewhere in the file's proofs. */
	isLocal(name: string): boolean {
		return this.locals.has(name);
	}

	/** A name of a hypothesis that is a proposition (a fact of a proof, not an object). */
	isFactName(name: string): boolean {
		return this.facts.has(name);
	}

	/** The constant a name written in `decl` stands for, if the data knows it. */
	resolve(text: string, decl?: Declaration): string | null {
		const named = (decl?.namedConstants as string[] | undefined) ?? null;
		const ns = [...(decl ? namespacesOf(decl.name) : []), ...this.opens];
		// a name the declaration's own elaboration used comes first
		if (named) {
			const inDecl = resolveName(text, (n) => named.includes(n), ns);
			if (inDecl) return inDecl;
			if (text.startsWith('.')) {
				const hits = named.filter((n) => n.endsWith(text));
				if (hits.length === 1) return hits[0];
			}
		}
		if (text.startsWith('.')) return null;
		return resolveName(text, this.known, ns);
	}

	/**
	 * The pieces of a block's text, painted. `firstLine` is the block's first
	 * line in the file; `decl` the declaration it belongs to.
	 */
	paint(text: string, firstLine: number, decl?: Declaration, extra?: Set<string>): Piece[][] {
		const lines: Piece[][] = [[]];
		let line = firstLine;
		let col = 0;
		const push = (p: Piece) => {
			const parts = p.text.split('\n');
			parts.forEach((s, k) => {
				if (k) {
					lines.push([]);
					line++;
					col = 0;
				}
				if (s) lines[lines.length - 1].push({ ...p, text: s });
				col += Array.from(s).length;
			});
		};
		// inside an attribute list (`@[simp, ext]`, `attribute [local simp] f`): the depth of its
		// brackets, and whether the next name is an attribute's (after `[`, `,` or `attr :=`)
		let attrDepth = 0;
		let attrNext = false;
		let attrWord = false;
		for (const t of tokenize(text)) {
			if (attrDepth > 0 && (t.kind === 'string' || t.kind === 'number')) attrNext = false;
			if (t.kind === 'symbol' || t.kind === 'keyword' || t.kind === 'name') {
				const opens = t.text === '@[' || (attrWord && t.text === '[');
				attrWord = t.text === 'attribute';
				if (opens && attrDepth === 0) {
					attrDepth = 1;
					attrNext = true;
					push({ text: t.text, paint: t.kind });
					continue;
				}
				if (attrDepth > 0) {
					if (t.kind === 'symbol') {
						attrDepth +=
							(t.text.match(/[([{⟨]/gu)?.length ?? 0) - (t.text.match(/[)\]}⟩]/gu)?.length ?? 0);
						if (t.text === ',' || t.text === ':=') attrNext = attrDepth === 1 || t.text === ':=';
						if (attrDepth < 0) attrDepth = 0;
					}
					if (/^(?:local|scoped)$/u.test(t.text)) {
						push({ text: t.text, paint: 'keyword' });
						continue;
					}
					if (t.kind === 'name' && attrNext) {
						attrNext = false;
						push({ text: t.text, paint: 'attribute' });
						continue;
					}
					if (t.kind === 'name' || t.kind === 'keyword') attrNext = false;
				}
			}
			if (t.kind !== 'name') {
				push({ text: t.text, paint: t.kind });
				continue;
			}
			const at = `${line}:${col}`;
			if (this.tacticAt.has(at)) {
				push({ text: t.text, paint: 'tactic' });
				continue;
			}
			for (const p of this.name(t.text, decl, extra)) push(p);
		}
		return lines;
	}

	/** A name, whole or as `local.field`, painted. */
	private name(text: string, decl?: Declaration, extra?: Set<string>): Piece[] {
		const local = (n: string) => this.locals.has(n) || !!extra?.has(n);
		if (decl && this.boundIn(decl).has(text)) return [{ text, paint: 'local' }];
		if (decl && this.ownNames.has(text)) return [{ text, paint: 'own', full: text }];
		if (decl && extra?.has(text)) return [{ text, paint: 'local' }];
		const full = this.resolve(text, decl);
		if (full) return [{ text, paint: this.ownNames.has(full) ? 'own' : 'library', full }];
		if (decl && local(text)) return [{ text, paint: 'local' }];
		// `foo_iff.mpr`: a library fact read in one direction
		const pm = /^(.+)(\.(?:mpr|mp))$/u.exec(text);
		if (pm) {
			const head = this.resolve(pm[1], decl);
			if (head)
				return [
					{ text: pm[1], paint: this.ownNames.has(head) ? 'own' : 'library', full: head },
					{ text: pm[2], paint: 'symbol' }
				];
		}
		// `pp.not_dvd_one`: a local fact, then a library lemma reached through it
		const dot = text.indexOf('.');
		if (decl && dot > 0 && local(text.slice(0, dot))) {
			const rest = text.slice(dot);
			const fullRest = this.resolve(rest, decl);
			return [
				{ text: text.slice(0, dot), paint: 'local' },
				fullRest ? { text: rest, paint: 'library', full: fullRest } : { text: rest, paint: 'name' }
			];
		}
		// `Nat.prime_two.irrational_sqrt`: a library fact, then a fact reached through it, which
		// the declaration's elaboration names (`Nat.Prime.irrational_sqrt`)
		if (decl)
			for (let at = text.lastIndexOf('.'); at > 0; at = text.lastIndexOf('.', at - 1)) {
				const head = this.resolve(text.slice(0, at), decl);
				const rest = text.slice(at);
				const fullRest = head ? this.resolve(rest, decl) : null;
				if (head && fullRest)
					return [
						{
							text: text.slice(0, at),
							paint: this.ownNames.has(head) ? 'own' : 'library',
							full: head
						},
						{ text: rest, paint: this.ownNames.has(fullRest) ? 'own' : 'library', full: fullRest }
					];
			}
		return [{ text, paint: 'name' }];
	}
}
