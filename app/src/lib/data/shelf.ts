import { towerPair, type TowerPair } from '#lib/derive/tower.js';
import { loadFile, summarize, type DeclSummary } from './load.js';
import { served } from './served.js';

type Fetch = typeof fetch;

/** One entry of `static/data/gallery/index.json`, as the extractor's gallery script writes it. */
export interface GalleryEntry {
	slug: string;
	title: string;
	names: string[];
	file: string;
	lineRange: [number, number];
	note?: string;
	/** The declaration that stands for the entry, when the index names one. */
	main?: string;
	tower?: Record<string, { all: { total: number }; statement: { total: number } }>;
}

/** A book on the welcome shelf: everything its spine and its card show, computed at build time. */
export interface Book {
	slug: string;
	title: string;
	/** The library area the source file sits in: a Mathlib directory, or the Archive. */
	area: string;
	/** The source file, as Mathlib names it. */
	path: string;
	/** Steps of every declaration of the entry, the app's own count. */
	steps: number;
	/**
	 * The declaration that stands for the entry: the one the index names `main`;
	 * without it, the one standing on the most results.
	 */
	main: DeclSummary;
	/** How many results the main declaration stands on, itself included (`tower.all.total`). */
	standsOn: number | null;
	/** The main declaration's tower, for the skyline; null when the data has none. */
	tower: TowerPair | null;
	note: string | null;
}

/** `Mathlib/NumberTheory/Wilson.lean` → `NumberTheory`; anything under `Archive/` → `Archive`. */
export function areaOf(path: string): string {
	const parts = path.split('/');
	if (parts[0] === 'Mathlib' && parts.length > 2) return parts[1];
	return parts[0];
}

/**
 * The entry's main declaration: the one the index names `main`, when it is in
 * the file; otherwise the one standing on the most results.
 */
export function mainOf(e: GalleryEntry, decls: DeclSummary[]): DeclSummary {
	const named = e.main ? decls.find((d) => d.name === e.main) : undefined;
	if (named) return named;
	const total = (name: string) => e.tower?.[name]?.all.total ?? -1;
	return decls.reduce((a, b) => (total(b.name) > total(a.name) ? b : a));
}

export async function loadShelf(fetch: Fetch): Promise<Book[]> {
	const res = await fetch(served('/data/gallery/index.json'));
	if (!res.ok) throw new Error(`Could not load the gallery index (${res.status}).`);
	const entries = (await res.json()) as GalleryEntry[];
	const books: Book[] = [];
	for (const e of entries) {
		let data;
		try {
			data = await loadFile(fetch, e.slug);
		} catch (err) {
			// an index entry whose file is missing is left off the shelf, not a failed build
			console.warn(`The gallery index lists ${e.slug}, but its file could not be loaded:`, err);
			continue;
		}
		const summary = summarize(e.slug, data);
		const main = mainOf(e, summary.decls);
		const tower = towerPair(data.declarations.find((d) => d.name === main.name)?.tower);
		books.push({
			slug: e.slug,
			title: e.title,
			area: areaOf(e.file),
			path: e.file,
			steps: summary.steps,
			main,
			standsOn: e.tower?.[main.name]?.all.total ?? tower?.all.total ?? null,
			tower,
			note: e.note?.trim() || null
		});
	}
	return books.sort((a, b) => a.steps - b.steps || a.title.localeCompare(b.title));
}
