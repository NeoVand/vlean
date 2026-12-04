import { describeFile } from '#lib/data/catalog.js';
import type { PageServerLoad } from './$types';

// Only the file's title (and, for a book's file, how its exercises pair with
// their solutions) is read when the site is built; the proof itself is read in the browser.
export const load: PageServerLoad = async ({ fetch, params }) => {
	const info = await describeFile(fetch, params.file);
	return { title: info.title, book: info.book };
};
