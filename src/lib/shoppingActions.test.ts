import catalog from './familyCatalog.json';
import { localFamilyShopping } from './familyShopping';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setBuiltInMiniAppEnabled } from '../modules/miniAppsStore';
import { addToShoppingSink, removeFromShoppingSink, isItemOnShoppingSink } from '../modules/shoppingProviders';
import { applyCommand, shoppingForCommand } from '../voice/apply';
import { parseCommand } from '../voice/command';
import { onFamilyChange } from './familyChanges';
import { BUILTIN, connectShopping, subscribeShopping, shopping, shoppingActions as shop, currentShopping } from './shopping';
import { playSound } from './sounds';

vi.mock('./sounds', () => ({ playSound: vi.fn() }));

const change = vi.fn();
let off: () => void;
beforeEach(() => {
  shopping.restore({});
  setBuiltInMiniAppEnabled('shopping', true);
  vi.clearAllMocks();
  off = onFamilyChange(change);
});
afterEach(() => {
  off();
  vi.restoreAllMocks();
});

function voice(input: Record<string, unknown>) {
  return applyCommand(parseCommand(input), { ...shoppingForCommand(), todos: [], members: [], upsertTodo: vi.fn(), removeTodo: vi.fn() });
}

describe('shared local shopping actions', () => {
  it('writes one final quantity per item across the pantry, voice and Wapp sink', () => {
    const seen: number[] = [];
    const unsubscribe = shopping.subscribe(() => seen.push(currentShopping().list[0].qty));
    try {
      expect(addToShoppingSink('milk', 4)).toBe(true);
      shop.add('milk');
      const result = voice({ addShopping: [{ name: 'Milch', qty: 3 }] });
      expect(seen).toEqual([4, 5, 8]);
      expect(result.lines[0].text).toContain('8');
      result.undo!();
      expect(seen).toEqual([4, 5, 8, 5]);
      expect(change.mock.calls).toEqual(Array.from({ length: 4 }, () => [{ source: 'local', domains: ['shopping'] }]));
      expect(playSound).toHaveBeenCalledTimes(2);
      expect(JSON.parse(localStorage.getItem('fc.shopping')!).list).toEqual(currentShopping().list);
    } finally {
      unsubscribe();
    }
  });

  it('creates a custom voice item and its requested quantity together, with one undo', () => {
    const result = voice({ addShopping: [{ name: 'Sommerlimonade', qty: 3, category: 'drinks' }] });
    const { list, custom } = currentShopping();
    expect(custom).toHaveLength(1);
    expect(list[0]).toMatchObject({ itemId: custom[0].id, qty: 3 });
    expect(change).toHaveBeenCalledOnce();
    result.undo!();
    expect(currentShopping()).toMatchObject({ list: [], custom: [], bought: {} });
    expect(change).toHaveBeenCalledTimes(2);
  });

  it('rejects delayed checks after a quantity change or replacement and preserves new additions on undo', () => {
    shop.add('bread');
    const first = currentShopping().list[0];
    shop.setQty('bread', 2);
    expect(shop.check('bread', first)).toBe(false);
    const updated = currentShopping().list[0];
    expect(shop.check('bread', updated)).toBe(true);
    expect(currentShopping().bought.bread).toBe(1);
    expect(shop.check('bread', updated)).toBe(false);
    shop.restore(updated);
    expect(currentShopping().bought.bread).toBeUndefined();
    shop.setQty('bread', 0);
    shop.add('bread');
    expect(shop.check('bread', updated)).toBe(false);
    shop.restore(updated);
    expect(currentShopping().list.map((e) => e.qty)).toEqual([1]);
    expect(playSound).toHaveBeenCalledTimes(3);
  });

  it('handles voice clear, add and undo in reverse order without counting purchases', () => {
    shop.add('milk', 2);
    shop.add('bread');
    const original = currentShopping().list;
    const result = voice({ clearShopping: true, addShopping: [{ name: 'Milch', qty: 3 }] });
    expect(currentShopping().list.map((e) => e.qty)).toEqual([3]);
    result.undo!();
    expect(currentShopping().list).toEqual(original);
    expect(currentShopping().bought).toEqual({});
  });

  it('retains unavailable catalog entries during a voice clear and preserves newer quantities on undo', () => {
    const missing = { itemId: 'ext:flatshare:unavailable', qty: 1, addedAt: 1 };
    shopping.restore({ list: [missing] });
    shop.add('milk', 2);
    const result = voice({ clearShopping: true });
    expect(currentShopping().list).toEqual([missing]);
    expect(result.speech).toEqual(['1 Artikel entfernt']);
    shop.add('milk', 3);
    result.undo!();
    expect(currentShopping().list.map((entry) => entry.qty)).toEqual([1, 3]);
  });

  it('limits clear to the confirmed rows and refuses a stale quantity', () => {
    shop.add('milk');
    const confirmed = currentShopping().list;
    shop.add('bread');
    expect(shop.clearList(confirmed)).toBe(true);
    expect(currentShopping().list.map((entry) => entry.itemId)).toEqual(['bread']);
    const stale = currentShopping().list;
    shop.add('bread');
    expect(shop.clearList(stale)).toBe(false);
    expect(currentShopping().list[0].qty).toBe(2);
  });

  it('keeps Wapp quantities and removals separate from purchase history and honors disabled shopping', () => {
    const id = 'ext:prepping:flour';
    expect(addToShoppingSink(id, 120)).toBe(true);
    expect(isItemOnShoppingSink(id)).toBe(true);
    expect(currentShopping().list[0].qty).toBe(120);
    shop.add(id);
    expect(currentShopping().list[0].qty).toBe(120);
    expect(removeFromShoppingSink(id)).toBe(true);
    expect(currentShopping()).toMatchObject({ list: [], bought: {} });
    setBuiltInMiniAppEnabled('shopping', false);
    expect(addToShoppingSink('milk')).toBe(false);
    expect(currentShopping().list).toEqual([]);
  });

  it('avoids writes for invalid and unchanged quantities, duplicate restores and empty clears', () => {
    shop.clearList();
    shop.restoreList([]);
    shop.setQty('apples', 1);
    for (const qty of [NaN, Infinity, -1, 0, 1.3]) expect(addToShoppingSink('milk', qty)).toBe(false);
    expect(addToShoppingSink('')).toBe(false);
    expect(change).not.toHaveBeenCalled();
    shop.add('apples', 99);
    shop.add('apples');
    shop.setQty('apples', NaN);
    const entry = currentShopping().list[0];
    shop.restoreList([entry]);
    expect(change).toHaveBeenCalledOnce();
    shop.clearList();
    shop.restoreList([entry, entry]);
    expect(currentShopping().list).toEqual([entry]);
  });

  it('keeps pantry hiding, personal catalog deletion and re-enabling local', () => {
    const milk = BUILTIN.find((item) => item.id === 'milk')!;
    shop.add(milk.id);
    shop.removeItem(milk);
    expect(currentShopping()).toMatchObject({ list: [], hidden: ['milk'] });
    shop.unhideAll();
    const item = shop.createAndAdd('Cola', '🥤', 'drinks')!;
    shop.removeItem(item);
    expect(currentShopping()).toEqual({ list: [], custom: [], hidden: [], bought: {} });
  });
});

describe('local family shopping mode', () => {
  const milk = { itemId: 'milk', qty: 2, addedAt: 1 };
  const bread = { itemId: 'bread', qty: 1, addedAt: 2 };
  let off: () => void;
  function start(role: 'reader' | 'editor' | 'admin' = 'editor') {
    const adapter = localFamilyShopping({ role, list: [milk] });
    off = connectShopping(adapter);
    return adapter;
  }
  afterEach(() => off?.());

  it('keeps the complete shared catalog and creates labelled family rows only on explicit request', () => {
    expect([...catalog].sort()).toEqual(BUILTIN.map((i) => i.id).sort());
    expect(shop.addFamilyProduct('Müsli')).toBe(false);
    start();
    for (const invalid of [' ', 'x'.repeat(81), 'a\nb']) expect(shop.addFamilyProduct(invalid)).toBe(false);
    expect(shop.addFamilyProduct(' Müsli ')).toBe(true);
    const item = currentShopping().list.find((e) => e.label === 'Müsli')!;
    expect(item.itemId).toMatch(/^f-[0-9a-f]{32}$/);
    expect(currentShopping().custom[0].name).toBe('Müsli');
    expect(shop.check(item.itemId, item)).toBe(true);
    expect(currentShopping().custom).toEqual([]);
  });
  it('selects only the family snapshot and returns to the identical private list', () => {
    shop.createAndAdd('Private', 'P', 'other');
    shop.add('bread');
    shop.check('bread');
    shop.removeItem(BUILTIN.find((i) => i.id === 'milk')!);
    addToShoppingSink('ext:prep', 130);
    const original = shopping.get();
    const raw = localStorage.getItem('fc.shopping');
    change.mockClear();
    const adapter = start();
    expect(currentShopping()).toEqual({ list: [milk], custom: [], bought: {}, hidden: [] });
    expect(addToShoppingSink('milk', 2)).toBe(true);
    shop.add('milk');
    const result = voice({ addShopping: [{ name: 'Milch', qty: 3 }] });
    expect(adapter.get().list[0].qty).toBe(8);
    result.undo!();
    expect(adapter.get().list[0].qty).toBe(5);
    expect(shop.check('milk', currentShopping().list[0])).toBe(true);
    expect(adapter.get().list).toEqual([]);
    expect(change).not.toHaveBeenCalled();
    off();
    expect(currentShopping()).toBe(original);
    expect(localStorage.getItem('fc.shopping')).toBe(raw);
  });
  it('propagates remote changes and ignores old connections and stale animation callbacks', () => {
    const seen = vi.fn();
    const unsubscribe = subscribeShopping(seen);
    try {
      const a = start();
      const disconnect = off;
      const stale = shop;
      const first = currentShopping().list[0];
      a.receive({ role: 'editor', list: [{ ...milk, qty: 4 }] });
      expect(shoppingForCommand().list[0].qty).toBe(4);
      expect(shop.check('milk', first)).toBe(false);
      const b = start();
      disconnect();
      a.receive({ role: 'editor', list: [] });
      expect(stale.clearList()).toBe(false);
      expect(seen).toHaveBeenCalledTimes(3);
      expect(currentShopping().list).toBe(b.get().list);
      expect(playSound).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
  it('blocks all writes after downgrade and invalidates undo across role changes', () => {
    const a = start('admin');
    const result = voice({ addShopping: [{ name: 'Milch', qty: 1 }] });
    a.receive({ role: 'reader', list: [milk, bread] });
    const reader = shop;
    expect(isItemOnShoppingSink('milk')).toBe(true);
    expect(addToShoppingSink('milk')).toBe(false);
    expect(removeFromShoppingSink('milk')).toBe(false);
    expect(shop.add('apples')).toBe(false);
    expect(shop.check('milk')).toBe(false);
    expect(shop.setQty('milk', 0)).toBe(false);
    expect(shop.restore({ ...bread, itemId: 'apples' })).toBe(false);
    expect(shop.restoreList([bread])).toBe(false);
    expect(shop.clearList()).toBe(false);
    expect(shop.removeItem(BUILTIN[0])).toBe(false);
    expect(shop.unhideAll()).toBe(false);
    expect(shop.createAndAdd('Test', 'x', 'other')).toBeUndefined();
    const denied = voice({ clearShopping: true, addShopping: [{ name: 'Milch', qty: 1 }], checkShopping: ['Milch'] });
    expect(denied.undo).toBeUndefined();
    expect(denied.speech).toHaveLength(1);
    expect(a.commit(a.get(), [])).toBe(false);
    expect(a.get().list).toEqual([milk, bread]);
    a.receive({ role: 'editor', list: [bread] });
    result.undo!();
    expect(reader.add('milk')).toBe(false);
    expect(a.get().list).toEqual([bread]);
    expect(shop.add('milk')).toBe(true);
  });
  it('refuses oversized quantities and unsupported products without partial copies', () => {
    const a = start();
    expect(shop.add('milk', 98)).toBe(false);
    expect(addToShoppingSink('milk', 100)).toBe(false);
    expect(shop.setQty('milk', 100)).toBe(false);
    expect(addToShoppingSink('ext:prepping:flour')).toBe(false);
    expect(shop.restoreList([bread, { ...milk, itemId: 'apples', demo: true }])).toBe(false);
    expect(shop.createAndAdd('Private', 'P', 'other')).toBeUndefined();
    expect(a.get().list).toEqual([milk]);
    expect(shop.add('milk', 97)).toBe(true);
    expect(a.get().list[0].qty).toBe(99);
    expect(() => a.receive({ role: 'editor', list: [milk, milk] })).toThrow();
    expect(() => a.receive({ role: 'editor', list: [{ ...bread, qty: 0 }] })).toThrow();
  });
  it('does not confirm or fall back on a failed commit', () => {
    const a = start();
    const before = a.get();
    vi.spyOn(a, 'commit').mockImplementation(() => {
      throw Error('Storage full');
    });
    expect(addToShoppingSink('milk')).toBe(false);
    expect(shop.check('milk')).toBe(false);
    const result = voice({ clearShopping: true, addShopping: [{ name: 'Milch', qty: 2 }] });
    expect(result.undo).toBeUndefined();
    expect(result.speech).toHaveLength(1);
    expect(a.get()).toBe(before);
    expect(shopping.get().list).toEqual([]);
    expect(playSound).not.toHaveBeenCalled();
  });
  it('keeps a newer family quantity when undoing a voice addition', () => {
    const a = start();
    const result = voice({ addShopping: [{ name: 'Milch', qty: 1 }] });
    expect(a.get().list[0].qty).toBe(3);
    a.receive({ role: 'editor', list: [{ ...milk, qty: 5 }] });
    result.undo!();
    expect(a.get().list[0].qty).toBe(5);
  });
  it('isolates private maintenance and stale undos in both directions', () => {
    const privateUndo = voice({ addShopping: [{ name: 'Milch', qty: 1 }] }).undo!;
    const a = start();
    privateUndo();
    expect(a.get().list).toEqual([milk]);
    const undo = voice({ clearShopping: true }).undo!;
    shopping.restore({ list: [bread] });
    expect(currentShopping().list).toEqual([]);
    off();
    undo();
    expect(currentShopping().list).toEqual([bread]);
  });
});
