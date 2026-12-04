import { readFileSync, readdirSync } from 'node:fs';
import { describeFile } from '#lib/data/catalog.js';
import { BENCHMARKS, UNLISTED_BENCHMARKS, BOOKS } from '#lib/data/files.js';
import type { EntryGenerator, PageServerLoad } from './$types';

/** Every file of the shelf has a side-by-side page: the gallery, the benchmarks, the books, the tutorial. */
export const entries: EntryGenerator = () => {
	const ids: string[] = [...BENCHMARKS, ...UNLISTED_BENCHMARKS];
	const json = (dir: string) =>
		readdirSync(`static/data/${dir}`).filter((f) => f.endsWith('.json') && f !== 'index.json');
	ids.push(...json('gallery').map((f) => f.slice(0, -5)));
	for (const book of BOOKS)
		ids.push(
			...json(`books/${book}`).map(
				(f) =>
					`${book}-${f.endsWith('.solutions.json') ? `${f.slice(0, -15)}-solutions` : f.slice(0, -5)}`
			)
		);
	ids.push(...json('learn').map((f) => `learn-${f.slice(0, -5)}`));
	return ids.map((file) => ({ file }));
};

export const load: PageServerLoad = async ({ fetch, params }) => {
	if (params.file.startsWith('learn-')) {
		const slug = params.file.slice('learn-'.length);
		const index = JSON.parse(readFileSync('static/data/learn/index.json', 'utf8')) as {
			chapters: { slug: string; title: string }[];
		};
		return { title: index.chapters.find((c) => c.slug === slug)?.title ?? null, main: null };
	}
	const info = await describeFile(fetch, params.file);
	// the declaration the shelf names for the entry: the page is about it
	const gallery = JSON.parse(readFileSync('static/data/gallery/index.json', 'utf8')) as {
		slug: string;
		main?: string;
	}[];
	return { title: info.title, main: gallery.find((g) => g.slug === params.file)?.main ?? null };
};
