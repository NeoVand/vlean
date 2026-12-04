/**
 * What a file id stands for, for the pages that show it: its title, its path
 * in its library, and its book when it is a book's file. Read from the
 * indexes when the site is built.
 */
import { WORDS } from '#lib/derive/phrasebook.js';
import { bookFile, loadBookIndex, type BookFile } from './book.js';
import { parseFileId } from './files.js';
import { served } from './served.js';
import type { GalleryEntry } from './shelf.js';

type Fetch = typeof fetch;

export interface FileInfo {
	/** The title a reader knows the file by; null for a benchmark (its id is its name). */
	title: string | null;
	/** The path in its library, when an index records it. */
	path: string | null;
	book: BookFile | null;
}

export async function describeFile(fetch: Fetch, id: string): Promise<FileInfo> {
	const ref = parseFileId(id);
	if (ref.kind === 'benchmark') return { title: null, path: null, book: null };
	if (ref.kind === 'book') {
		let book: BookFile | null;
		try {
			book = bookFile(ref, await loadBookIndex(fetch, ref.book));
		} catch {
			book = null;
		}
		if (!book) return { title: null, path: null, book: null };
		const title = `${book.section} ${book.sectionTitle}`;
		return {
			title: ref.part === 'solutions' ? WORDS.book.solutionsOf(title) : title,
			path: null,
			book
		};
	}
	const res = await fetch(served('/data/gallery/index.json'));
	if (!res.ok) return { title: null, path: null, book: null };
	const entry = ((await res.json()) as GalleryEntry[]).find((e) => e.slug === ref.slug);
	return { title: entry?.title ?? null, path: entry?.file ?? null, book: null };
}
