import { describe, expect, it } from 'vitest';
import { BUILTIN, clearList, norm, restoreList, shopping } from './shopping';

describe('shopping search', () => {
  it('ignores case, umlauts, ß and punctuation', () => {
    expect(norm('Äpfel')).toBe('apfel');
    expect(norm('Grieß-Brei')).toBe('griessbrei');
    expect(norm('  Müsli ')).toBe(norm('musli'));
  });

  it('finds built-in items by a sloppy query', () => {
    const q = norm('apfel');
    expect(BUILTIN.filter((i) => norm(i.name).includes(q)).map((i) => i.name)).toContain('Äpfel');
  });

  it('has unique ids in the built-in catalogue', () => {
    const ids = BUILTIN.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('clears the shopping list and restores it on undo without duplicating items', () => {
    const prev = [
      { itemId: 'milk', qty: 2, addedAt: 1 },
      { itemId: 'bread', qty: 1, addedAt: 2 },
    ];
    shopping.set((s) => ({ ...s, list: prev }));
    clearList();
    expect(shopping.get().list).toEqual([]);

    // simulate an item added before undo
    shopping.set((s) => ({ ...s, list: [{ itemId: 'milk', qty: 1, addedAt: 3 }] }));
    restoreList(prev);
    expect(shopping.get().list.map((e) => e.itemId)).toEqual(['milk', 'bread']);
    clearList();
  });
});
