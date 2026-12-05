import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'
import base from '../playwright.config.ts'

// Runs only e2e/shots.spec.ts (`npm run shots`) to save screenshots of the main screens in shots/.
const root = fileURLToPath(new URL('..', import.meta.url))
const server = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'shots.spec.ts',
  testIgnore: [],
  // Run every screenshot on both screen sizes, ignoring the main suite's @wide/@both filters.
  projects: base.projects?.map(({ grep: _g, grepInvert: _gi, ...project }) => project),
  ...(server ? { webServer: { ...server, cwd: root } } : {}),
})
