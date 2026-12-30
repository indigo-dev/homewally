import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Sym } from '../components/Sym';
import { t } from '../i18n';
import { bump, calm, FLIGHT_MS, lift } from '../lib/flight';
import { haptic } from '../lib/haptics';
import { mealIdeas } from '../lib/mealDays';
import {
  collectMealPurchases,
  ingredientEmojiFor,
  resolveMealIngredientShoppingId,
  type MealPurchase,
  type MealsState,
  type MealSlot,
  type PlannedMeal,
} from '../lib/meals';
import { recipeTotalMin, type Recipe } from '../lib/mealsCatalog';
import { playSound } from '../lib/sounds';
import {
  addNamedToShoppingSink,
  addToShoppingSink,
  describeShoppingItem,
  isItemOnShoppingSink,
  removeFromShoppingSink,
  shoppingSinkSaved,
  useShoppingSinkVersion,
} from '../modules/shoppingProviders';
import { useStore } from '../store';

/** Meals without a recipe are as good as any other. */
const QUICK = [
  ['🥡', 'meals.quickLeftovers'],
  ['🥪', 'meals.quickBread'],
  ['🍽️', 'meals.quickEatingOut'],
] as const;

export const mealEmoji = (meal: PlannedMeal, recipe?: Recipe) =>
  recipe?.emoji ?? QUICK.find(([, key]) => t(key) === meal.customTitle)?.[0] ?? '🍽️';

const putOnList = (item: Pick<MealPurchase, 'id' | 'name' | 'cat'>, qty = 1) =>
  addToShoppingSink(item.id, qty) || Boolean(addNamedToShoppingSink(item.name, qty, { cat: item.cat }));

/** The way to Shopping: its button in the navigation, or the one below the dish where the navigation has none. */
const shoppingButton = () =>
  [...document.querySelectorAll<HTMLElement>('nav button[data-module="shopping"], .meal-stage-foot .btn.primary')].find(
    (el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0,
  );

function IngredientTiles({
  recipe,
  canShop,
  onNotice,
}: {
  recipe: Recipe;
  canShop: boolean;
  onNotice: (message: string, undo?: () => boolean) => void;
}) {
  const { paint } = useStore();
  const version = useShoppingSinkVersion();
  const items = useMemo(() => {
    void version;
    const order = recipe.ingredients.map((ing) => resolveMealIngredientShoppingId(ing.name));
    return collectMealPurchases(recipe.ingredients)
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      .map((item) => ({ ...item, look: describeShoppingItem(item.id, item.cat), listed: isItemOnShoppingSink(item.id) }));
  }, [recipe, version]);

  const toggle = async (item: (typeof items)[number], tile: HTMLElement) => {
    haptic('tap');
    if (item.listed) {
      const { qty } = item.look;
      if (!removeFromShoppingSink(item.id)) return onNotice(t('meals.shopFailed'));
      playSound('shopPop');
      onNotice(t('meals.offList', { name: item.name }), () => putOnList(item, Math.max(1, qty)));
    } else {
      const symbol = tile.querySelector<HTMLElement>('.meal-ing-symbol');
      const target = calm() ? undefined : shoppingButton();
      const fly = symbol && target && lift(symbol);
      if (!putOnList(item)) return onNotice(t('meals.shopFailed'));
      playSound('shopPop');
      if (fly && target) {
        fly(target.getBoundingClientRect(), { scale: 0.5 });
        bump(target, FLIGHT_MS);
      }
    }
    if (!(await shoppingSinkSaved())) onNotice(t('meals.shopFailed'));
  };

  return (
    <ul className="meal-ings" aria-label={t('meals.ingredientsLabel')}>
      {items.map((item) => {
        const content = (
          <>
            <span className="meal-ing-symbol">
              <Sym emoji={item.look.emoji ?? ingredientEmojiFor(item.name, item.cat)} fallback={item.look.cat?.icon} />
            </span>
            <span className="meal-ing-name">{item.name}</span>
            {item.amounts.length > 0 && <small>{item.amounts.join(' + ')}</small>}
          </>
        );
        const props = {
          className: `meal-ing ${item.listed ? 'listed' : ''}`,
          style: { '--cat': paint(item.look.cat?.color) ?? 'var(--muted)' } as CSSProperties,
        };
        return (
          <li key={item.id}>
            {canShop ? (
              <button
                type="button"
                {...props}
                aria-pressed={item.listed}
                aria-label={t('meals.onList', { name: item.name })}
                onClick={(event) => void toggle(item, event.currentTarget)}
              >
                {content}
              </button>
            ) : (
              <div {...props}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What is on the table: the dish at length. */
export function MealDish({
  meal,
  recipe,
  canShop,
  shop,
  onOpen,
  onEdit,
  onNotice,
}: {
  meal: PlannedMeal;
  recipe?: Recipe;
  canShop: boolean;
  /** what is still missing for this shopping trip, or that nothing is */
  shop?: { label: string; missing?: number; onClick?: () => void };
  onOpen: () => void;
  onEdit: () => void;
  onNotice: (message: string, undo?: () => boolean) => void;
}) {
  const { memberById } = useStore();
  const cook = meal.cookMemberId ? memberById.get(meal.cookMemberId) : undefined;
  return (
    <>
      <div className="meal-stage-body">
        <div className="meal-stage-hero" onClick={recipe && onOpen}>
          <span className="meal-stage-orb" aria-hidden>
            {mealEmoji(meal, recipe)}
          </span>
          <div>
            <h2>{recipe?.name ?? meal.customTitle ?? t('meals.missingRecipe')}</h2>
            <p className="meal-stage-meta">
              {recipe && (
                <span>
                  {t('meals.minutesVal', { n: recipeTotalMin(recipe) })} · {recipe.servings} {t('meals.servingsLabel')}
                </span>
              )}
              {cook && (
                <span className="meal-cook-tag">
                  <Avatar member={cook} size={24} ring={false} />
                  {t('meals.cooks', { name: cook.name })}
                </span>
              )}
            </p>
            {meal.notes && <p className="meal-stage-note">{meal.notes}</p>}
          </div>
        </div>
        {recipe && recipe.ingredients.length > 0 && <IngredientTiles {...{ recipe, canShop, onNotice }} />}
        {!!recipe?.steps?.length && (
          <section className="meal-stage-steps">
            <h3>{t('meals.stepsLabel')}</h3>
            <ol>
              {recipe.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </section>
        )}
      </div>
      <footer className="meal-stage-foot">
        <button type="button" className="btn" onClick={onEdit}>
          {t('meals.changeMeal')}
        </button>
        {recipe && (
          <button type="button" className="btn meal-open" onClick={onOpen}>
            {t('meals.openRecipe')}
          </button>
        )}
        {shop &&
          (shop.onClick ? (
            <button type="button" className="btn primary" aria-label={`${shop.label} · ${shop.missing}`} onClick={shop.onClick}>
              <span className="meal-shop-long">{shop.label}</span>
              <span className="meal-shop-short" aria-hidden>
                {t('meals.shopShortBtn')}
              </span>
              {` · ${shop.missing}`}
            </button>
          ) : (
            <span className="meal-stage-done">✓ {shop.label}</span>
          ))}
      </footer>
    </>
  );
}

/** A free day is an invitation, never a gap. */
export function MealIdeas({
  state,
  date,
  slot,
  onPick,
  onAll,
}: {
  state: MealsState;
  date: Date;
  slot: MealSlot;
  onPick: (meal: PlannedMeal, symbol: HTMLElement | null) => void;
  onAll: () => void;
}) {
  const [round, setRound] = useState(0);
  const ideas = mealIdeas(state, date, slot, round);
  const symbolIn = (el: HTMLElement) => el.querySelector<HTMLElement>('.meal-idea-symbol');
  return (
    <div className="meal-stage-body meal-ideas">
      <h2>{t('meals.whatNext')}</h2>
      <div className="meal-idea-row" key={round}>
        {ideas.map((recipe) => (
          <button
            key={recipe.id}
            type="button"
            className="meal-idea"
            onClick={(event) => onPick({ recipeId: recipe.id }, symbolIn(event.currentTarget))}
          >
            <span className="meal-idea-symbol" aria-hidden>
              {recipe.emoji}
            </span>
            <strong>{recipe.name}</strong>
            <small>{t('meals.minutesVal', { n: recipeTotalMin(recipe) })}</small>
          </button>
        ))}
      </div>
      <div className="meal-idea-more">
        {QUICK.map(([emoji, key]) => (
          <button
            key={key}
            type="button"
            className="btn"
            onClick={(event) => onPick({ customTitle: t(key) }, symbolIn(event.currentTarget))}
          >
            <span className="meal-idea-symbol" aria-hidden>
              {emoji}
            </span>
            {t(key)}
          </button>
        ))}
      </div>
      <div className="meal-idea-more">
        <button
          type="button"
          className="btn"
          onClick={() => {
            haptic('tap');
            setRound(round + 1);
          }}
        >
          {t('meals.otherIdeas')}
        </button>
        <button type="button" className="btn" onClick={onAll}>
          {t('meals.allDishes')}
        </button>
      </div>
    </div>
  );
}
