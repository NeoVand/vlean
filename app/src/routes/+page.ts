import { FILES } from '#lib/data/files.js';
import { loadFile, summarize, type FileSummary } from '#lib/data/load.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const files: FileSummary[] = [];
	for (const file of FILES) {
		try {
			files.push(summarize(file, await loadFile(fetch, file)));
		} catch {
			// A development file may be absent from a fresh checkout (Vitali is not committed).
		}
	}
	files.sort((a, b) => a.steps - b.steps);
	return { files };
};
