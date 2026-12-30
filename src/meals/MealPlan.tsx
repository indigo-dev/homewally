import { useMemo } from 'react';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import { addDays, dayKey, fmt, startOfDay } from '../lib/dates';
import { bump, calm, FLIGHT_MS, lift } from '../lib/flight';
import { mealDays, mealSlotOf } from '../lib/mealDays';
import {
  collectMealPurchases,
  mealSlots,
  planKey,
  prioritySlot,
  upcomingMeals,
  type MealPurchase,
  type MealSlot,
  type MealsSettings,
  type MealsState,
  type PlannedMeal,
} from '../lib/meals';
import type { Recipe } from '../lib/mealsCatalog';
import type { MealTarget } from '../lib/mealsNav';
import { isItemOnShoppingSink, useShoppingSinkVersion } from '../modules/shoppingProviders';
import { MealDish, mealEmoji, MealIdeas } from './MealStage';
import { MealWheel } from './MealWheel';
import './meal-plan.css';

/** What is for dinner today and tomorrow: the days roll on the left, the dish is on the right. */
export function MealPlan({
  now,
  state,
  settings,
  byId,
  asked,
  target,
  canShop,
  onTarget,
  onPlan,
  onPick,
  onRecipe,
  onShop,
  onNotice,
}: {
  now: Date;
  state: MealsState;
  settings: MealsSettings;
  byId: ReadonlyMap<string, Recipe>;
  /** the day the Wapp was opened with */
  asked?: Date;
  target?: MealTarget;
  canShop: boolean;
  onTarget: (target: MealTarget | undefined) => void;
  onPlan: (key: string, meal: PlannedMeal) => boolean;
  onPick: (pick: { date: Date; slot: MealSlot; key: string; current?: PlannedMeal }) => void;
  onRecipe: (id: string) => void;
  onShop: (shopping: { items: MealPurchase[]; title: string }) => void;
  onNotice: (message: string, undo?: () => boolean) => void;
}) {
  useShoppingSinkVersion();
  const slots = useMemo(() => mealSlots(settings), [settings]);
  const todayKey = dayKey(now);
  const tomorrow = addDays(startOfDay(now), 1);
  const tomorrowKey = dayKey(tomorrow);
  const days = mealDays(state, slots, now, asked);
  const wanted = target ? dayKey(target.date) : todayKey;
  const date = days.find((d) => dayKey(d) === wanted) ?? startOfDay(now);
  const ymd = dayKey(date);
  const next = ymd === todayKey ? prioritySlot(now, settings) : undefined;
  const slot = mealSlotOf(state, slots, ymd, target?.slot, next);
  const key = planKey(ymd, slot);
  const meal = state.plan[key];
  const recipe = meal?.recipeId ? byId.get(meal.recipeId) : undefined;

  const nameOf = (d: Date) => {
    const k = dayKey(d);
    return k === todayKey ? t('common.today') : k === tomorrowKey ? t('common.tomorrow') : fmt(d, { weekday: 'long' });
  };
  const edit = () => onPick({ date, slot, key, current: meal });

  const shopFor = () => {
    if (!canShop || !recipe?.ingredients.length || ymd < todayKey) return undefined;
    // Most people shop for today and tomorrow, so both go together.
    const near = upcomingMeals(state, settings, now).filter((m) => m.recipe?.ingredients.length && m.date <= tomorrow);
    const together = near.some((m) => m.meal === meal);
    const both = together && new Set(near.map((m) => dayKey(m.date))).size > 1;
    const items = collectMealPurchases(together ? near.flatMap((m) => m.recipe!.ingredients) : recipe.ingredients);
    const missing = items.filter((item) => !isItemOnShoppingSink(item.id)).length;
    if (!missing) return { label: t('meals.allOnList') };
    const title = t(both ? 'meals.shopBoth' : 'meals.shopFor');
    return { label: title, missing, onClick: () => onShop({ items, title }) };
  };

  const plan = (next: PlannedMeal, symbol: HTMLElement | null) => {
    const fly = symbol && !calm() ? lift(symbol) : undefined;
    if (!onPlan(key, next) || !fly) return;
    // The free day grows into a planned one first.
    requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`.meal-wheel [data-day="${ymd}"]`);
      const goal = row?.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      if (!row || !goal) return;
      fly(goal.getBoundingClientRect(), { scale: 0.7 });
      goal.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLIGHT_MS });
      bump(row, FLIGHT_MS);
    });
  };

  return (
    <div className="meal-plan">
      <MealWheel
        value={ymd}
        ariaLabel={t('meals.tabWeek')}
        onChange={(k) => onTarget(k === todayKey ? undefined : { date: days.find((d) => dayKey(d) === k)! })}
        onOpen={() => (recipe ? onRecipe(recipe.id) : edit())}
        days={days.map((d) => {
          const k = dayKey(d);
          const planned = slots.flatMap((s) => {
            const m = state.plan[planKey(k, s)];
            return m ? [{ slot: s, meal: m, recipe: m.recipeId ? byId.get(m.recipeId) : undefined }] : [];
          });
          return {
            key: k,
            label: nameOf(d),
            date: fmt(d, { day: 'numeric', month: 'short' }),
            dish: planned.length > 0 && (
              <span className="meal-wheel-dishes">
                {planned.map((p) => (
                  <span key={p.slot}>
                    <span className="meal-wheel-symbol" data-slot={p.slot} aria-hidden>
                      {mealEmoji(p.meal, p.recipe)}
                    </span>
                    <span>{p.recipe?.name ?? p.meal.customTitle ?? t('meals.missingRecipe')}</span>
                  </span>
                ))}
              </span>
            ),
          };
        })}
      />
      <section className="meal-stage" aria-label={nameOf(date)}>
        <header className="meal-stage-head">
          <strong>
            {nameOf(date)}
            <small>
              {fmt(
                date,
                ymd === todayKey || ymd === tomorrowKey
                  ? { weekday: 'short', day: 'numeric', month: 'short' }
                  : { day: 'numeric', month: 'long' },
              )}
            </small>
          </strong>
          {ymd !== todayKey && (
            <button type="button" className="btn" onClick={() => onTarget(undefined)}>
              {t('common.today')}
            </button>
          )}
          <ViewTabs
            options={slots.map((s) => ({ id: s, label: t(`meals.slotsShort.${s}`) }))}
            value={slot}
            ariaLabel={t('meals.moveSlotLabel')}
            onChange={(s) => onTarget({ date, slot: s })}
          />
        </header>
        <div className="meal-stage-show" key={`${key}:${meal ? 'dish' : 'free'}`}>
          {meal ? (
            <MealDish
              {...{ meal, recipe, canShop, onNotice }}
              shop={shopFor()}
              onOpen={() => recipe && onRecipe(recipe.id)}
              onEdit={edit}
            />
          ) : (
            <MealIdeas {...{ state, date, slot }} onPick={plan} onAll={edit} />
          )}
        </div>
      </section>
    </div>
  );
}
