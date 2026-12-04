/**
 * The development files, as served from `static/data/`. The order here is
 * irrelevant: the welcome screen orders them by size.
 */
export const FILES = ['Euclid', 'TacticHeavy', 'AIGenerated', 'Bertrand', 'Vitali'] as const;

export type FileId = (typeof FILES)[number];

export function isFileId(s: string): s is FileId {
	return (FILES as readonly string[]).includes(s);
}
