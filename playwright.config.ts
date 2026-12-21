import { defineConfig, devices } from '@playwright/test';

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://postgres@localhost:55432/health_test';
const externalBaseUrl = process.env.E2E_BASE_URL;
const testApiPort = 3100;
const testWebPort = 5273;
const localBaseUrl = `http://127.0.0.1:${testWebPort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: {
    baseURL: externalBaseUrl ?? localBaseUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.CI ? {} : { channel: 'chrome' }),
      },
    },
  ],
  ...(externalBaseUrl
    ? {}
    : {
        webServer: [
          {
            command: 'npm run serve -w @health/api',
            url: `http://127.0.0.1:${testApiPort}/api/v1/health`,
            reuseExistingServer: false,
            timeout: 120_000,
            env: {
              ...process.env,
              DATABASE_URL: databaseUrl,
              PORT: String(testApiPort),
              NODE_ENV: 'test',
              ENABLE_MOCK_PAY: 'true',
              CORS_ORIGIN: `${localBaseUrl},http://localhost:${testWebPort}`,
              ADMIN_EMAIL: process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local',
              ADMIN_PASSWORD:
                process.env.E2E_ADMIN_PASSWORD ?? 'e2e-admin-password-2026',
            },
          },
          {
            command: `npm run dev -w @health/web -- --port ${testWebPort} --bypass-lock`,
            url: localBaseUrl,
            reuseExistingServer: false,
            timeout: 120_000,
            env: {
              ...process.env,
              VITE_PORT: String(testWebPort),
              VITE_API_TARGET: `http://127.0.0.1:${testApiPort}`,
            },
          },
        ],
      }),
});
