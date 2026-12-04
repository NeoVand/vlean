import { error } from '@sveltejs/kit';
import { isFileId } from '#lib/data/files.js';
import { loadFile, modelsOf } from '#lib/data/load.js';
import type { PageLoad } from './$types';

// read in the browser, as the side-by-side page is
export const ssr = false;

export const load: PageLoad = async ({ fetch, params }) => {
	if (!isFileId(params.file)) error(404, `No file named ${params.file}.`);
	const data = await loadFile(fetch, params.file);
	return { file: params.file, models: modelsOf(data).filter((m) => m.rows.length > 0) };
};
