/**
 * `_root_.Prime`: how Lean prints a name that a nearer one (`Nat.Prime`, inside
 * `namespace Nat`) would otherwise shadow. Faithful, and meaningless to a
 * reader: the name is drawn without the prefix, and its card says why Lean
 * wrote it. Only where the rest is a constant of the file's table: no
 * constant's name starts with `_root_` (Lean resolves the prefix away when it
 * declares one), so `_root_.` before a known name is always this prefix.
 */
import type { Formula } from '#lib/derive/index.js';

const ROOT = '_root_.';
const NAME = /^[\p{L}_][\p{L}\p{N}_'!?₀-₉ₐ-ₜ.]*/u;

/** The formula as drawn: each `_root_.` before a known constant cut, its pieces shifted to match. */
export function unroot(
	f: Formula,
	known: (name: string) => boolean
): { f: Formula; rooted: Set<string> } {
	const cps = Array.from(f.text);
	const cuts: number[] = [];
	const rooted = new Set<string>();
	for (let i = 0; i + ROOT.length <= cps.length; i++) {
		if (cps.slice(i, i + ROOT.length).join('') !== ROOT) continue;
		if (i > 0 && /[\p{L}\p{N}_.']/u.test(cps[i - 1])) continue;
		const m = NAME.exec(cps.slice(i + ROOT.length).join(''));
		if (!m) continue;
		// the longest prefix of the name that is a constant (`_root_.Prime.two_le` is `Prime.two_le`)
		let name = m[0];
		while (name && !known(name))
			name = name.includes('.') ? name.slice(0, name.lastIndexOf('.')) : '';
		if (!name) continue;
		cuts.push(i);
		rooted.add(name);
	}
	if (!cuts.length) return { f, rooted };
	const n = ROOT.length;
	const at = (o: number) => {
		let d = 0;
		for (const c of cuts)
			if (o >= c + n) d += n;
			else if (o > c) d += o - c;
		return o - d;
	};
	const text = cps.filter((_, i) => !cuts.some((c) => i >= c && i < c + n)).join('');
	return {
		f: {
			text,
			terms: f.terms?.map((t) => ({ ...t, s: at(t.s), e: at(t.e) })),
			spans: f.spans?.map((sp) => ({ ...sp, s: at(sp.s), e: at(sp.e) }))
		},
		rooted
	};
}

/** A name or rule as written (`_root_.irreducible_iff_prime`, `← _root_.Prime.two_le`), drawn without the prefix where it is one. */
export function unrootName(text: string, known: (name: string) => boolean): string {
	return text.includes(ROOT) ? unroot({ text }, known).f.text : text;
}
