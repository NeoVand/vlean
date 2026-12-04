import { bookShelf, loadBookIndex } from '#lib/data/book.js';
import { BENCHMARKS, BENCHMARK_LABELS } from '#lib/data/files.js';
import { loadShelf } from '#lib/data/shelf.js';
import type { PageServerLoad } from './$types';

// The shelves are built when the site is: the welcome page carries the counts,
// statements and tower profiles, never the proofs themselves.
export const load: PageServerLoad = async ({ fetch }) => ({
	books: await loadShelf(fetch),
	mil: bookShelf('mil', await loadBookIndex(fetch, 'mil')),
	benchmarks: BENCHMARKS.map((id) => ({ id, label: BENCHMARK_LABELS[id] }))
});
