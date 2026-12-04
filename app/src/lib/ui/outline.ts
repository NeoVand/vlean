/**
 * What one step added, standing in rows next to each other, is one outline
 * (design/polish.md, defect 91): a list's rows cut into runs, each run either
 * added (drawn in one outline) or not.
 */
export function runsBy<T>(xs: T[], added: (x: T) => boolean): { added: boolean; items: T[] }[] {
	const out: { added: boolean; items: T[] }[] = [];
	for (const x of xs) {
		const a = added(x);
		const last = out[out.length - 1];
		if (last && last.added === a) last.items.push(x);
		else out.push({ added: a, items: [x] });
	}
	return out;
}
