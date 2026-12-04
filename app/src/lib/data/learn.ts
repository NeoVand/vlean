/** The tutorial's index (`static/data/learn/index.json`, written by `spike/tools/learn.py`). */
import { served } from './served.js';

export interface Chapter {
	number: number;
	slug: string;
	title: string;
	about: string;
	json: string;
	/** The first line of the chapter's text: the lines before it (header, import, namespace) are not shown. */
	textFrom: number;
}

export interface LearnIndex {
	title: string;
	leanVersion: string;
	chapters: Chapter[];
	planned: { number: number; title: string }[];
}

export async function loadLearn(fetch: typeof globalThis.fetch): Promise<LearnIndex> {
	const res = await fetch(served('/data/learn/index.json'));
	if (!res.ok) throw new Error(`Could not load the tutorial's index (${res.status}).`);
	return (await res.json()) as LearnIndex;
}
