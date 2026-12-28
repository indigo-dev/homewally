import { beforeEach, describe, expect, it } from 'vitest';
import { getCalendarProviders } from '../modules/calendarProviders';
import { getShoppingCatalogProviders } from '../modules/shoppingProviders';
import {
  allRecipes,
  applyDinners,
  collectMealPurchases,
  collectIngredientsForDays,
  createRecipeFork,
  defaultMealsSettings,
  defaultMealsState,
  dinnerSuggestions,
  expandMealEvents,
  ingredientEmojiFor,
  mealIngredientShoppingId,
  mealsSettingsStore,
  mealsStore,
  moveOrSwapMeal,
  planKey,
  pruneMealsMember,
  resolveMealIngredientShoppingId,
  upcomingMeals,
  updateMeal,
  withoutRecipe,
} from './meals';
import './shopping';
import { MEAL_CATEGORIES, MEAL_CATALOG_SEEDS, recipeCategoryOf, recipeTotalMin } from './mealsCatalog';
import { availableFiltersForCategory, DEFAULT_RECIPE_FILTER, filterRecipes } from '../meals/MealSlotPicker';
import { sanitizeMealsState } from './meals';

beforeEach(() => {
  mealsStore.set(defaultMealsState());
  mealsSettingsStore.set(defaultMealsSettings());
});

describe('meal planning', () => {
  it('preserves the dish, notes and cook across all uses when deleting a legacy favorite', () => {
    const meal = { recipeId: 'soup', notes: 'No pepper', cookMemberId: 'mia' };
    const state = sanitizeMealsState({
      recipes: [{ id: 'soup', name: 'Soup', favorite: true }],
      plan: { '2026-12-22:dinner': meal, '2026-12-24:lunch': meal },
    });
    expect(state.favoriteIds).toEqual(['soup']);
    expect(allRecipes({ ...state, favoriteIds: [] })[0].favorite).toBe(false);
    const next = withoutRecipe(state, 'soup');
    expect(next.favoriteIds).toEqual([]);
    expect(Object.values(next.plan)).toEqual(Array(2).fill({ customTitle: 'Soup', notes: 'No pepper', cookMemberId: 'mia' }));
  });

  it('only fills still-free evenings from today and does not undo subsequent edits', () => {
    const dates = [21, 22, 23, 24].map((day) => new Date(2026, 11, day));
    const suggestions = dinnerSuggestions(mealsStore.get(), dates, dates[1]);
    expect(suggestions.map((s) => s.date)).toEqual(dates.slice(1));
    const [first, second, third] = suggestions;
    const other = { customTitle: 'Pizza' };
    updateMeal(first.key, undefined, other);
    const result = applyDinners(suggestions, dates[1]);
    expect(result.count).toBe(2);
    expect(applyDinners(suggestions, dates[1]).count).toBe(0);
    expect(updateMeal(second.key, undefined, other)).toBe(false);
    expect(updateMeal(second.key, mealsStore.get().plan[second.key], other)).toBe(true);
    expect(result.undo()).toBe(false);
    expect(mealsStore.get().plan).toEqual({ [first.key]: other, [second.key]: other });
    expect(applyDinners([third], new Date(2026, 11, 25)).count).toBe(0);
  });

  it('uses the next seven days and keeps hidden breakfasts out of widgets and calendar', () => {
    const state = sanitizeMealsState({
      plan: {
        '2026-12-22:breakfast': { customTitle: 'Toast' },
        '2026-12-22:lunch': { customTitle: 'Soup' },
        '2026-12-22:dinner': { customTitle: 'Pizza' },
        '2026-12-28:lunch': { customTitle: 'Rice' },
        '2026-12-29:lunch': { customTitle: 'Pasta' },
      },
    });
    const settings = { showBreakfast: true, showInCalendar: true };
    const titles = (hour: number) => upcomingMeals(state, settings, new Date(2026, 11, 22, hour)).map((m) => m.title);
    expect(titles(9)[0]).toBe('Toast');
    expect(titles(10)[0]).toBe('Soup');
    expect(titles(15)).toEqual(['Pizza', 'Rice']);
    const range = { start: new Date(2026, 11, 22), end: new Date(2026, 11, 23) };
    settings.showBreakfast = false;
    expect(titles(9)[0]).toBe('Soup');
    expect(expandMealEvents(state, settings, range).map((e) => e.mealSlot)).toEqual(['lunch', 'dinner']);
    settings.showBreakfast = true;
    expect(expandMealEvents(state, settings, range)[0].mealSlot).toBe('breakfast');
  });

  it('groups recipe measures without interpreting them as pack counts', () => {
    const milk = { name: 'Milch', amount: '200 ml' };
    expect(collectMealPurchases([milk, milk], new Set([0]))).toMatchObject([
      { id: 'milk', count: 2, amounts: ['200 ml', '200 ml'], checked: false },
    ]);
    expect(collectMealPurchases([milk], new Set([0]))[0].checked).toBe(true);
  });
});

describe('meals repository & recipe forking', () => {
  it('provides a rich built-in starter catalog and forks recipes cleanly without mutating the original', () => {
    expect(MEAL_CATALOG_SEEDS.length).toBeGreaterThanOrEqual(20);
    const list = allRecipes(mealsStore.get(), 'de');
    const bolognese = list.find((r) => r.id === 'cat-bolognese')!;
    expect(bolognese).toBeTruthy();

    const fork = createRecipeFork(bolognese, 'Veggie');
    expect(fork.id).not.toBe(bolognese.id);
    expect(fork.builtIn).toBe(false);
    expect(fork.forkedFromId).toBe('cat-bolognese');
    expect(fork.forkedFromName).toBe(bolognese.name);
    expect(fork.name).toContain('Veggie');

    // Mutating fork ingredients does not affect original
    fork.ingredients.push({ name: 'Rote Linsen', amount: '200 g', cat: 'pantry' });
    expect(bolognese.ingredients.some((i) => i.name === 'Rote Linsen')).toBe(false);
    // Fork preserves cookMin and cooking steps cleanly
    expect(fork.cookMin).toBe(bolognese.cookMin);
    expect(fork.steps).toEqual(bolognese.steps);
    expect(fork.steps).not.toBe(bolognese.steps);
  });

  it('includes bilingual cooking steps and prep/cook times for every built-in recipe and sanitizes safely', () => {
    const de = allRecipes(defaultMealsState(), 'de');
    const en = allRecipes(defaultMealsState(), 'en');
    for (const list of [de, en]) {
      for (const r of list) {
        expect(r.prepMin).toBeGreaterThan(0);
        expect(typeof r.cookMin).toBe('number');
        expect(recipeTotalMin(r)).toBe(r.prepMin + (r.cookMin ?? 0));
        expect(r.steps?.length ?? 0).toBeGreaterThanOrEqual(3);
      }
    }
    const sanitized = sanitizeMealsState({
      recipes: [
        {
          id: 'r1',
          name: 'Test',
          prepMin: 10,
          cookMin: 20,
          servings: 2,
          tags: [],
          ingredients: [],
          steps: ['  Step 1  ', '', 'Step 2'],
        },
        { id: 'r-legacy', name: 'Legacy', prepMin: 15, servings: 4, tags: [], ingredients: [] },
      ],
      favoriteIds: [],
      plan: {},
    });
    expect(sanitized.recipes[0].cookMin).toBe(20);
    expect(sanitized.recipes[0].steps).toEqual(['Step 1', 'Step 2']);
    expect(sanitized.recipes[1].cookMin).toBeUndefined();
    expect(sanitized.recipes[1].steps).toBeUndefined();
  });

  it('assigns every built-in recipe to a category, infers legacy categories, and supports combined filters', () => {
    const list = allRecipes(defaultMealsState(), 'de');
    for (const r of list) {
      expect(MEAL_CATEGORIES).toContain(r.category);
    }
    expect(recipeCategoryOf({ tags: ['sweet'] })).toBe('sweet');
    expect(recipeCategoryOf({ tags: ['soup'] })).toBe('soup');
    expect(recipeCategoryOf({ tags: ['pasta'] })).toBe('pasta');
    expect(recipeCategoryOf({ tags: ['oven'] })).toBe('oven');
    expect(recipeCategoryOf({ tags: [] })).toBe('pan');
    expect(recipeCategoryOf({ category: 'quickCold', tags: ['pasta'] })).toBe('quickCold');

    const sanitized = sanitizeMealsState({
      recipes: [
        { id: 'c1', name: 'Wraps', category: 'quickCold', tags: [], ingredients: [] },
        { id: 'c2', name: 'InvalidCat', category: 'unknown-cat', tags: ['soup'], ingredients: [] },
      ],
      favoriteIds: [],
      plan: {},
    });
    expect(sanitized.recipes[0].category).toBe('quickCold');
    expect(sanitized.recipes[1].category).toBeUndefined();

    // Category + diet + quick filtering
    const quickPasta = filterRecipes(list, '', { ...DEFAULT_RECIPE_FILTER, category: 'pasta', quickOnly: true });
    expect(quickPasta.length).toBeGreaterThan(0);
    expect(quickPasta.every((r) => recipeCategoryOf(r) === 'pasta')).toBe(true);

    const veganSoups = filterRecipes(list, '', { ...DEFAULT_RECIPE_FILTER, category: 'soup', diet: 'vegan' });
    expect(veganSoups.length).toBeGreaterThan(0);
    expect(veganSoups.every((r) => recipeCategoryOf(r) === 'soup' && r.tags.includes('vegan'))).toBe(true);

    // Contextual filter availability per category (e.g. soup is all-veggie so veggie chip is omitted, vegan is kept)
    const soupAvail = availableFiltersForCategory(list, 'soup');
    expect(soupAvail.veggie).toBe(false);
    expect(soupAvail.vegan).toBe(true);
    const pastaAvail = availableFiltersForCategory(list, 'pasta');
    expect(pastaAvail.vegan).toBe(false);
    expect(pastaAvail.veggie).toBe(true);
  });
});

describe('meals shopping pantry auto-sync & weekly bundling', () => {
  it('exposes custom recipe ingredients via standardized ShoppingCatalogProvider', () => {
    mealsStore.set({
      recipes: [
        {
          id: 'r-custom',
          name: 'Miso Ramen',
          emoji: '🍜',
          color: '#f97316',
          prepMin: 25,
          servings: 2,
          tags: ['soup'],
          ingredients: [{ name: 'Misopaste', amount: '2 EL', cat: 'pantry' }],
        },
      ],
      favoriteIds: [],
      plan: {},
    });

    const provider = getShoppingCatalogProviders().find((p) => p.moduleId === 'meals');
    expect(provider).toBeDefined();
    const items = provider!.getItems();
    expect(items.some((i) => i.id === mealIngredientShoppingId('Misopaste') && i.name === 'Misopaste')).toBe(true);
  });

  it('deduplicates weekly ingredients across multiple planned meals', () => {
    mealsStore.set({
      recipes: [],
      favoriteIds: [],
      plan: {
        [planKey('2026-07-06', 'dinner')]: { recipeId: 'cat-bolognese' },
        [planKey('2026-07-07', 'dinner')]: { recipeId: 'cat-tomato-soup' },
      },
    });
    const list = collectIngredientsForDays(mealsStore.get(), ['2026-07-06', '2026-07-07'], ['dinner'], 'de');
    const passata = list.find((i) => i.name === 'Passierte Tomaten');
    expect(passata?.count).toBe(2);
  });

  it('reuses core Shopping items (e.g. Milch -> milk) and never stamps dish emojis like potato onto milk', () => {
    expect(resolveMealIngredientShoppingId('Milch')).toBe('milk');
    expect(resolveMealIngredientShoppingId('Kartoffeln')).toBe('potatoes');
    expect(ingredientEmojiFor('Hafermilch', 'dairy')).toBe('🥛');
    expect(ingredientEmojiFor('Unbekannte Zutat', 'produce')).toBe('🥦');

    mealsStore.set({
      recipes: [
        {
          id: 'r-gratin',
          name: 'Kartoffelgratin',
          emoji: '🥔',
          color: '#eab308',
          prepMin: 45,
          servings: 4,
          tags: [],
          ingredients: [
            { name: 'Milch', amount: '200 ml', cat: 'dairy' },
            { name: 'Muskatnuss', amount: '1 Prise', cat: 'pantry' },
          ],
        },
      ],
      favoriteIds: [],
      plan: {},
    });
    const provider = getShoppingCatalogProviders().find((p) => p.moduleId === 'meals')!;
    const items = provider.getItems();
    // Milch resolves to core 'milk', so no duplicate ext:meals:milch entry is created
    expect(items.some((i) => i.name === 'Milch')).toBe(false);
    // Custom ingredient Muskatnuss gets pantry icon (🍝), NOT the dish's potato emoji (🥔)
    const nutmeg = items.find((i) => i.name === 'Muskatnuss');
    expect(nutmeg?.emoji).toBe('🍝');
    expect(nutmeg?.emoji).not.toBe('🥔');
  });
});

describe('meals calendar expansion & member pruning', () => {
  it('expands planned meals into calendar events when enabled and prunes deleted cooks', () => {
    mealsStore.set({
      recipes: [],
      favoriteIds: [],
      plan: {
        [planKey('2026-07-08', 'dinner')]: { recipeId: 'cat-pizza', cookMemberId: 'm-cook' },
      },
    });

    expect(
      expandMealEvents(mealsStore.get(), defaultMealsSettings(), { start: new Date(2026, 6, 7), end: new Date(2026, 6, 10) }),
    ).toHaveLength(0);

    const events = expandMealEvents(
      mealsStore.get(),
      { showBreakfast: false, showInCalendar: true },
      { start: new Date(2026, 6, 7), end: new Date(2026, 6, 10) },
    );
    expect(events).toHaveLength(1);
    expect(events[0].memberIds).toEqual(['m-cook']);

    pruneMealsMember('m-cook');
    expect(mealsStore.get().plan[planKey('2026-07-08', 'dinner')].cookMemberId).toBeUndefined();
  });
});

it('invalidates the calendar snapshot when replacing a meal in an occupied slot', () => {
  mealsSettingsStore.set({ ...defaultMealsSettings(), showInCalendar: true });
  const provider = getCalendarProviders().find((p) => p.moduleId === 'meals')!;
  const setDinner = (title: string) => mealsStore.set((s) => ({ ...s, plan: { '2026-12-06:dinner': { customTitle: title } } }));
  setDinner('Pasta');
  const before = provider.getSnapshot();
  expect(provider.getSnapshot()).toBe(before);
  setDinner('Curry');
  expect(provider.getSnapshot()).not.toBe(before);
  expect(provider.expand({ start: new Date(2026, 11, 6), end: new Date(2026, 11, 7) })[0].title).toContain('Curry');
});

it('moves or swaps planned meals between slots with atomic undo', () => {
  const k1 = planKey('2026-07-06', 'dinner');
  const k2 = planKey('2026-07-07', 'dinner');
  const pasta = { recipeId: 'cat-bolognese', cookMemberId: 'm1', notes: 'Extra Parmesan' };
  const soup = { customTitle: 'Reste' };
  mealsStore.set({ recipes: [], favoriteIds: [], plan: { [k1]: pasta } });

  const moved = moveOrSwapMeal(k1, k2, pasta);
  expect(moved?.swapped).toBe(false);
  expect(mealsStore.get().plan[k1]).toBeUndefined();
  expect(mealsStore.get().plan[k2]).toEqual(pasta);
  expect(moved?.undo()).toBe(true);
  expect(mealsStore.get().plan[k1]).toEqual(pasta);
  expect(mealsStore.get().plan[k2]).toBeUndefined();

  mealsStore.set({ recipes: [], favoriteIds: [], plan: { [k1]: pasta, [k2]: soup } });
  const swapped = moveOrSwapMeal(k1, k2, pasta);
  expect(swapped?.swapped).toBe(true);
  expect(mealsStore.get().plan[k1]).toEqual(soup);
  expect(mealsStore.get().plan[k2]).toEqual(pasta);
  expect(swapped?.undo()).toBe(true);
  expect(mealsStore.get().plan[k1]).toEqual(pasta);
  expect(mealsStore.get().plan[k2]).toEqual(soup);
});
