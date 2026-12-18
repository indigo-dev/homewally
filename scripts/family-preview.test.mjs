import { spawnSync } from 'node:child_process';
import { it, expect } from 'vitest';

const run = (...args) => spawnSync(process.execPath, ['backends/firebase/preview.mjs', ...args], { encoding: 'utf8', timeout: 5000 });

it('previews the family list by default with no demo quantity', () => {
  const result = run();
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('Geplante Änderungen · 0');
  expect(result.stdout).toMatch(/Brot\s+–\s+2\s+2/);
  expect(result.stdout).toMatch(/Milch\s+2\s+1\s+1/);
});

it('shows only explicit quantity changes in English and rejects unsupported options', () => {
  const result = run('--lang', 'en', '--milk', 'sum', '--apples', 'personal');
  expect(result.status).toBe(0);
  expect(result.stdout).toMatch(/Milk\s+2\s+1\s+3/);
  expect(result.stdout).toMatch(/Apples\s+3\s+–\s+3/);
  expect(result.stdout).toContain('Planned changes · 2');
  expect(run('--milk', 'invalid').status).toBe(1);
});
