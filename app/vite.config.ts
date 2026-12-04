import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

// Where the site is served from. Empty at the root of a host (the default, and what the
// tests use); "/vlean" when it is published as a project's pages under a path.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// 404.html: an address that was not built as a page of its own still opens the reader,
			// which then says what is missing in its own words.
			adapter: adapter({ fallback: '404.html' }),
			paths: { base },
			prerender: {
				// the side-by-side pages are drawn in the browser, so their anchors (`#decl-…`) exist only there
				handleMissingId: ({ path, id, message }) => {
					if (path.startsWith(`${base}/side/`) && id.startsWith('decl-')) return;
					throw new Error(message);
				}
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
