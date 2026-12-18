import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { mealsStore } from '../lib/meals';
import { localFamilyShopping } from '../lib/familyShopping';
import { shopping, connectShopping } from '../lib/shopping';
import { setBuiltInMiniAppEnabled } from '../modules/miniAppsStore';
import { draftMeal, commitMeal, searchRecipes } from './liveMeals';
const request = { date: '2026-12-11', slot: 'dinner', recipeId: 'cat-lasagna', shopping: true, exclude: [] };
beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  mealsStore.restore({});
  shopping.restore({});
  setBuiltInMiniAppEnabled('shopping', true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('meal conversation', () => {
  it('changes the day and excludes tomatoes before committing both stores and undoing them', () => {
    expect(searchRecipes('vegetable lasagna')).toEqual(searchRecipes('Gemüse-Lasagne'));
    expect(searchRecipes('lasagne')).toContainEqual({ id: 'cat-lasagna', name: 'Gemüse-Lasagne' });
    draftMeal(request);
    const draft = draftMeal({ ...request, date: '2026-12-12', exclude: ['Tomaten'] });
    expect(draft.ingredients.map((i) => i.name)).toEqual(['Lasagneplatten', 'Zucchini', 'Reibekäse']);
    expect(mealsStore.get().plan).toEqual({});
    expect(shopping.get().list).toEqual([]);
    const undo = commitMeal(draft);
    expect(mealsStore.get().plan).toEqual({ '2026-12-12:dinner': { recipeId: 'cat-lasagna' } });
    expect(shopping.get().list).toHaveLength(3);
    undo();
    expect(mealsStore.get().plan).toEqual({});
    expect(shopping.get().list).toEqual([]);
  });
  it('rejects combined meal and shopping writes after switching, while meal-only planning works', () => {
    const draft = draftMeal(request);
    const family = localFamilyShopping({ role: 'editor', list: [] });
    const disconnect = connectShopping(family);
    try {
      expect(() => commitMeal(draft)).toThrow();
      expect(() => draftMeal(request)).toThrow();
      expect(mealsStore.get().plan).toEqual({});
      commitMeal(draftMeal({ ...request, shopping: false }));
      expect(mealsStore.get().plan[draft.key]).toEqual({ recipeId: request.recipeId });
      expect(family.get().list).toEqual([]);
      expect(shopping.get().list).toEqual([]);
    } finally {
      disconnect();
    }
  });
  it('rejects invalid dates, unknown recipes, unavailable shopping and stale drafts', () => {
    expect(() => draftMeal({ ...request, date: '2026-02-31' })).toThrow();
    expect(() => draftMeal({ ...request, recipeId: 'missing' })).toThrow();
    const draft = draftMeal(request);
    mealsStore.set((s) => ({ ...s, plan: { [draft.key]: { customTitle: 'Pizza' } } }));
    expect(() => commitMeal(draft)).toThrow();
    expect(draftMeal(request).replaces).toBe('Pizza');
    setBuiltInMiniAppEnabled('shopping', false);
    expect(() => draftMeal(request)).toThrow();
  });
  it('rolls back both stores if persistence fails', () => {
    const draft = draftMeal(request);
    const write = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((k, v) => {
      if (k === 'fc.shopping') throw Error('quota');
      write(k, v);
    });
    expect(() => commitMeal(draft)).toThrow();
    expect(shopping.get().list).toEqual([]);
    expect(mealsStore.get().plan).toEqual({});
  });
});
