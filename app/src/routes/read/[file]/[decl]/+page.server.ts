import { isBenchmark } from '#lib/data/files.js';
import type { GalleryEntry } from '#lib/data/shelf.js';
import type { PageServerLoad } from './$types';

// Only the book's title is read when the site is built; the proof itself is read in the browser.
export const load: PageServerLoad = async ({ fetch, params }) => {
	if (isBenchmark(params.file)) return { title: null };
	const res = await fetch('/data/gallery/index.json');
	if (!res.ok) return { title: null };
	const entry = ((await res.json()) as GalleryEntry[]).find((e) => e.slug === params.file);
	return { title: entry?.title ?? null };
};
