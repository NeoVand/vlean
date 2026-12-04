import { error } from '@sveltejs/kit';
import { loadLearn } from '#lib/data/learn.js';
import { loadFile, modelsOf } from '#lib/data/load.js';
import { LEARN_PREFIX } from '#lib/data/files.js';
import type { PageLoad } from './$types';

export const ssr = false;

export const load: PageLoad = async ({ fetch, params }) => {
	const index = await loadLearn(fetch);
	const at = index.chapters.findIndex((c) => c.slug === params.chapter);
	if (at < 0) error(404, `No chapter named ${params.chapter}.`);
	const file = `${LEARN_PREFIX}${params.chapter}`;
	const data = await loadFile(fetch, file);
	return { index, at, file, data, models: modelsOf(data) };
};
