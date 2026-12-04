/**
 * The reader's state, shared with the components that draw parts of the page.
 * A box, because the page component outlives one declaration: moving to the
 * next declaration replaces the reader inside it.
 */
import { createContext } from 'svelte';
import type { CasesTable, ConstantInfo, Forms, Hyp, Term } from '#lib/derive/index.js';
import type { DeclExercise } from '#lib/data/book.js';
import type { Reader } from './reader.svelte';

export interface ReaderBox {
	readonly current: Reader;
}

const [getBox, setReader] = createContext<ReaderBox>();

/** The current reader, read through the box (call inside `$derived` or markup to follow changes). */
export function getReader(): ReaderBox {
	return getBox();
}

export { setReader };

/** The reader, or null on a page that has none (the file's page). */
export function maybeReader(): ReaderBox | null {
	try {
		return getBox();
	} catch {
		return null;
	}
}

/**
 * The constants a page can show name cards for: the whole file's table on the
 * reader page, only the names its author's words mention on the file page.
 */
export interface NamesBox {
	readonly current: Record<string, ConstantInfo>;
	/** The namespaces names are resolved in, innermost first (Lean's order for a declaration). */
	readonly namespaces?: string[];
	/** A name declared in this file: its kind, its first line, and its page. */
	here?(full: string): { kind: string; line: number; href: string } | null;
	/** A definition or type of this file: its table of cases or its forms, for its card. */
	view?(full: string): DefnCard | null;
}

/** What a card shows of a definition or a type of this file, small. */
export type DefnCard =
	| { k: 'cases'; table: CasesTable; name: string }
	| { k: 'forms'; forms: Forms; name: string }
	/** Left with `sorry`: an exercise of a book's text, or unfinished elsewhere. */
	| { k: 'sorry'; exercise: boolean };

const [getNamesBox, setNames] = createContext<NamesBox>();

/** The names in reach, or null on a page that has none. */
export function getNames(): NamesBox | null {
	try {
		return getNamesBox();
	} catch {
		return null;
	}
}

export { setNames };

/**
 * What a formula's pieces can reach on this page: the file's tagged texts (for
 * formulas that did not bring their own pieces), its hypotheses and constants,
 * and the board and threads a variable piece lights.
 */
export interface PieceHost {
	terms(text: string): Term[] | undefined;
	hyp(fvarId: string): Hyp | undefined;
	/** A variable piece is pointed at (null: let go). */
	pointVar(v: { ref?: string; name: string } | null): void;
	/** The variable piece pointed at anywhere on the page. */
	readonly pointed: { ref?: string; name: string } | null;
}

const [getPieceBox, setPieces] = createContext<PieceHost>();

export function getPieces(): PieceHost | null {
	try {
		return getPieceBox();
	} catch {
		return null;
	}
}

export { setPieces };

/** Inside a proof row: whether that row holds the keyboard focus (formulas are tab stops only there). */
export interface RowFocus {
	readonly selected: boolean;
}

const [getRowFocusBox, setRowFocus] = createContext<RowFocus>();

export function getRowFocus(): RowFocus | null {
	try {
		return getRowFocusBox();
	} catch {
		return null;
	}
}

export { setRowFocus };

/** On a book's page: whether this declaration is an exercise, and where its solution is. */
export interface ExerciseBox {
	readonly current: DeclExercise;
}

const [getExerciseBox, setExercise] = createContext<ExerciseBox>();

export function getExercise(): ExerciseBox | null {
	try {
		return getExerciseBox();
	} catch {
		return null;
	}
}

export { setExercise };
