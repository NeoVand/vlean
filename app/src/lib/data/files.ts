/**
 * Where the reader's files live. The gallery of famous proofs is in
 * `static/data/gallery/` (listed in its `index.json`); the three benchmark
 * files the design is judged on are in `static/data/`.
 */
export const BENCHMARKS = ['Euclid', 'TacticHeavy', 'AIGenerated'] as const;

/** What each benchmark file is: the roles `CLAUDE.md` gives the benchmark proofs. */
export const BENCHMARK_LABELS: Record<(typeof BENCHMARKS)[number], string> = {
	Euclid: 'an elegant proof, written as a term and as tactics',
	TacticHeavy: 'a tactic-heavy proof',
	AIGenerated: 'an AI-generated proof'
};

export function isBenchmark(id: string): boolean {
	return (BENCHMARKS as readonly string[]).includes(id);
}

/** A file id is a gallery slug or a benchmark name. */
export function dataPath(id: string): string {
	return isBenchmark(id)
		? `/data/${encodeURIComponent(id)}.json`
		: `/data/gallery/${encodeURIComponent(id)}.json`;
}

export function isFileId(id: string): boolean {
	return /^[A-Za-z0-9-]+$/.test(id);
}
