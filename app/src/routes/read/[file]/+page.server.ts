import { error } from '@sveltejs/kit';
import { codeSpans, namespacesOf, resolveName, type ConstantInfo } from '#lib/derive/index.js';
import { describeFile } from '#lib/data/catalog.js';
import { creditOf } from '#lib/data/credit.js';
import { loadFile, summarize } from '#lib/data/load.js';
import { UNLISTED_BENCHMARKS, isFileId } from '#lib/data/files.js';
import type { EntryGenerator, PageServerLoad } from './$types';

// the welcome page does not link the unlisted benchmarks: they are entries of their own
export const entries: EntryGenerator = () => UNLISTED_BENCHMARKS.map((file) => ({ file }));

// Summarised when the site is built, so the chapter page does not download the
// proof file; the prerender crawler finds every file through the welcome page.
export const load: PageServerLoad = async ({ fetch, params }) => {
	if (!isFileId(params.file)) error(404, `No development file named ${params.file}.`);
	let data;
	try {
		data = await loadFile(fetch, params.file);
	} catch {
		error(404, `The file ${params.file} is not in static/data.`);
	}
	const summary = summarize(params.file, data);

	// only the constants the authors' words name in code are sent, for their name cards
	const names: Record<string, ConstantInfo> = {};
	const known = (n: string) => n in data.constants;
	const collect = (text: string | null, namespaces: string[]) => {
		for (const code of text ? codeSpans(text) : []) {
			const full = resolveName(code, known, namespaces);
			if (full) names[full] = data.constants[full];
		}
	};
	collect(summary.moduleDoc, []);
	for (const d of summary.decls) {
		const ns = namespacesOf(d.name);
		collect(d.docstring, ns);
		for (const s of d.sections) collect(s, ns);
	}

	const info = await describeFile(fetch, params.file);
	return {
		summary,
		names,
		title: info.title,
		path: info.path ?? summary.path,
		book: info.book,
		// a gallery file says who wrote it and under what licence, as its header does (3e)
		credit: info.path && !info.book ? creditOf(data.source) : null
	};
};
