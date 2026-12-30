import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.ts';

// Needs the running Firebase emulators, so it is not part of `npm test`. Start it with `npm run test:family:domains`.
export default defineConfig(() => {
  const config = mergeConfig(base, defineConfig({ test: { testTimeout: 90000, hookTimeout: 60000 } }));
  // All files share one emulator database.
  config.test!.fileParallelism = false;
  config.test!.include = ['backends/firebase/*.sync-test.mjs'];
  return config;
});
