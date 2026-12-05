/**
 * A book's shelf: the sections of a book whose Lean files the reader holds
 * (for now Mathematics in Lean). Read from the book's `index.json`.
 *
 * Exercises: a declaration of a section's text file whose value contains
 * `sorry` is one the book leaves to the reader. Its solution is the
 * declaration `exerciseSolutions` pairs it with in the solutions file; nothing
 * is paired by its name.
 */
import { bookDir, bookFileId, type BookId, type FileRef } from './files.js';
import { served } from './served.js';

type Fetch = typeof fetch;

export interface BookFileStats {
	file: string;
	json: string;
	declarations: number;
	examples: number;
	withSorry: number;
	lines: number;
	[extra: string]: unknown;
}

export interface BookEntry {
	slug: string;
	chapter: string;
	chapterTitle: string;
	section: string;
	title: string;
	files: { text: BookFileStats; solutions?: BookFileStats };
	/** Declaration in the text file → the declaration in the solutions file that solves it. */
	exerciseSolutions?: Record<string, string>;
}

export interface BookIndex {
	book: string;
	authors: string[];
	codeLicense: string;
	textLicense: string;
	repository: string;
	commit: string;
	leanToolchain?: string;
	extractedWith?: string;
	entries: BookEntry[];
}

/** `4.3` before `4.10`: section numbers compared part by part. */
export function compareSections(a: string, b: string): number {
	const pa = a.split('.').map(Number);
	const pb = b.split('.').map(Number);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const d = (pa[i] ?? -1) - (pb[i] ?? -1);
		if (d) return d;
	}
	return a.localeCompare(b);
}

const indexes = new Map<string, Promise<BookIndex>>();

export function loadBookIndex(fetch: Fetch, book: BookId): Promise<BookIndex> {
	let p = indexes.get(book);
	if (!p) {
		p = fetch(served(`${bookDir(book)}/index.json`)).then(async (res) => {
			if (!res.ok) throw new Error(`Could not load the index of ${book} (${res.status}).`);
			return (await res.json()) as BookIndex;
		});
		p.catch(() => indexes.delete(book));
		indexes.set(book, p);
	}
	return p;
}

/** One section on the book's shelf. */
export interface ShelfSection {
	section: string;
	chapter: string;
	chapterTitle: string;
	title: string;
	text: { id: string; declarations: number; lines: number };
	solutions: { id: string; declarations: number; lines: number } | null;
	/** Exercises as the index counts them: text-file declarations with `sorry`. */
	exercises: number;
}

export interface BookShelf {
	id: BookId;
	title: string;
	authors: string[];
	repository: string;
	commit: string;
	/** The repository's tree at the recorded commit. */
	repositoryAt: string;
	codeLicense: string;
	textLicense: string;
	/** The Lean and Mathlib the files were checked with here (the index's `extractedWith`). */
	checkedWith: string | null;
	/** The toolchain the book's repository names. */
	toolchain: string | null;
	notice: string;
	licence: string;
	sections: ShelfSection[];
}

export function bookShelf(id: BookId, ix: BookIndex): BookShelf {
	const sections = [...ix.entries]
		.sort((a, b) => compareSections(a.section, b.section))
		.map((e) => ({
			section: e.section,
			chapter: e.chapter,
			chapterTitle: e.chapterTitle,
			title: e.title,
			text: {
				id: bookFileId(id, e.slug, 'text'),
				declarations: e.files.text.declarations,
				lines: e.files.text.lines
			},
			solutions: e.files.solutions
				? {
						id: bookFileId(id, e.slug, 'solutions'),
						declarations: e.files.solutions.declarations,
						lines: e.files.solutions.lines
					}
				: null,
			exercises: e.files.text.withSorry
		}));
	return {
		id,
		title: ix.book,
		authors: ix.authors,
		repository: ix.repository,
		commit: ix.commit,
		repositoryAt: `${ix.repository.replace(/\/$/, '')}/tree/${ix.commit}`,
		codeLicense: ix.codeLicense,
		textLicense: ix.textLicense,
		checkedWith: ix.extractedWith?.replace(/\s*\(.*\)\s*$/, '') ?? null,
		toolchain: ix.leanToolchain ?? null,
		// asset paths, given to `asset()`: without the leading slash
		notice: `${bookDir(id).replace(/^\//u, '')}/NOTICE`,
		licence: `${bookDir(id).replace(/^\//u, '')}/LICENSE`,
		sections
	};
}

/** Where a declaration's exercise or solution is, as a file id and a declaration name. */
export interface DeclLink {
	file: string;
	decl: string;
}

/** What a book file's page needs to know about the book. */
export interface BookFile {
	book: BookId;
	bookTitle: string;
	authors: string[];
	section: string;
	sectionTitle: string;
	part: 'text' | 'solutions';
	/** The section's other file: its solutions from the text, its text from the solutions. */
	other: string | null;
	/** Text file: exercise → its solution. */
	solutionOf: Record<string, DeclLink>;
	/** Solutions file: declaration → the exercises it solves (one solution can answer two). */
	solves: Record<string, DeclLink[]>;
}

export function bookFile(ref: Extract<FileRef, { kind: 'book' }>, ix: BookIndex): BookFile | null {
	const e = ix.entries.find((x) => x.slug === ref.slug);
	if (!e) return null;
	if (ref.part === 'solutions' && !e.files.solutions) return null;
	const textId = bookFileId(ref.book, e.slug, 'text');
	const solId = e.files.solutions ? bookFileId(ref.book, e.slug, 'solutions') : null;
	const pairs = Object.entries(e.exerciseSolutions ?? {});
	const solutionOf: Record<string, DeclLink> = {};
	const solves: Record<string, DeclLink[]> = {};
	if (solId) {
		for (const [ex, sol] of pairs) {
			solutionOf[ex] = { file: solId, decl: sol };
			(solves[sol] ??= []).push({ file: textId, decl: ex });
		}
	}
	return {
		book: ref.book,
		bookTitle: ix.book,
		authors: ix.authors,
		section: e.section,
		sectionTitle: e.title,
		part: ref.part,
		other: ref.part === 'text' ? solId : textId,
		solutionOf: ref.part === 'text' ? solutionOf : {},
		solves: ref.part === 'solutions' ? solves : {}
	};
}

/** The exercise side of one declaration, from its file's book data and its `sorry` flag. */
export interface DeclExercise {
	/** A text-file declaration the book leaves to the reader. */
	exercise: boolean;
	solution: DeclLink | null;
	/** Solutions file: the exercises this declaration solves. */
	solves: DeclLink[];
}

export function exerciseOf(book: BookFile | null, name: string, sorry: boolean): DeclExercise {
	if (!book) return { exercise: false, solution: null, solves: [] };
	const exercise = book.part === 'text' && sorry;
	return {
		exercise,
		solution: exercise ? (book.solutionOf[name] ?? null) : null,
		solves: book.solves[name] ?? []
	};
}
