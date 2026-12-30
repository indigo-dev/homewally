import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from './dates';
import { mealDays, mealIdeas, mealSlotOf } from './mealDays';
import { defaultMealsState, planKey, type MealSlot, type MealsState } from './meals';

const today = new Date(2026, 11, 30, 17);
const slots: MealSlot[] = ['lunch', 'dinner'];
const on = (days: number, slot: MealSlot = 'dinner') => planKey(dayKey(addDays(today, days)), slot);
const state = (plan: MealsState['plan'], more: Partial<MealsState> = {}): MealsState => ({ ...defaultMealsState(), plan, ...more });
const soup = { customTitle: 'Suppe' };

describe('rolling meal days', () => {
  it('starts today when nothing was planned before', () => {
    const days = mealDays(state({}), slots, today).map(dayKey);
    expect(days[0]).toBe('2026-12-30');
    expect(days).toHaveLength(21);
  });

  it('adds only planned days of the past week and the far future, and the day asked for', () => {
    const plan = { [on(-1)]: soup, [on(-9)]: soup, [on(40)]: soup, [on(-2, 'breakfast')]: soup };
    const days = mealDays(state(plan), slots, today, addDays(today, -30)).map(dayKey);
    expect(days.slice(0, 3)).toEqual([-30, -1, 0].map((n) => dayKey(addDays(today, n))));
    expect(days.at(-1)).toBe(dayKey(addDays(today, 40)));
  });

  it('opens the next meal, else the planned one, else dinner', () => {
    const plan = state({ [on(0, 'lunch')]: soup, [on(0)]: soup, [on(1, 'lunch')]: soup });
    const day = (n: number) => dayKey(addDays(today, n));
    expect(mealSlotOf(plan, slots, day(0), undefined, 'lunch')).toBe('lunch');
    expect(mealSlotOf(plan, slots, day(1), undefined)).toBe('lunch');
    expect(mealSlotOf(plan, slots, day(2), undefined)).toBe('dinner');
    expect(mealSlotOf(plan, slots, day(1), 'dinner')).toBe('dinner');
    expect(mealSlotOf(plan, slots, day(1), 'breakfast')).toBe('lunch');
  });
});

describe('ideas for a free meal', () => {
  it('begins with known dishes, longest ago first, and skips what is near', () => {
    const plan = {
      [on(-30)]: { recipeId: 'cat-curry' },
      [on(-12)]: { recipeId: 'cat-pizza' },
      [on(-2)]: { recipeId: 'cat-pesto-pasta' },
    };
    const ids = mealIdeas(state(plan), today, 'dinner').map((r) => r.id);
    expect(ids.slice(0, 2)).toEqual(['cat-curry', 'cat-pizza']);
    expect(mealIdeas(state(plan), today, 'dinner', 0, 99).map((r) => r.id)).not.toContain('cat-pesto-pasta');
  });

  it('is stable for a day and offers others on the next page', () => {
    const first = mealIdeas(state({}), today, 'dinner').map((r) => r.id);
    expect(mealIdeas(state({}), today, 'dinner').map((r) => r.id)).toEqual(first);
    expect(new Set([...first, ...mealIdeas(state({}), today, 'dinner', 1).map((r) => r.id)]).size).toBe(6);
  });
});
