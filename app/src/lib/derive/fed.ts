/**
 * What an application feeds its outermost lemma, read as the reader is told
 * it (`design/chain.md`, the folded form): "from" lists what the built proofs
 * prove (a lemma applied to something, a function, a hypothesis applied),
 * in the form the lemma accepted; "using" names the hypotheses fed directly,
 * whose statements are not repeated. A lemma fed whole (`rfl`,
 * `Nat.prime_two`) is a chip, not a "from".
 */
import type { FileIndex } from './file';
import type { Anatomy, AnatomyArg } from './schema';
import type { FactChip, Formula } from './types';

/** A proof argument that is built here, not named whole: an application or a function. */
function built(x: AnatomyArg): boolean {
	if (x.kind === 'hyp' || x.kind === 'bound' || x.kind === 'newGoal' || x.kind === 'hole')
		return false;
	if (x.lambda) return true;
	return (x.args ?? []).some((a) => a.binder === 'explicit');
}

export interface Fed {
	/** The chips of the outermost lemma (with its field suffix, when written so). */
	chips: FactChip[];
	from: Formula[];
	direct: string[];
}

export function fedTo(f: FileIndex, a: Anatomy, chips: FactChip[]): Fed | null {
	if (!a.head) return null;
	const outer = chips.filter((c) => c.full === a.head || c.suffix?.full === a.head);
	let fed = (a.args ?? []).filter((x) => x.binder === 'explicit' && x.isProof);
	// a receiver written with field notation (`sum_add_distrib.symm`) is part of the chip
	if (outer.some((c) => c.suffix?.full === a.head)) fed = fed.slice(1);
	const from = fed.filter(built).flatMap((x) => {
		const text = x.expected ?? x.prop;
		return text ? [{ text }] : [];
	});
	const direct = fed.flatMap((x) => {
		if (x.kind === 'hyp' && x.ref) return [f.hyp(x.ref)?.userName ?? x.ref];
		if (x.kind === 'bound' && x.ref) return [x.ref];
		return [];
	});
	return { chips: outer, from, direct };
}
