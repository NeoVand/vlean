import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

/** Use the pre-installed Chromium when it is there; never download browsers. */
const chromium = '/opt/pw-browsers/chromium';

export default defineConfig({
	// Never reuse a running server: one started before the last build serves pages whose scripts
	// no longer exist, and the tests then fail (or pass) against stale code.
	webServer: {
		command: 'npm run build && npm run preview',
		port: 4173,
		reuseExistingServer: false
	},
	testMatch: '**/*.e2e.{ts,js}',
	use: {
		baseURL: 'http://localhost:4173',
		launchOptions: existsSync(chromium) ? { executablePath: chromium } : {}
	}
});
