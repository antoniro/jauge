import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // the app's tests; the collector's own tests run with Node (see package.json)
  test: { include: ['src/**/*.test.ts'] },
})
