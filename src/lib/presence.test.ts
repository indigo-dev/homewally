import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';

async function load(stored: Record<string, unknown> = {}) {
  vi.stubGlobal('localStorage', fakeStorage());
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, JSON.stringify(value));
  vi.resetModules();
  const [own, words, bridge] = await Promise.all([
    import('./presence'),
    import('../modules/presence'),
    import('./familyDomainBridge'),
    import('../i18n').then((i18n) => i18n.setLanguage('de')),
  ]);
  return { ...own, ...words, myday: bridge.createDomainStoreAdapters().myday, flatshare: bridge.createDomainStoreAdapters().flatshare };
}
let s: Awaited<ReturnType<typeof load>>;

describe('presence', () => {
  beforeEach(async () => {
    s = await load();
  });

  it('never reads a missing status as being away', () => {
    expect([undefined, 'home', 'focus', 'guests', 'uni', 'away', 'school', 'friends'].map((x) => s.placeOf(x as never))).toEqual([
      null,
      'in',
      'in',
      'in',
      'out',
      'out',
      'out',
      'out',
    ]);
  });

  it('keeps the time somebody left while they say where they are', () => {
    s.setPresence('a', 'away', 1000);
    s.setPresence('a', 'school', 2000);
    expect(s.presenceStore.get()).toEqual({ a: { status: 'school', since: 1000 } });
    s.setPresence('a', 'home', 3000);
    expect(s.presenceStore.get().a).toEqual({ status: 'home', since: 3000 });
    s.setPresence('', 'home');
    s.setPresence('b', 'nowhere' as never);
    s.prunePresenceMember('a');
    expect(s.presenceStore.get()).toEqual({});
  });

  it('adopts what the flatshare board kept, once and without guessing a time', async () => {
    const board = { supplies: [], rules: [], notes: [], presence: { a: 'home', b: 'uni', c: 'nonsense' } };
    s = await load({ 'fc.flatshare': board });
    expect(s.presenceStore.get()).toEqual({ a: { status: 'home' }, b: { status: 'uni' } });
    s = await load({ 'fc.flatshare': board, 'fc.presence': {} });
    expect(s.presenceStore.get()).toEqual({});
  });

  it('syncs one record per person with "Mein Tag" and no longer with the board', () => {
    s.setPresence('a', 'home', 1000);
    expect(s.myday.read()).toEqual({ 'presence:a': { kind: 'presence', status: 'home', since: 1000 } });
    expect(Object.keys(s.flatshare.read())).toEqual([]);
    const heard = vi.fn();
    const off = s.myday.subscribe(heard);
    s.myday.apply({ 'presence:b': { kind: 'presence', status: 'work', since: 5 }, 'presence:c': { kind: 'presence', status: '?' } }, [
      'presence:a',
    ]);
    expect(s.presenceStore.get()).toEqual({ b: { status: 'work', since: 5 } });
    expect(heard).not.toHaveBeenCalled();
    s.setPresence('b', 'home', 9);
    expect(heard).toHaveBeenCalled();
    off();
  });

  it('says who is there without claiming more than people said', () => {
    const [a, b, c, d] = ['Anna', 'Ben', 'Cleo', 'Dana'].map((name) => ({ id: name[0], name }));
    const say = (members: { id: string; name: string }[], home: string, out: string) =>
      s.presenceSentence(
        members,
        Object.fromEntries([
          ...[...home].map((id) => [id, { status: 'home' as const }]),
          ...[...out].map((id) => [id, { status: 'away' as const }]),
        ]),
      );
    expect(say([a, b], '', '')).toBe('Wer ist zuhause? Einfach antippen.');
    expect(say([a, b], 'AB', '')).toBe('Alle da!');
    expect(say([a], 'A', '')).toBe('Anna ist da');
    expect(say([a, b], '', 'AB')).toBe('Keiner da, Licht ist aus');
    expect(say([a, b], '', 'A')).toBe('Niemand zuhause gemeldet');
    expect(say([a, b], 'A', 'B')).toBe('Nur Anna ist da');
    expect(say([a, b], 'A', '')).toBe('Anna ist da');
    expect(say([a, b, c], 'AB', 'C')).toBe('Anna und Ben sind da');
    expect(say([a, b, c, d], 'ABC', 'D')).toBe('Alle außer Dana sind da');
    expect(say([a, b, c, d], 'ABC', '')).toBe('3 sind da');
  });
});
