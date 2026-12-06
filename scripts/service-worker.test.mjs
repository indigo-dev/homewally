import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

it('removes only obsolete caches owned by the active registration', async () => {
  const scope = 'https://example.test/one/';
  const prefix = 'family-calendar:' + encodeURIComponent(scope) + ':';
  const names = [
    prefix + 'old',
    prefix + '__BUILD_ID__',
    'family-calendar:' + encodeURIComponent('https://example.test/two/') + ':old',
    'offline',
  ];
  const caches = { keys: async () => names, delete: vi.fn() };
  const listeners = new Map();
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: { registration: { scope }, clients: { claim: vi.fn() }, addEventListener: (type, fn) => listeners.set(type, fn) },
    caches,
  });
  let done;
  listeners.get('activate')({
    waitUntil(task) {
      done = task;
    },
  });
  await done;
  expect(caches.delete.mock.calls).toEqual([[prefix + 'old']]);
});
