/**
 * Book cloth for the shelf: one quiet colour per library area. The palette is
 * its own (dark, dusty bindings) and does not reuse the reader's proof colours
 * (teal, gold, coral, violet, green), so a colour on the shelf never reads as
 * a move or a thread.
 */
const CLOTH: Record<string, string> = {
	NumberTheory: '#34465e', // navy
	Archive: '#6b3a3a', // oxblood
	Algebra: '#7a5b3c', // saddle brown
	Logic: '#4b4f56', // slate
	SetTheory: '#6a5c52', // taupe
	FieldTheory: '#4a4c6a', // indigo slate
	Data: '#8a7150', // tan
	MeasureTheory: '#5a3f4d' // mulberry
};

const SPARE = ['#55584a', '#70584a', '#3f4b55', '#665a3e'];

export function clothOf(area: string): string {
	if (CLOTH[area]) return CLOTH[area];
	let h = 0;
	for (const ch of area) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return SPARE[h % SPARE.length];
}
