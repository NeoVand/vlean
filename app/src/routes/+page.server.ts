import { BENCHMARKS, BENCHMARK_LABELS } from '#lib/data/files.js';
import { loadShelf } from '#lib/data/shelf.js';
import type { PageServerLoad } from './$types';

// The shelf is built when the site is: the welcome page carries the counts and
// statements, never the proofs themselves.
export const load: PageServerLoad = async ({ fetch }) => ({
	books: await loadShelf(fetch),
	benchmarks: BENCHMARKS.map((id) => ({ id, label: BENCHMARK_LABELS[id] }))
});
