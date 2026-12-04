import { bookShelf, loadBookIndex } from '#lib/data/book.js';
import { BENCHMARKS, BENCHMARK_LABELS, dataPath } from '#lib/data/files.js';
import { served } from '#lib/data/served.js';
import { asLeanFile } from '#lib/derive/index.js';
import type { GalleryEntry } from '#lib/data/shelf.js';
import shelfWords from '#lib/reading/shelf-words.json';
import type { PageServerLoad } from './$types';

/** The welcome page's lists, built when the site is: titles, sizes and our sentences, never the proofs. */
export const load: PageServerLoad = async ({ fetch }) => {
	const res = await fetch(served('/data/gallery/index.json'));
	if (!res.ok) throw new Error(`Could not load the gallery index (${res.status}).`);
	const says = shelfWords.says as Record<string, string>;
	const proofs = ((await res.json()) as GalleryEntry[])
		.map((e) => ({
			slug: e.slug,
			title: e.title,
			main: e.main ?? null,
			lines: e.lineRange[1] - e.lineRange[0] + 1,
			says: says[e.slug] ?? null
		}))
		.sort((a, b) => a.lines - b.lines || a.title.localeCompare(b.title));
	// the example on the welcome page: drawn here, when the site is built
	const exampleFile = 'learn-why-lean';
	const ex = await fetch(served(dataPath(exampleFile)));
	if (!ex.ok) throw new Error(`Could not load the example (${ex.status}).`);
	return {
		exampleFile,
		example: asLeanFile(await ex.json()),
		proofs,
		mil: bookShelf('mil', await loadBookIndex(fetch, 'mil')),
		benchmarks: BENCHMARKS.map((id) => ({ id, label: BENCHMARK_LABELS[id] }))
	};
};
