import { afterEach, expect, it, vi } from 'vitest';
import { isDemoPath, memoryStorage } from './publicDemo';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('matches only the demo entry under root or a project path', () => {
  for (const path of ['/demo/', '/homewally/demo', '/homewally/demo/index.html']) expect(isDemoPath(path)).toBe(true);
  for (const path of ['/', '/homewally/', '/homewally/demo-data/', '/homewally/demo/assets/main.js']) expect(isDemoPath(path)).toBe(false);
});

it.each([
  ['/homewally/', '?wapp=timer', undefined],
  ['/homewally/demo/', '?wapp=timer', 'timer'],
  ['/homewally/demo/', '?wapp=apps', undefined],
  ['/homewally/demo/', '?wapp=unknown', undefined],
])('resolves a store link only in the temporary demo at %s%s', async (pathname, search, expected) => {
  vi.resetModules();
  vi.stubGlobal('document', { querySelector: () => null });
  vi.stubGlobal('location', { pathname, search });
  expect((await import('./publicDemo')).demoWapp).toBe(expected);
});

it('keeps edits and reminders out of both browser stores and ignores other tabs and family changes', async () => {
  vi.resetModules();
  const local = memoryStorage(),
    session = memoryStorage();
  local.setItem('fc.shopping', '"private"');
  const listen = vi.fn();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  vi.stubGlobal('window', { addEventListener: listen });
  vi.stubGlobal('document', { querySelector: () => null });
  vi.stubGlobal('location', { pathname: '/homewally/demo/' });
  const { publicDemo, reminderStorage } = await import('./publicDemo');
  expect(publicDemo).toBe(true);
  const { persisted, storage, withStorageBatch } = await import('./persisted');
  const notify = vi.fn();
  const off = (await import('./familyChanges')).onFamilyChange(notify);
  const items = persisted('fc.shopping', (x) => String(x ?? 'empty'));
  expect(items.get()).toBe('empty');
  const unsubscribe = items.subscribe(() => {});
  items.set('changed');
  expect(items.get()).toBe('changed');
  withStorageBatch(() => items.set('batch'));
  expect(storage.read('fc.shopping')).toBe('batch');
  reminderStorage().setItem('seen', 'true');
  expect(session.length).toBe(0);
  expect(local.getItem('fc.shopping')).toBe('"private"');
  expect(listen).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
  unsubscribe();
  off();
  vi.resetModules();
  expect((await import('./publicDemo')).appStorage().length).toBe(0);
});

it('does not open a family shopping connection in the public demo', async () => {
  vi.resetModules();
  vi.stubGlobal('document', { querySelector: () => null });
  vi.stubGlobal('location', { pathname: '/homewally/demo/' });
  const { connectShopping, isFamilyShopping } = await import('./shopping');
  const { localFamilyShopping } = await import('./familyShopping');
  const adapter = localFamilyShopping({ role: 'admin', list: [] });
  const get = vi.spyOn(adapter, 'get');
  expect(() => connectShopping(adapter)).toThrow(/demo/);
  expect(get).not.toHaveBeenCalled();
  expect(isFamilyShopping()).toBe(false);
});
