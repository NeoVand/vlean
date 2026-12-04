/**
 * Where the reader's files live. The gallery of famous proofs is in
 * `static/data/gallery/` (listed in its `index.json`); the three benchmark
 * files the design is judged on are in `static/data/`; a book's files are in
 * `static/data/books/<book>/` (listed in its `index.json`).
 *
 * A file id is one URL segment of `[A-Za-z0-9-]+`:
 *   - a benchmark name (`Euclid`),
 *   - a gallery slug (`cantor`),
 *   - a book's file: `<book>-<slug>` for a section's text file and
 *     `<book>-<slug>-solutions` for its solutions file (`mil-sets-and-functions-sets`).
 */
export const BENCHMARKS = ['Euclid', 'TacticHeavy', 'AIGenerated'] as const;

/** What each benchmark file is, in a reader's terms (its role in `CLAUDE.md` follows the comma). */
export const BENCHMARK_LABELS: Record<(typeof BENCHMARKS)[number], string> = {
	Euclid: 'Euclid’s theorem written two ways, as a term and as tactics',
	TacticHeavy: 'Schröder–Bernstein, a tactic-heavy proof',
	AIGenerated: 'the sum of cubes, a proof written by a machine'
};

/**
 * Benchmarks opened by address only, not listed on the welcome page:
 * `Kinds`, one declaration of each kind that is not a proof (spike/Bench/Kinds.lean).
 */
export const UNLISTED_BENCHMARKS = ['Kinds'] as const;

/** The books whose files the reader holds, by the prefix of their file ids. */
export const BOOKS = ['mil'] as const;
export type BookId = (typeof BOOKS)[number];

const SOLUTIONS = '-solutions';

export type FileRef =
	| { kind: 'benchmark'; id: string }
	| { kind: 'gallery'; id: string; slug: string }
	| { kind: 'book'; id: string; book: BookId; slug: string; part: 'text' | 'solutions' };

export function isBenchmark(id: string): boolean {
	return ([...BENCHMARKS, ...UNLISTED_BENCHMARKS] as readonly string[]).includes(id);
}

/** What a file id names. Book slugs never end in `-solutions` (the book's index is checked). */
export function parseFileId(id: string): FileRef {
	if (isBenchmark(id)) return { kind: 'benchmark', id };
	for (const book of BOOKS) {
		if (!id.startsWith(`${book}-`)) continue;
		const rest = id.slice(book.length + 1);
		return rest.endsWith(SOLUTIONS)
			? { kind: 'book', id, book, slug: rest.slice(0, -SOLUTIONS.length), part: 'solutions' }
			: { kind: 'book', id, book, slug: rest, part: 'text' };
	}
	return { kind: 'gallery', id, slug: id };
}

/** The file id of a book section's text or solutions file. */
export function bookFileId(book: BookId, slug: string, part: 'text' | 'solutions'): string {
	return `${book}-${slug}${part === 'solutions' ? SOLUTIONS : ''}`;
}

export function bookDir(book: BookId): string {
	return `/data/books/${book}`;
}

/** A chapter of the tutorial, `learn-<slug>`: its data is in `static/data/learn/`. */
export const LEARN_PREFIX = 'learn-';

export function dataPath(id: string): string {
	if (id.startsWith(LEARN_PREFIX))
		return `/data/learn/${encodeURIComponent(id.slice(LEARN_PREFIX.length))}.json`;
	const f = parseFileId(id);
	if (f.kind === 'benchmark') return `/data/${encodeURIComponent(id)}.json`;
	if (f.kind === 'book')
		return `${bookDir(f.book)}/${encodeURIComponent(f.slug)}${f.part === 'solutions' ? '.solutions' : ''}.json`;
	return `/data/gallery/${encodeURIComponent(id)}.json`;
}

export function isFileId(id: string): boolean {
	return /^[A-Za-z0-9-]+$/.test(id);
}
