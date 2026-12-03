import { useCallback } from 'react';
import { getLanguage, t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import { registerShoppingCatalogProvider, type ExternalShoppingItem, type ShoppingCategoryId } from '../modules/shoppingProviders';
import type { CalEvent, DateRange } from '../types';
import { addDays, dayKey, startOfDay } from './dates';
import { uid } from './id';
import { MEAL_TAGS, getBuiltInRecipes, type MealIngredient, type MealTag, type Recipe } from './mealsCatalog';
import { isRecord, persisted, usePersisted } from './persisted';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';
export const ALL_MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner'];

export interface PlannedMeal {
  /** Recipe ID (built-in or custom) */
  recipeId?: string;
  /** Optional free-text title when no recipe is linked (e.g. "Reste" / "Restaurant") */
  customTitle?: string;
  /** Family member responsible for cooking */
  cookMemberId?: string;
  notes?: string;
}

export interface MealsState {
  /** User-created recipes & forked variants */
  recipes: Recipe[];
  /** Built-in recipe IDs starred as family favorites */
  favoriteIds: string[];
  /** Key `${YYYY-MM-DD}:${slot}` -> PlannedMeal */
  plan: Record<string, PlannedMeal>;
}

export interface MealsSettings {
  showBreakfast: boolean;
  showInCalendar: boolean;
}

const TAG_SET = new Set<string>(MEAL_TAGS);
const CAT_SET = new Set<string>([
  'produce',
  'bakery',
  'dairy',
  'meat',
  'pantry',
  'breakfast',
  'drinks',
  'frozen',
  'care',
  'household',
  'other',
]);

export function defaultMealsState(): MealsState {
  return { recipes: [], favoriteIds: [], plan: {} };
}

export function defaultMealsSettings(): MealsSettings {
  return { showBreakfast: false, showInCalendar: false };
}

function sanitizeIngredient(v: unknown): MealIngredient | null {
  if (!isRecord(v) || typeof v.name !== 'string') return null;
  const name = v.name.trim();
  if (!name) return null;
  const amount = typeof v.amount === 'string' && v.amount.trim() ? v.amount.trim() : undefined;
  const cat = typeof v.cat === 'string' && CAT_SET.has(v.cat) ? (v.cat as ShoppingCategoryId) : undefined;
  return { name, amount, cat };
}

function sanitizeRecipe(v: unknown): Recipe | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null;
  const name = v.name.trim();
  if (!name) return null;
  const emoji = typeof v.emoji === 'string' && v.emoji.trim() ? v.emoji.trim() : '🍽️';
  const color = typeof v.color === 'string' && v.color.trim() ? v.color.trim() : '#f97316';
  const prepMin = typeof v.prepMin === 'number' && Number.isFinite(v.prepMin) ? Math.max(5, Math.min(240, Math.round(v.prepMin))) : 25;
  const servings = typeof v.servings === 'number' && Number.isFinite(v.servings) ? Math.max(1, Math.min(16, Math.round(v.servings))) : 4;
  const tags = Array.isArray(v.tags) ? [...new Set(v.tags.filter((x): x is MealTag => typeof x === 'string' && TAG_SET.has(x)))] : [];
  const ingredients = Array.isArray(v.ingredients)
    ? v.ingredients.map(sanitizeIngredient).filter((x): x is MealIngredient => Boolean(x))
    : [];
  return {
    id: v.id,
    name,
    emoji,
    color,
    prepMin,
    servings,
    tags,
    ingredients,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
    forkedFromId: typeof v.forkedFromId === 'string' && v.forkedFromId ? v.forkedFromId : undefined,
    forkedFromName: typeof v.forkedFromName === 'string' && v.forkedFromName ? v.forkedFromName : undefined,
    favorite: typeof v.favorite === 'boolean' ? v.favorite : undefined,
  };
}

function sanitizePlannedMeal(v: unknown): PlannedMeal | null {
  if (!isRecord(v)) return null;
  const recipeId = typeof v.recipeId === 'string' && v.recipeId ? v.recipeId : undefined;
  const customTitle = typeof v.customTitle === 'string' && v.customTitle.trim() ? v.customTitle.trim() : undefined;
  if (!recipeId && !customTitle) return null;
  return {
    recipeId,
    customTitle,
    cookMemberId: typeof v.cookMemberId === 'string' && v.cookMemberId ? v.cookMemberId : undefined,
    notes: typeof v.notes === 'string' && v.notes.trim() ? v.notes.trim() : undefined,
  };
}

export function sanitizeMealsState(raw: unknown): MealsState {
  if (!isRecord(raw)) return defaultMealsState();
  const recipes = Array.isArray(raw.recipes) ? raw.recipes.map(sanitizeRecipe).filter((x): x is Recipe => Boolean(x)) : [];
  const favoriteIds = Array.isArray(raw.favoriteIds)
    ? [...new Set(raw.favoriteIds.filter((x): x is string => typeof x === 'string' && x.length > 0))]
    : [];
  const plan: Record<string, PlannedMeal> = {};
  if (isRecord(raw.plan)) {
    for (const [k, val] of Object.entries(raw.plan)) {
      const p = sanitizePlannedMeal(val);
      if (p) plan[k] = p;
    }
  }
  return { recipes, favoriteIds, plan };
}

export function sanitizeMealsSettings(raw: unknown): MealsSettings {
  const def = defaultMealsSettings();
  if (!isRecord(raw)) return def;
  return {
    showBreakfast: typeof raw.showBreakfast === 'boolean' ? raw.showBreakfast : def.showBreakfast,
    showInCalendar: typeof raw.showInCalendar === 'boolean' ? raw.showInCalendar : def.showInCalendar,
  };
}

export const mealsStore = persisted<MealsState>('fc.meals', sanitizeMealsState);
export const mealsSettingsStore = persisted<MealsSettings>('fc.meals.settings', sanitizeMealsSettings);

export function planKey(ymd: string, slot: MealSlot): string {
  return `${ymd}:${slot}`;
}

/** Merges built-in starter recipes with user recipes & forks, annotating favorites. */
export function allRecipes(state: MealsState, lang = getLanguage()): Recipe[] {
  const favSet = new Set(state.favoriteIds);
  const custom = state.recipes.map((r) => ({ ...r, favorite: r.favorite || favSet.has(r.id) }));
  const builtIns = getBuiltInRecipes(lang).map((r) => ({ ...r, favorite: favSet.has(r.id) }));
  return [...custom, ...builtIns];
}

export function findRecipe(state: MealsState, recipeId?: string, lang = getLanguage()): Recipe | undefined {
  if (!recipeId) return undefined;
  return allRecipes(state, lang).find((r) => r.id === recipeId);
}

/** Creates a blank custom recipe. */
export function newRecipe(): Recipe {
  return {
    id: uid(),
    name: '',
    emoji: '🍽️',
    color: '#f97316',
    prepMin: 25,
    servings: 4,
    tags: [],
    ingredients: [],
  };
}

/** Forks any recipe (built-in or custom) into a new editable variant while keeping the original intact. */
export function createRecipeFork(source: Recipe, suffix: string): Recipe {
  return {
    ...source,
    id: uid(),
    name: `${source.name} (${suffix})`,
    builtIn: false,
    forkedFromId: source.id,
    forkedFromName: source.name,
    ingredients: source.ingredients.map((i) => ({ ...i })),
    tags: [...source.tags],
  };
}

/** Deterministic Shopping pantry ID for any ingredient name used in Meals. */
export function mealIngredientShoppingId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `ext:meals:${slug || 'item'}`;
}

/** Collects deduplicated ingredients for a given list of dates & slots. */
export function collectIngredientsForDays(
  state: MealsState,
  ymds: string[],
  slots: readonly MealSlot[],
  lang = getLanguage(),
): { id: string; name: string; cat: ShoppingCategoryId; count: number }[] {
  const map = new Map<string, { id: string; name: string; cat: ShoppingCategoryId; count: number }>();
  const catalog = new Map(allRecipes(state, lang).map((r) => [r.id, r]));

  for (const ymd of ymds) {
    for (const slot of slots) {
      const planned = state.plan[planKey(ymd, slot)];
      if (!planned?.recipeId) continue;
      const rec = catalog.get(planned.recipeId);
      if (!rec) continue;
      for (const ing of rec.ingredients) {
        const id = mealIngredientShoppingId(ing.name);
        const existing = map.get(id);
        if (existing) existing.count += 1;
        else map.set(id, { id, name: ing.name, cat: ing.cat ?? 'pantry', count: 1 });
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function pruneMealsMember(memberId: string): void {
  mealsStore.set((cur) => {
    let changed = false;
    const plan: Record<string, PlannedMeal> = {};
    for (const [k, v] of Object.entries(cur.plan)) {
      if (v.cookMemberId === memberId) {
        changed = true;
        plan[k] = { ...v, cookMemberId: undefined };
      } else {
        plan[k] = v;
      }
    }
    return changed ? { ...cur, plan } : cur;
  });
}

/* ------------------------------------------------------------------ React hook */

export function useMeals() {
  const state = usePersisted(mealsStore);
  const settings = usePersisted(mealsSettingsStore);

  const upsertRecipe = useCallback((recipe: Recipe) => {
    mealsStore.set((cur) => {
      const clean = sanitizeRecipe({ ...recipe, builtIn: undefined });
      if (!clean) return cur;
      const idx = cur.recipes.findIndex((r) => r.id === clean.id);
      const recipes = idx >= 0 ? cur.recipes.map((r, i) => (i === idx ? clean : r)) : [clean, ...cur.recipes];
      return { ...cur, recipes };
    });
  }, []);

  const removeRecipe = useCallback((id: string) => {
    mealsStore.set((cur) => ({
      ...cur,
      recipes: cur.recipes.filter((r) => r.id !== id),
      favoriteIds: cur.favoriteIds.filter((x) => x !== id),
    }));
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    mealsStore.set((cur) => {
      const has = cur.favoriteIds.includes(id);
      return {
        ...cur,
        favoriteIds: has ? cur.favoriteIds.filter((x) => x !== id) : [...cur.favoriteIds, id],
      };
    });
  }, []);

  const setPlannedMeal = useCallback((ymd: string, slot: MealSlot, meal: PlannedMeal | null) => {
    mealsStore.set((cur) => {
      const next = { ...cur.plan };
      const k = planKey(ymd, slot);
      if (!meal) delete next[k];
      else next[k] = meal;
      return { ...cur, plan: next };
    });
  }, []);

  const fillWeekRandomly = useCallback((ymds: string[], slot: MealSlot, tagFilter?: MealTag) => {
    mealsStore.set((cur) => {
      const pool = allRecipes(cur).filter((r) => !tagFilter || r.tags.includes(tagFilter));
      if (pool.length === 0) return cur;
      const next = { ...cur.plan };
      const used = new Set<string>();
      for (const ymd of ymds) {
        const k = planKey(ymd, slot);
        if (next[k]) {
          if (next[k].recipeId) used.add(next[k].recipeId!);
          continue;
        }
        const candidates = pool.filter((r) => !used.has(r.id));
        const src = candidates.length ? candidates : pool;
        const pick = src[Math.floor(Math.random() * src.length)];
        used.add(pick.id);
        next[k] = { recipeId: pick.id };
      }
      return { ...cur, plan: next };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<MealsSettings>) => {
    mealsSettingsStore.set((cur) => sanitizeMealsSettings({ ...cur, ...patch }));
  }, []);

  return {
    state,
    settings,
    upsertRecipe,
    removeRecipe,
    toggleFavorite,
    setPlannedMeal,
    fillWeekRandomly,
    updateSettings,
  };
}

/* ------------------------------------------- Shopping catalog provider (auto-sync) */

function buildMealShoppingItems(state: MealsState): ExternalShoppingItem[] {
  const map = new Map<string, ExternalShoppingItem>();
  // Contribute every ingredient from custom/forked recipes AND from any currently planned built-in meal
  const catalog = new Map(getBuiltInRecipes().map((r) => [r.id, r]));
  const plannedRecipes: Recipe[] = [];
  for (const p of Object.values(state.plan)) {
    if (!p.recipeId) continue;
    const rec = state.recipes.find((r) => r.id === p.recipeId) ?? catalog.get(p.recipeId);
    if (rec) plannedRecipes.push(rec);
  }

  for (const rec of [...state.recipes, ...plannedRecipes]) {
    for (const ing of rec.ingredients) {
      const id = mealIngredientShoppingId(ing.name);
      if (map.has(id)) continue;
      map.set(id, {
        id,
        name: ing.name,
        emoji: rec.emoji || '🥗',
        cat: ing.cat ?? 'pantry',
        sourceModuleId: 'meals',
      });
    }
  }
  return [...map.values()];
}

registerShoppingCatalogProvider({
  moduleId: 'meals',
  subscribe: (fn) => mealsStore.subscribe(fn),
  getSnapshot: () => {
    const s = mealsStore.get();
    return `${s.recipes.length}:${Object.keys(s.plan).length}:${s.recipes.map((r) => r.ingredients.length).join(',')}`;
  },
  getItems: () => buildMealShoppingItems(mealsStore.get()),
});

/* ----------------------------------------------------- Calendar provider (opt-in) */

export function expandMealEvents(state: MealsState, settings: MealsSettings, range: DateRange): CalEvent[] {
  if (!settings.showInCalendar) return [];
  const startKey = dayKey(startOfDay(range.start));
  const endKey = dayKey(startOfDay(range.end));
  const out: CalEvent[] = [];

  for (const [k, planned] of Object.entries(state.plan)) {
    const [ymd, slot] = k.split(':') as [string, MealSlot];
    if (!ymd || ymd < startKey || ymd >= endKey) continue;
    const rec = findRecipe(state, planned.recipeId);
    const titleText = rec?.name ?? planned.customTitle;
    if (!titleText) continue;
    const [y, m, d] = ymd.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    out.push({
      key: `meal:${k}`,
      title: `${rec?.emoji ?? '🍽️'} ${t(`meals.slots.${slot}`)}: ${titleText}`,
      start,
      end: addDays(start, 1),
      allDay: true,
      memberIds: planned.cookMemberId ? [planned.cookMemberId] : [],
      calendarName: t('titles.meals'),
      sourceModuleId: 'meals',
      notes: planned.notes,
    });
  }
  return out;
}

registerCalendarProvider({
  moduleId: 'meals',
  subscribe: (fn) => {
    const u1 = mealsStore.subscribe(fn);
    const u2 = mealsSettingsStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () => `${Object.keys(mealsStore.get().plan).length}:${mealsSettingsStore.get().showInCalendar}`,
  expand: (range) => expandMealEvents(mealsStore.get(), mealsSettingsStore.get(), range),
});
