import { useCallback } from 'react';
import { getLanguage, t } from '../i18n';
import { registerCalendarProvider } from '../modules/calendarProviders';
import {
  registerShoppingCatalogProvider,
  resolveShoppingItemId,
  type ExternalShoppingItem,
  type ShoppingCategoryId,
} from '../modules/shoppingProviders';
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
  const prepMin = typeof v.prepMin === 'number' && Number.isFinite(v.prepMin) ? Math.max(1, Math.min(240, Math.round(v.prepMin))) : 20;
  const cookMin =
    typeof v.cookMin === 'number' && Number.isFinite(v.cookMin) ? Math.max(0, Math.min(360, Math.round(v.cookMin))) : undefined;
  const servings = typeof v.servings === 'number' && Number.isFinite(v.servings) ? Math.max(1, Math.min(16, Math.round(v.servings))) : 4;
  const tags = Array.isArray(v.tags) ? [...new Set(v.tags.filter((x): x is MealTag => typeof x === 'string' && TAG_SET.has(x)))] : [];
  const ingredients = Array.isArray(v.ingredients)
    ? v.ingredients.map(sanitizeIngredient).filter((x): x is MealIngredient => Boolean(x))
    : [];
  const steps = Array.isArray(v.steps)
    ? v.steps
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
  return {
    id: v.id,
    name,
    emoji,
    color,
    prepMin,
    cookMin,
    servings,
    tags,
    ingredients,
    steps: steps && steps.length > 0 ? steps : undefined,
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
    prepMin: 15,
    cookMin: 15,
    servings: 4,
    tags: [],
    ingredients: [],
    steps: [],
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
    steps: source.steps ? [...source.steps] : undefined,
    tags: [...source.tags],
  };
}

/** Deterministic Shopping pantry ID for any ingredient name not already in the core Shopping catalog. */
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

/**
 * Resolves a meal ingredient to the matching core Shopping catalog ID whenever possible
 * (so e.g. "Milch" -> `'milk'` with 🥛 in Dairy, avoiding duplicates and wrong dish emojis).
 */
export function resolveMealIngredientShoppingId(name: string): string {
  return resolveShoppingItemId(name) ?? mealIngredientShoppingId(name);
}

const CAT_FALLBACK_EMOJI: Record<string, string> = {
  produce: '🥦',
  bakery: '🥐',
  dairy: '🥛',
  meat: '🥩',
  pantry: '🍝',
  breakfast: '🍯',
  drinks: '🥤',
  frozen: '🧊',
  care: '🧴',
  household: '🧻',
  other: '🛒',
};

/** Picks a sensible grocery emoji for a custom meal ingredient (never the dish's own emoji). */
export function ingredientEmojiFor(name: string, cat?: ShoppingCategoryId): string {
  const low = name.toLowerCase();
  if (low.includes('milch') || low.includes('milk') || low.includes('sahne') || low.includes('cream')) return '🥛';
  if (low.includes('käse') || low.includes('kase') || low.includes('cheese') || low.includes('parmesan') || low.includes('feta'))
    return '🧀';
  if (low.includes('butter')) return '🧈';
  if (low.includes('ei') && /\b(ei|eier|egg|eggs)\b/.test(low)) return '🥚';
  if (low.includes('kartoffel') || low.includes('potato')) return '🥔';
  if (low.includes('tomat')) return '🍅';
  if (low.includes('zwiebel') || low.includes('onion')) return '🧅';
  if (low.includes('knoblauch') || low.includes('garlic')) return '🧄';
  if (low.includes('karotte') || low.includes('möhre') || low.includes('carrot')) return '🥕';
  if (low.includes('paprika') || low.includes('pepper')) return '🫑';
  if (low.includes('gurke') || low.includes('cucumber') || low.includes('zucchini')) return '🥒';
  if (low.includes('salat') || low.includes('spinat') || low.includes('lettuce') || low.includes('spinach')) return '🥬';
  if (low.includes('pilz') || low.includes('champignon') || low.includes('mushroom')) return '🍄';
  if (low.includes('lachs') || low.includes('fisch') || low.includes('fish') || low.includes('salmon') || low.includes('thunfisch'))
    return '🐟';
  if (low.includes('hähnchen') || low.includes('hühn') || low.includes('chicken') || low.includes('pute')) return '🍗';
  if (low.includes('hack') || low.includes('rind') || low.includes('fleisch') || low.includes('beef') || low.includes('pork')) return '🥩';
  if (low.includes('nudel') || low.includes('spaghetti') || low.includes('pasta') || low.includes('penne')) return '🍝';
  if (low.includes('reis') || low.includes('rice')) return '🍚';
  if (low.includes('brot') || low.includes('bread') || low.includes('toast')) return '🍞';
  if (low.includes('kräuter') || low.includes('basilikum') || low.includes('petersilie') || low.includes('herb')) return '🌿';
  if (low.includes('zitrone') || low.includes('lemon') || low.includes('limette')) return '🍋';
  if (low.includes('apfel') || low.includes('apple')) return '🍎';
  if (low.includes('banane') || low.includes('banana')) return '🍌';
  if (low.includes('öl') || low.includes('oil') || low.includes('essig') || low.includes('soße') || low.includes('sauce')) return '🫙';
  return CAT_FALLBACK_EMOJI[cat ?? 'pantry'] ?? '🛒';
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
        const id = resolveMealIngredientShoppingId(ing.name);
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
      // If the ingredient already exists in the core Shopping catalog (e.g. "Milch" -> "milk"),
      // reuse that exact core item directly instead of adding a duplicate entry.
      if (resolveShoppingItemId(ing.name)) continue;
      const id = mealIngredientShoppingId(ing.name);
      if (map.has(id)) continue;
      const cat = ing.cat ?? 'pantry';
      map.set(id, {
        id,
        name: ing.name,
        emoji: ingredientEmojiFor(ing.name, cat),
        cat,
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
  getSnapshot: () => (mealsSettingsStore.get().showInCalendar ? mealsStore.get() : null),
  expand: (range) => expandMealEvents(mealsStore.get(), mealsSettingsStore.get(), range),
});
