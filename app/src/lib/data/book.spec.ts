import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asLeanFile } from '#lib/derive/schema.js';
import {
	bookFile,
	bookShelf,
	compareSections,
	exerciseOf,
	type BookEntry,
	type BookIndex
} from './book';
import { bookFileId, dataPath, isFileId, parseFileId } from './files';

const STATIC = resolve(import.meta.dirname, '../../../static');
const MIL = resolve(STATIC, 'data/books/mil');
const index = JSON.parse(readFileSync(resolve(MIL, 'index.json'), 'utf8')) as BookIndex;

describe('file ids', () => {
	it('keeps benchmarks and gallery slugs, and names a book section’s two files', () => {
		expect(parseFileId('Euclid')).toEqual({ kind: 'benchmark', id: 'Euclid' });
		expect(parseFileId('cantor')).toEqual({ kind: 'gallery', id: 'cantor', slug: 'cantor' });
		expect(dataPath('cantor')).toBe('/data/gallery/cantor.json');
		expect(dataPath('Euclid')).toBe('/data/Euclid.json');
		const text = bookFileId('mil', 'sets-and-functions-sets', 'text');
		const sol = bookFileId('mil', 'sets-and-functions-sets', 'solutions');
		expect([text, sol]).toEqual([
			'mil-sets-and-functions-sets',
			'mil-sets-and-functions-sets-solutions'
		]);
		expect(isFileId(text) && isFileId(sol)).toBe(true);
		expect(dataPath(text)).toBe('/data/books/mil/sets-and-functions-sets.json');
		expect(dataPath(sol)).toBe('/data/books/mil/sets-and-functions-sets.solutions.json');
	});

	it('maps every file of the book’s index to a file that is there, and back', () => {
		for (const e of index.entries) {
			expect(e.slug.endsWith('-solutions')).toBe(false);
			for (const part of ['text', 'solutions'] as const) {
				const f = e.files[part]!;
				const id = bookFileId('mil', e.slug, part);
				expect(dataPath(id)).toBe(`/data/books/mil/${f.json}`);
				expect(existsSync(resolve(STATIC, dataPath(id).slice(1)))).toBe(true);
				expect(parseFileId(id)).toMatchObject({ kind: 'book', slug: e.slug, part });
			}
		}
	});
});

describe('the book’s shelf', () => {
	it('orders sections by number, part by part', () => {
		expect(['4.10', '4.3', '2.3', '10.1'].sort(compareSections)).toEqual([
			'2.3',
			'4.3',
			'4.10',
			'10.1'
		]);
		const shelf = bookShelf('mil', index);
		const nums = shelf.sections.map((s) => s.section);
		expect(nums).toEqual([...nums].sort(compareSections));
		expect(shelf.repositoryAt).toBe(`${index.repository}/tree/${index.commit}`);
		expect(shelf.notice).toBe('/data/books/mil/NOTICE');
	});
});

/** Every exercise pairing of the index, against the files' own `sorry` flags. */
describe('exercises', () => {
	const fixture: BookEntry = {
		slug: 's',
		chapter: '1',
		chapterTitle: 'C',
		section: '1.1',
		title: 'T',
		files: {
			text: { file: 'a', json: 's.json', declarations: 2, examples: 0, withSorry: 2, lines: 1 },
			solutions: {
				file: 'b',
				json: 's.solutions.json',
				declarations: 1,
				examples: 0,
				withSorry: 0,
				lines: 1
			}
		},
		exerciseSolutions: { a: 'x', b: 'x' }
	};
	const ix = { ...index, entries: [fixture] };

	it('pairs from the index only, both ways; one solution can answer two exercises', () => {
		const text = bookFile({ kind: 'book', id: 'mil-s', book: 'mil', slug: 's', part: 'text' }, ix)!;
		expect(text.other).toBe('mil-s-solutions');
		expect(exerciseOf(text, 'a', true)).toEqual({
			exercise: true,
			solution: { file: 'mil-s-solutions', decl: 'x' },
			solves: []
		});
		// a declaration without sorry is not an exercise, whatever its name
		expect(exerciseOf(text, 'b', false).exercise).toBe(false);
		expect(exerciseOf(text, 'c', true)).toEqual({ exercise: true, solution: null, solves: [] });
		const sol = bookFile(
			{ kind: 'book', id: 'mil-s-solutions', book: 'mil', slug: 's', part: 'solutions' },
			ix
		)!;
		expect(exerciseOf(sol, 'x', false).solves).toEqual([
			{ file: 'mil-s', decl: 'a' },
			{ file: 'mil-s', decl: 'b' }
		]);
		expect(exerciseOf(sol, 'x', true).exercise).toBe(false);
		expect(exerciseOf(null, 'a', true).exercise).toBe(false);
	});

	it('real data: every pairing names a declaration with sorry and one in the solutions file', () => {
		for (const e of index.entries) {
			const read = (f: string) =>
				asLeanFile(JSON.parse(readFileSync(resolve(MIL, f), 'utf8'))).declarations;
			const text = read(e.files.text.json);
			const sol = read(e.files.solutions!.json);
			const withSorry = text.filter((d) => d.sorry).map((d) => d.name);
			expect(withSorry.length).toBe(e.files.text.withSorry);
			for (const [ex, s] of Object.entries(e.exerciseSolutions ?? {})) {
				expect(withSorry).toContain(ex);
				expect(sol.map((d) => d.name)).toContain(s);
			}
		}
	});
});
