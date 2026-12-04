/** A place in a use bar: a declaration or a line, a link or a button. */
export interface UsePlace {
	label: string;
	/** Paler: a silent use; dotted: named, not in the proof Lean built. */
	kind?: 'silent' | 'name-only';
	href?: string;
	onclick?: () => void;
	title?: string;
}

/** Words, then the places they are about. */
export interface UseGroup {
	word: string;
	places?: UsePlace[];
}
