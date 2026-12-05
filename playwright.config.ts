import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

// Browser tests of the app's main flows, on fixed data (e2e/support.ts replaces the network).
// They run in the Chrome installed on the machine: no browser download needed.
const PORT = 4317
// On CI, `npm run build` has already built dist/; serve it directly instead of building a second time.
const reuseDist = Boolean(process.env.CI && existsSync('dist/index.html'))
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'shots.spec.ts',
  fullyParallel: true,
  // Cap local workers so software WebGL maps don't thrash the CPU; on CI, Playwright defaults to 50% of cores.
  workers: process.env.CI ? undefined : 4,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    locale: 'fr-CA',
    timezoneId: 'America/Toronto',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    // A step that waits for something that never comes fails on its own, under its name, instead of using up
    // the whole test timeout without saying where it was stuck.
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    // on CI, what happened up to a failure is kept, to be read with `npx playwright show-trace`
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  webServer: {
    command: reuseDist
      ? `npx vite preview --outDir dist --port ${PORT} --strictPort`
      : `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'phone',
      // Every behaviour test runs on phone unless tagged @wide.
      grepInvert: /@wide/,
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    },
    {
      name: 'wide',
      // Only wide-specific tests (@wide) and core cross-layout flows (@both) run at desktop width.
      grep: /@wide|@both/,
      use: { viewport: { width: 1440, height: 860 } },
    },
  ],
})
