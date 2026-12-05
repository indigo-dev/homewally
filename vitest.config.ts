import { defineConfig } from 'vitest/config';
import { wappsCatalog } from './scripts/wapps-catalog.mjs';

// The app runs on German devices; date tests rely on the Berlin wall clock (incl. DST switches).
process.env.TZ = 'Europe/Berlin';

export default defineConfig({
  plugins: [wappsCatalog(process.cwd())],
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.js', 'scripts/**/*.test.mjs'],
    setupFiles: ['src/test/setup.ts'],
    environment: 'node',
  },
});
