import { defineConfig, devices } from '@playwright/test';

// E2E_PREVIEW=1 (CI, depois do `npm run build`) também roda os testes do build de produção
// contra `vite preview`: CSP de produção, service worker e chunks reais (TST-03).
const withPreview = !!process.env.E2E_PREVIEW;
const PREVIEW_URL = 'http://localhost:4173';
const PROD_SPEC = /prod-build\.spec\.ts$/;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop-chromium',
      testIgnore: PROD_SPEC,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      testIgnore: PROD_SPEC,
      use: { ...devices['Pixel 5'] },
    },
    ...(withPreview
      ? [{ name: 'prod-preview', testMatch: PROD_SPEC, use: { ...devices['Desktop Chrome'], baseURL: PREVIEW_URL } }]
      : []),
  ],
  webServer: [
    {
      command: 'npm run dev -- --mode e2e',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
    ...(withPreview
      ? [{ command: 'npx vite preview --port 4173 --strictPort', url: PREVIEW_URL, reuseExistingServer: !process.env.CI }]
      : []),
  ],
});
