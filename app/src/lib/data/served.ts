import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

/**
 * The address a file of `static/` is fetched from. The site may be published under a path
 * (`/vlean` on a project's pages); the paths in `files.ts` are written from the site's root.
 */
export function served(path: string): string {
	return asset(path.replace(/^\//u, '') as AssetPath);
}
