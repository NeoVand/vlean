import { error } from '@sveltejs/kit';
import { FILES, isFileId } from '#lib/data/files.js';
import { loadFile, summarize } from '#lib/data/load.js';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => FILES.map((file) => ({ file }));

export const load: PageLoad = async ({ fetch, params }) => {
	if (!isFileId(params.file)) error(404, `No development file named ${params.file}.`);
	try {
		return { summary: summarize(params.file, await loadFile(fetch, params.file)) };
	} catch {
		error(404, `The file ${params.file} is not in static/data.`);
	}
};
