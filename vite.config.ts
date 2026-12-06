import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { defineConfig } from 'vitest/config'

/**
 * The version the app shows in À propos, and that a problem report carries: the day of the commit it was built from,
 * and that commit's short name; without git, it is "dev".
 */
function version() {
  try {
    return execSync('git log -1 --format=%cs·%h', { encoding: 'utf8' }).trim().replace('·', ' · ')
  } catch {
    return 'dev'
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version()) },
  // road tiles, which the road distance worker's tests read as the site would serve them
  assetsInclude: ['**/*.bin.gz'],
  // the app's tests; the collector's own tests run with Node (see package.json)
  test: { include: ['src/**/*.test.ts'] },
})
