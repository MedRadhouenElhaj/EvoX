import { defineConfig, devices } from '@playwright/test'
const gpu = { channel: 'chrome', launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } }
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  // Each page renders 3D; more than this starves the GPU and makes timings unreliable.
  workers: 3,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5199', ...gpu },
  webServer: { command: 'npm run dev -- --port 5199 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5199', reuseExistingServer: true },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 760 } }, testIgnore: /touch/ },
    { name: 'touch', use: { ...devices['iPhone 14 landscape'], defaultBrowserType: 'chromium', ...gpu }, testMatch: /touch/ },
  ],
})
