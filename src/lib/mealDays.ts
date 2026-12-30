import { addDays, dayKey, parseYmd, startOfDay } from './dates';
import { allRecipes, planKey, type MealSlot, type MealsState } from './meals';
import { recipeCategoryOf, type Recipe } from './mealsCatalog';

/** how far ahead free days are offered, and how long a cooked meal stays in sight */
const AHEAD = 21;
const BACK = 7;

/**
 * The days of the rolling list: today and the coming weeks. Of the past week and of the time after that only
 * planned days show up, plus the one asked for from elsewhere (calendar, widget).
 */
export function mealDays(state: MealsState, slots: readonly MealSlot[], today: Date, asked?: Date): Date[] {
  const start = startOfDay(today);
  const keys = new Set(Array.from({ length: AHEAD }, (_, i) => dayKey(addDays(start, i))));
  const from = dayKey(addDays(start, -BACK));
  for (const key of Object.keys(state.plan)) {
    const [ymd, slot] = key.split(':');
    if (ymd >= from && slots.includes(slot as MealSlot)) keys.add(ymd);
  }
  if (asked) keys.add(dayKey(asked));
  return [...keys].sort().map(parseYmd);
}

/** The meal a day opens with: the one asked for, the next one today, else what is planned, else dinner. */
export function mealSlotOf(
  state: MealsState,
  slots: readonly MealSlot[],
  ymd: string,
  asked: MealSlot | undefined,
  next?: MealSlot,
): MealSlot {
  if (asked && slots.includes(asked)) return asked;
  const planned = slots.filter((s) => state.plan[planKey(ymd, s)]);
  if (next && planned.includes(next)) return next;
  return planned.at(-1) ?? 'dinner';
}

/**
 * Ideas for a free meal: first what the household knows (cooked, favourite or own recipes), longest ago first, then
 * recipes from the book. Nothing that was or will be on the table within a week of that day. `round` turns the page.
 */
export function mealIdeas(state: MealsState, date: Date, slot: MealSlot, round = 0, count = 3): Recipe[] {
  const day = dayKey(date);
  const near = [dayKey(addDays(date, -7)), dayKey(addDays(date, 7))];
  const last = new Map<string, string>();
  const soon = new Set<string>();
  for (const [key, { recipeId }] of Object.entries(state.plan)) {
    if (!recipeId) continue;
    const ymd = key.slice(0, key.indexOf(':'));
    if (ymd >= near[0] && ymd <= near[1]) soon.add(recipeId);
    if (ymd < day && ymd > (last.get(recipeId) ?? '')) last.set(recipeId, ymd);
  }
  const fits = allRecipes(state).filter((r) => !soon.has(r.id) && (slot === 'breakfast') === (recipeCategoryOf(r) === 'sweet'));
  const known = fits
    .filter((r) => last.has(r.id) || r.favorite || !r.builtIn)
    .sort((a, b) => (last.get(a.id) ?? '').localeCompare(last.get(b.id) ?? ''));
  const rest = fits.filter((r) => !known.includes(r));
  // Every day starts somewhere else in the book, but stays the same while looking at it.
  const turn = rest.length ? (Math.round(startOfDay(date).getTime() / 86_400_000) * count) % rest.length : 0;
  const all = [...known, ...rest.slice(turn), ...rest.slice(0, turn)];
  return Array.from({ length: Math.min(count, all.length) }, (_, i) => all[(round * count + i) % all.length]);
}
