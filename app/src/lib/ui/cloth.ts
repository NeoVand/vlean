/**
 * Book cloth for the shelf: one quiet colour per library area. The palette is
 * its own (dark, dusty bindings) and does not reuse the reader's proof colours
 * (teal, gold, coral, violet, green), so a colour on the shelf never reads as
 * a move or a thread. The values are tokens in `app.css`, with a dark set.
 */
const CLOTH: Record<string, string> = {
	NumberTheory: 'var(--cloth-navy)', // navy
	Archive: 'var(--cloth-oxblood)', // oxblood
	Algebra: 'var(--cloth-brown)', // saddle brown
	Logic: 'var(--cloth-slate)', // slate
	SetTheory: 'var(--cloth-taupe)', // taupe
	FieldTheory: 'var(--cloth-indigo)', // indigo slate
	Data: 'var(--cloth-tan)', // tan
	MeasureTheory: 'var(--cloth-mulberry)' // mulberry
};

const SPARE = [
	'var(--cloth-spare-1)',
	'var(--cloth-spare-2)',
	'var(--cloth-spare-3)',
	'var(--cloth-spare-4)'
];

export function clothOf(area: string): string {
	if (CLOTH[area]) return CLOTH[area];
	let h = 0;
	for (const ch of area) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return SPARE[h % SPARE.length];
}
