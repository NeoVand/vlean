/**
 * The reader's state, shared with the components that draw parts of the page.
 * A box, because the page component outlives one declaration: moving to the
 * next declaration replaces the reader inside it.
 */
import { createContext } from 'svelte';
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
