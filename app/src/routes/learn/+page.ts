import { loadLearn } from '#lib/data/learn.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => ({ index: await loadLearn(fetch) });
