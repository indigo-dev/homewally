import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { wappsCatalog } from './scripts/wapps-catalog.mjs';

export default defineConfig({
  base: './',
  plugins: [react(), wappsCatalog(process.cwd())],
});
