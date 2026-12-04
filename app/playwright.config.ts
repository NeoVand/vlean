import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

/** Use the pre-installed Chromium when it is there; never download browsers. */
const chromium = '/opt/pw-browsers/chromium';

/** The preview port. A second checkout running its own tests at the same time sets another one. */
const port = Number(process.env.VLEAN_E2E_PORT ?? 4173);

export default defineConfig({
	// Never reuse a running server: one started before the last build serves pages whose scripts
	// no longer exist, and the tests then fail (or pass) against stale code.
	webServer: {
		command: `npm run build && npm run preview -- --port ${port} --strictPort`,
		port,
		reuseExistingServer: false
	},
	testMatch: '**/*.e2e.{ts,js}',
	use: {
		baseURL: `http://localhost:${port}`,
		launchOptions: existsSync(chromium) ? { executablePath: chromium } : {}
	}
});
