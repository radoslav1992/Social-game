import { defineConfig } from '@playwright/test';
import { PORT, PORTAL_PORT, PORTAL_SITE, SITE } from './tests/state.js';

const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests',
  outputDir: '.wrangler/test-results',
  fullyParallel: true,
  workers: CI ? 2 : 3,
  // Drawing 3D without a graphics card is slow, so tests get plenty of time and one more try on GitHub.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? [['github'], ['list'], ['html', { outputFolder: '.wrangler/test-report', open: 'never' }]] : 'list',
  use: {
    baseURL: SITE,
    viewport: { width: 640, height: 420 },
    actionTimeout: 20_000,
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: [
    { command: `node tests/serve.js ${PORT}`, url: `${SITE}/api/me`, timeout: 90_000 },
    { command: `node node_modules/vite/bin/vite.js --config tests/vite.crazygames.config.js --port ${PORTAL_PORT} --strictPort`, url: PORTAL_SITE, timeout: 90_000 },
  ],
});
