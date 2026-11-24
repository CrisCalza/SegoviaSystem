import { defineConfig, devices } from '@playwright/test';

/** Set E2E_BASE_URL (e.g. http://localhost:5173 with `pnpm dev`) to test a running server, like /diseno. */
const externalUrl = process.env.E2E_BASE_URL;

/**
 * Real-browser checks in Chromium. Run with `pnpm e2e` from the repo root.
 * Not part of `pnpm test` nor CI: it needs a local browser
 * (`pnpm --filter web exec playwright install chromium`).
 * It builds the app and serves it with `vite preview` in mock mode.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: externalUrl ?? 'http://localhost:4173',
    locale: 'es-SV',
    // A device far from El Salvador on purpose: "today" must still be computed in America/El_Salvador.
    timezoneId: 'Asia/Tokyo',
  },
  webServer: externalUrl
    ? undefined
    : {
        command: 'pnpm build && pnpm preview --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
