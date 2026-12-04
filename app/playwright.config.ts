import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

/** Use the pre-installed Chromium when it is there; never download browsers. */
const chromium = '/opt/pw-browsers/chromium';

export default defineConfig({
	webServer: { command: 'npm run build && npm run preview', port: 4173, reuseExistingServer: true },
	testMatch: '**/*.e2e.{ts,js}',
	use: {
		baseURL: 'http://localhost:4173',
		launchOptions: existsSync(chromium) ? { executablePath: chromium } : {}
	}
});
