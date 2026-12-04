import { readFileSync } from 'node:fs';
import type { EntryGenerator } from './$types';

export const entries: EntryGenerator = () =>
	(
		JSON.parse(readFileSync('static/data/learn/index.json', 'utf8')) as {
			chapters: { slug: string }[];
		}
	).chapters.map((c) => ({ chapter: c.slug }));
