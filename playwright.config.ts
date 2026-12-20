import { defineConfig, devices } from '@playwright/test';

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://postgres@localhost:55432/health_test';
const externalBaseUrl = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [['list']],
  use: {
    baseURL: externalBaseUrl ?? 'http://127.0.0.1:5173',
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
            url: 'http://127.0.0.1:3000/api/v1/health',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
            env: {
              ...process.env,
              DATABASE_URL: databaseUrl,
              NODE_ENV: 'test',
              ENABLE_MOCK_PAY: 'true',
              CORS_ORIGIN: 'http://127.0.0.1:5173,http://localhost:5173',
              ADMIN_EMAIL: process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local',
              ADMIN_PASSWORD:
                process.env.E2E_ADMIN_PASSWORD ?? 'e2e-admin-password-2026',
            },
          },
          {
            command: 'npm run dev -w @health/web',
            url: 'http://127.0.0.1:5173',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
          },
        ],
      }),
});
