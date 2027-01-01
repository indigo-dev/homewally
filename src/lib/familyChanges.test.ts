import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { onFamilyChange } from './familyChanges';
import { persisted, withStorageBatch } from './persisted';

const listener = vi.fn();
let unsubscribe: () => void;
beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  listener.mockClear();
  unsubscribe = onFamilyChange(listener);
});
afterEach(() => {
  unsubscribe();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('family data change boundary', () => {
  it('reports only a domain after a successful edit, without data or persisted metadata', () => {
    const todos = persisted('fc.pinboard', String);
    todos.set('private');
    todos.reload();
    todos.set('private');
    expect(listener.mock.calls).toEqual([[{ source: 'local', domains: ['pinboard'] }]]);
    expect(localStorage.length).toBe(1);
    unsubscribe();
    todos.set('another');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('excludes settings, credentials, sensitive data and unknown stores by default', () => {
    for (const key of [
      'fc.config.v1',
      'fc.dashboard',
      'fc.batteryHistory',
      'fc.pinboard.settings',
      'fc.voice',
      'fc.departuresSecrets',
      'fc.cycle',
      'fc.cycle.pins',
      'fc.health.pins',
      'fc.meds',
      'fc.finance',
      'fc.unknown',
    ])
      persisted(key, String).set('private');
    expect(listener).not.toHaveBeenCalled();
  });

  it('coalesces restored domains after the full batch succeeds', () => {
    const events = persisted('fc.localEvents', String);
    withStorageBatch(() => {
      events.restore('a');
      events.restore('b');
      persisted('fc.shopping', String).restore('c');
      expect(listener).not.toHaveBeenCalled();
    }, 'restore');
    expect(listener.mock.calls).toEqual([[{ source: 'restore', domains: ['shopping', 'localEvents'] }]]);
    expect(localStorage.getItem('fc.localEvents')).toBe('"b"');
  });

  it('ignores unsaved edits and rolled back imports', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const shopping = persisted('fc.shopping', String);
    shopping.set('memory');
    expect(() => withStorageBatch(() => shopping.restore('failed'), 'restore')).toThrow('quota');
    expect(shopping.get()).toBe('memory');
    expect(listener).not.toHaveBeenCalled();
  });

  it('isolates observer failures from the store and its UI subscribers', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    listener.mockImplementationOnce(() => {
      throw new Error('observer');
    });
    const todos = persisted('fc.pinboard', String);
    const render = vi.fn();
    todos.subscribe(render);
    todos.set('saved');
    expect(render).toHaveBeenCalledOnce();
    expect(localStorage.getItem('fc.pinboard')).toBe('"saved"');
  });
});
