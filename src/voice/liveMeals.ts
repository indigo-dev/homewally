import { allRecipes, ALL_MEAL_SLOTS, findRecipe, mealsStore, planKey, resolveMealIngredientShoppingId, type MealSlot } from '../lib/meals';
import { LANGUAGES } from '../i18n';
import { norm, currentShopping, isFamilyShopping } from '../lib/shopping';
import { withStorageBatch } from '../lib/persisted';
import { addToShoppingSink, isShoppingSinkAvailable, isItemOnShoppingSink, removeFromShoppingSink } from '../modules/shoppingProviders';
export function searchRecipes(query: string) {
  const state = mealsStore.get();
  const search = norm(query);
  const matches = new Set(
    LANGUAGES.flatMap(({ id }) =>
      allRecipes(state, id)
        .filter((r) => norm(r.name).includes(search))
        .map((r) => r.id),
    ),
  );
  return allRecipes(state)
    .filter((r) => matches.has(r.id))
    .slice(0, 20)
    .map(({ id, name }) => ({ id, name }));
}
export function draftMeal(args: Record<string, unknown>) {
  const { date, recipeId, slot, exclude } = args;
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    !ALL_MEAL_SLOTS.includes(slot as MealSlot) ||
    typeof recipeId !== 'string' ||
    typeof args.shopping !== 'boolean' ||
    !Array.isArray(exclude) ||
    !exclude.every((x) => typeof x === 'string')
  )
    throw Error('Invalid meal');
  const state = mealsStore.get();
  const recipe = findRecipe(state, recipeId);
  if (!recipe || (args.shopping && (isFamilyShopping() || !isShoppingSinkAvailable()))) throw Error('Unavailable');
  const key = planKey(date, slot as MealSlot);
  const previous = state.plan[key];
  const excluded = new Set(exclude.map(resolveMealIngredientShoppingId));
  const ingredients = args.shopping
    ? recipe.ingredients.filter(
        (i) =>
          !excluded.has(resolveMealIngredientShoppingId(i.name)) &&
          !exclude.some((x) => norm(x).length > 2 && norm(i.name).includes(norm(x))),
      )
    : [];
  return {
    key,
    date,
    slot: slot as MealSlot,
    recipeId,
    name: recipe.name,
    ingredients,
    previous,
    shopping: args.shopping,
    replaces: findRecipe(state, previous?.recipeId)?.name ?? previous?.customTitle,
  };
}
export function commitMeal(draft: ReturnType<typeof draftMeal>) {
  if (
    mealsStore.get().plan[draft.key] !== draft.previous ||
    !findRecipe(mealsStore.get(), draft.recipeId) ||
    (draft.shopping && (isFamilyShopping() || !isShoppingSinkAvailable()))
  )
    throw Error('Draft changed');
  const planned = { recipeId: draft.recipeId };
  const added: string[] = [];
  withStorageBatch(() => {
    mealsStore.set((s) => ({ ...s, plan: { ...s.plan, [draft.key]: planned } }));
    for (const ingredient of draft.ingredients) {
      const id = resolveMealIngredientShoppingId(ingredient.name);
      if (isItemOnShoppingSink(id)) continue;
      if (!addToShoppingSink(id)) throw Error('Shopping unavailable');
      added.push(id);
    }
  });
  const entries = currentShopping().list.filter((e) => added.includes(e.itemId));
  return () =>
    withStorageBatch(() => {
      mealsStore.set((s) => {
        if (s.plan[draft.key] !== planned) return s;
        const plan = { ...s.plan };
        if (draft.previous) plan[draft.key] = draft.previous;
        else delete plan[draft.key];
        return { ...s, plan };
      });
      for (const entry of entries) if (currentShopping().list.includes(entry)) removeFromShoppingSink(entry.itemId);
    });
}
