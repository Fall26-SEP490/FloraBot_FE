import { defineConfig } from '@playwright/test';

const testPort = process.env.TEST_PORT || process.env.PORT || '3010';
const baseURL = process.env.PLAYWRIGHT_TEST_BASE_URL || `http://127.0.0.1:${testPort}`;
const reuseExistingServer =
  process.env.REUSE_EXISTING_SERVER !== undefined
    ? process.env.REUSE_EXISTING_SERVER === 'true'
    : !process.env.CI && testPort === '3010';

const mockOrigin = 'http://127.0.0.1:9473';

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './test-results/public',
  // The live-API cases share one fixture server and reset its data before each test.
  workers: 1,
  fullyParallel: false,
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node tests/fixtures/landing-api-server.mjs',
      url: mockOrigin + '/health',
      reuseExistingServer: false,
    },
    {
      command:
        testPort === '3010'
          ? 'pnpm --filter @florabot/web start'
          : `pnpm --filter @florabot/web exec next start --hostname 127.0.0.1 --port ${testPort}`,
      url: baseURL,
      reuseExistingServer,
      env: {
        API_PROXY_TARGET: mockOrigin,
      },
    },
  ],
  reporter: [['list'], ['html', { open: 'never' }]],
});
