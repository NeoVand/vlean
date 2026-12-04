import { readFileSync } from 'node:fs';
import { describeFile } from '#lib/data/catalog.js';
import { UNLISTED_BENCHMARKS, dataPath } from '#lib/data/files.js';
import type { EntryGenerator, PageServerLoad } from './$types';

// The unlisted benchmarks open by address: every declaration of theirs is an
// entry, the parts of a type and the notations too, which no page links.
export const entries: EntryGenerator = () =>
	UNLISTED_BENCHMARKS.flatMap((file) => {
		const raw = JSON.parse(readFileSync(`static${decodeURIComponent(dataPath(file))}`, 'utf8')) as {
			declarations: { name: string }[];
		};
		return raw.declarations.map((d) => ({ file, decl: d.name }));
	});

// Only the file's title (and, for a book's file, how its exercises pair with
// their solutions) is read when the site is built; the proof itself is read in the browser.
export const load: PageServerLoad = async ({ fetch, params }) => {
	const info = await describeFile(fetch, params.file);
	return { title: info.title, book: info.book };
};
