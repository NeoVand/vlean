import { error } from '@sveltejs/kit';
import { isFileId } from '#lib/data/files.js';
import { loadFile, modelsOf } from '#lib/data/load.js';
import { foldDecls } from '#lib/derive/index.js';
import type { PageLoad } from './$types';

// The proof is read in the browser: the files are large (Vitali is 4 MB) and
// prerendering them would copy every derived row into the HTML.
export const ssr = false;

export const load: PageLoad = async ({ fetch, params, data: server }) => {
	if (!isFileId(params.file)) error(404, `No development file named ${params.file}.`);
	const data = await loadFile(fetch, params.file);
	const models = modelsOf(data);
	const index = models.findIndex((m) => m.decl.name === params.decl);
	if (index < 0) error(404, `No declaration ${params.decl} in ${params.file}.`);
	// neighbours as the file's page lists them: a declaration's parts (constructors, `ext_iff`) are not
	const tops = foldDecls(data.declarations).tops.map((d) => d.name);
	const at = tops.indexOf(params.decl);
	return {
		file: params.file,
		title: server.title,
		book: server.book,
		data,
		model: models[index],
		prev: at >= 0 ? (tops[at - 1] ?? null) : null,
		next: at >= 0 ? (tops[at + 1] ?? null) : null
	};
};
