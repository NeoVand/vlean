/**
 * Who wrote a file and under what licence, read from the header comment Mathlib
 * files open with (`Copyright (c) … / Released under Apache 2.0 license … /
 * Authors: …`). Nothing is read from anywhere else; a file without that header
 * credits nobody here.
 */
export interface Credit {
	authors: string[];
	/** As the header names it: `Apache 2.0`. */
	licence: string | null;
}

export function creditOf(source: string): Credit | null {
	const head = /^\s*\/-(?!-)([\s\S]*?)-\//u.exec(source)?.[1];
	if (!head) return null;
	const licence = /Released under (.+?) licen[cs]e/u.exec(head)?.[1]?.trim() ?? null;
	// the authors' line, and the lines that continue it (it ends in a comma, or they are indented)
	const lines = head.split('\n');
	const at = lines.findIndex((l) => /^\s*Authors?:/u.test(l));
	let text = '';
	if (at >= 0) {
		text = lines[at].replace(/^\s*Authors?:/u, '');
		for (let i = at + 1; i < lines.length; i++) {
			if (!/,\s*$/u.test(text) && !/^\s+\S/u.test(lines[i])) break;
			text += ` ${lines[i].trim()}`;
		}
	}
	const authors = text
		.split(/,|\band\b/u)
		.map((a) => a.trim().replace(/\.$/u, ''))
		.filter(Boolean);
	if (!authors.length && !licence) return null;
	return { authors, licence };
}
