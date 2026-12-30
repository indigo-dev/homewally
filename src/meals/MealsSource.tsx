import { useMemo, type ReactNode } from 'react';
import { useLanguage } from '../i18n';
import { findRecipe, mealSlots, planKey, useMeals } from '../lib/meals';

/** What the meal plan offers to others: the dishes of a day. */
export default function MealsSource({ date, children }: { date: string; children: (data: string[] | null) => ReactNode }) {
  const lang = useLanguage();
  const { state, settings } = useMeals();
  const names = useMemo(
    () =>
      mealSlots(settings).flatMap((slot) => {
        const planned = state.plan[planKey(date, slot)];
        const name = planned && (findRecipe(state, planned.recipeId, lang)?.name ?? planned.customTitle);
        return name ? [name] : [];
      }),
    [state, settings, date, lang],
  );
  return <>{children(names)}</>;
}
