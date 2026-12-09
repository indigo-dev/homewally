import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  allRecipes,
  collectIngredientsForDays,
  createRecipeFork,
  newRecipe,
  planKey,
  resolveMealIngredientShoppingId,
  useMeals,
  type MealSlot,
} from '../lib/meals';
import { MEAL_TAGS, recipeTotalMin, type MealTag, type Recipe } from '../lib/mealsCatalog';
import { playSound } from '../lib/sounds';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { MealSlotPicker } from './MealSlotPicker';
import { RecipeDetailModal } from './RecipeDetailModal';
import { RecipeEditor } from './RecipeEditor';
import './meals.css';

type MealsTab = 'week' | 'recipes';

export function MealsModule() {
  const lang = useLanguage();
  const { state, settings, upsertRecipe, removeRecipe, toggleFavorite, setPlannedMeal, fillWeekRandomly } = useMeals();
  const { memberById } = useStore();
  const hasShopping = useHasShoppingSink();
  const today = useToday();
  const todayKey = dayKey(today);

  const [tab, setTab] = useState<MealsTab>('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [picking, setPicking] = useState<{ ymd: string; slot: MealSlot } | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ recipe: Recipe; isNew: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<MealTag | 'all' | 'fav' | 'mine'>('all');
  const [toast, setToast] = useState<string | null>(null);

  const recipes = useMemo(() => allRecipes(state, lang), [state, lang]);
  const recipeById = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  const activeSlots = useMemo<MealSlot[]>(
    () => (settings.showBreakfast ? ['breakfast', 'lunch', 'dinner'] : ['lunch', 'dinner']),
    [settings.showBreakfast],
  );

  const weekStart = useMemo(() => addDays(startOfWeek(today, 1), weekOffset * 7), [today, weekOffset]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(weekStart, i);
        return { date, ymd: dayKey(date), isToday: dayKey(date) === todayKey };
      }),
    [weekStart, todayKey],
  );
  const weekYmds = useMemo(() => weekDays.map((d) => d.ymd), [weekDays]);

  const weekIngredients = useMemo(
    () => collectIngredientsForDays(state, weekYmds, activeSlots, lang),
    [state, weekYmds, activeSlots, lang],
  );

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes
      .filter((r) => {
        if (tagFilter === 'fav' && !r.favorite) return false;
        if (tagFilter === 'mine' && r.builtIn) return false;
        if (tagFilter !== 'all' && tagFilter !== 'fav' && tagFilter !== 'mine' && !r.tags.includes(tagFilter)) return false;
        if (!q) return true;
        return r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q));
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
          Number(!a.builtIn) - Number(!b.builtIn) ||
          a.name.localeCompare(b.name),
      );
  }, [recipes, query, tagFilter]);

  const sendRecipeToShopping = (rec: Recipe) => {
    let added = 0;
    for (const ing of rec.ingredients) {
      if (addToShoppingSink(resolveMealIngredientShoppingId(ing.name), 1)) added += 1;
    }
    if (added > 0) {
      playSound('shopPop');
      haptic('tap');
      setToast(t('meals.addedToShopping', { n: added }));
    }
  };

  const sendWeekToShopping = () => {
    let added = 0;
    for (const ing of weekIngredients) {
      if (addToShoppingSink(ing.id, 1)) added += 1;
    }
    if (added > 0) {
      playSound('shopPop');
      haptic('tap');
      setToast(t('meals.addedToShopping', { n: added }));
    }
  };

  const forkAndEdit = (source: Recipe) => {
    haptic('tap');
    setEditing({ recipe: createRecipeFork(source, t('meals.variantSuffix')), isNew: true });
  };

  return (
    <div className="meal-mod">
      <div className="meal-toolbar">
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'week'}
            className={tab === 'week' ? 'active' : ''}
            onClick={() => setTab('week')}
          >
            {t('meals.tabWeek')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'recipes'}
            className={tab === 'recipes' ? 'active' : ''}
            onClick={() => setTab('recipes')}
          >
            {t('meals.tabRecipes')} ({recipes.length})
          </button>
        </div>

        <div style={{ flex: 1 }} />

        {tab === 'week' && (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                fillWeekRandomly(weekYmds, 'dinner');
                playSound('eventSaved');
                haptic('tap');
                setToast(t('meals.weekFilledToast'));
              }}
            >
              🎲 {t('meals.fillWeekBtn')}
            </button>
            {hasShopping && weekIngredients.length > 0 && (
              <button type="button" className="btn primary" onClick={sendWeekToShopping}>
                🛒 {t('meals.shopWeekBtn', { n: weekIngredients.length })}
              </button>
            )}
          </>
        )}

        {tab === 'recipes' && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic('tap');
              setEditing({ recipe: newRecipe(), isNew: true });
            }}
          >
            {t('meals.addRecipeBtn')}
          </button>
        )}
      </div>

      {toast && (
        <div className="meal-toast" role="status">
          <span>{toast}</span>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setToast(null)}>
            ✕
          </button>
        </div>
      )}

      <div className="meal-scroll">
        {tab === 'week' && (
          <>
            <div className="meal-week-nav">
              <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => setWeekOffset((n) => n - 1)}>
                ‹
              </button>
              <h3>
                {fmt(weekDays[0].date, { day: 'numeric', month: 'short' })} – {fmt(weekDays[6].date, { day: 'numeric', month: 'short' })}
              </h3>
              <button type="button" className="icon-btn" aria-label={t('common.forward')} onClick={() => setWeekOffset((n) => n + 1)}>
                ›
              </button>
              {weekOffset !== 0 && (
                <button type="button" className="btn small" onClick={() => setWeekOffset(0)}>
                  {t('common.today')}
                </button>
              )}
            </div>

            <div className="meal-week-grid">
              {weekDays.map((day) => {
                const filledSlots = activeSlots.filter((slot) => {
                  const p = state.plan[planKey(day.ymd, slot)];
                  return Boolean(p?.recipeId || p?.customTitle);
                });
                const preferredOrder: MealSlot[] = settings.showBreakfast ? ['dinner', 'lunch', 'breakfast'] : ['dinner', 'lunch'];
                const nextFreeSlot: MealSlot | undefined = preferredOrder.find((s) => !filledSlots.includes(s));

                return (
                  <section key={day.ymd} className={`meal-day-col ${day.isToday ? 'today' : ''}`}>
                    <header className="meal-day-head">
                      <span className="meal-day-wd">{fmt(day.date, { weekday: 'short' })}</span>
                      <span className="meal-day-num">{day.date.getDate()}.</span>
                      <span className="muted small">{fmt(day.date, { month: 'short' })}</span>
                    </header>

                    <div className="meal-day-slots">
                      {filledSlots.map((slot) => {
                        const planned = state.plan[planKey(day.ymd, slot)];
                        const rec = planned?.recipeId ? recipeById.get(planned.recipeId) : undefined;
                        const cook = planned?.cookMemberId ? memberById.get(planned.cookMemberId) : undefined;
                        const title = rec?.name ?? planned?.customTitle;

                        return (
                          <div
                            key={slot}
                            className="meal-slot-card filled"
                            style={{ '--mc': rec?.color ?? cook?.color ?? 'var(--accent)' } as CSSProperties}
                          >
                            <button
                              type="button"
                              className="meal-slot-tap"
                              onClick={() => {
                                haptic('tap');
                                setPicking({ ymd: day.ymd, slot });
                              }}
                            >
                              <span className="meal-slot-kicker">{t(`meals.slots.${slot}`)}</span>
                              <div className="meal-slot-body">
                                <span className="meal-slot-orb" aria-hidden>
                                  {rec?.emoji ?? '🍽️'}
                                </span>
                                <div className="meal-slot-text">
                                  <span className="meal-slot-name">{title}</span>
                                  <div className="meal-slot-meta">
                                    {rec && <span className="muted small">⏱ {rec.prepMin}m</span>}
                                    {cook && (
                                      <span className="meal-cook-tag">
                                        <Avatar member={cook} size={15} ring={false} />
                                        {cook.name}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </button>

                            {rec && hasShopping && (
                              <button
                                type="button"
                                className="meal-slot-shop"
                                title={t('meals.shopRecipeHint')}
                                aria-label={t('meals.shopRecipeHint')}
                                onClick={() => sendRecipeToShopping(rec)}
                              >
                                🛒
                              </button>
                            )}
                          </div>
                        );
                      })}

                      {nextFreeSlot && (
                        <button
                          type="button"
                          className="meal-add-btn"
                          onClick={() => {
                            haptic('tap');
                            setPicking({ ymd: day.ymd, slot: nextFreeSlot });
                          }}
                        >
                          + {t('meals.pickMeal')}
                        </button>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}

        {tab === 'recipes' && (
          <div className="meal-repo">
            <div className="meal-repo-bar">
              <input
                type="search"
                className="meal-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('meals.searchPlaceholder')}
              />
              <div className="meal-tag-row">
                <button type="button" className={`chip small ${tagFilter === 'all' ? 'on' : ''}`} onClick={() => setTagFilter('all')}>
                  {t('common.all')}
                </button>
                <button type="button" className={`chip small ${tagFilter === 'fav' ? 'on' : ''}`} onClick={() => setTagFilter('fav')}>
                  ❤️ {t('meals.favorites')}
                </button>
                <button type="button" className={`chip small ${tagFilter === 'mine' ? 'on' : ''}`} onClick={() => setTagFilter('mine')}>
                  ✨ {t('meals.myRecipes')}
                </button>
                {MEAL_TAGS.map((tg) => (
                  <button key={tg} type="button" className={`chip small ${tagFilter === tg ? 'on' : ''}`} onClick={() => setTagFilter(tg)}>
                    {t(`meals.tags.${tg}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="meal-recipe-grid">
              {filteredRecipes.map((rec) => (
                <article
                  key={rec.id}
                  className="meal-rec-card meal-rec-card--clickable"
                  style={{ '--mc': rec.color } as CSSProperties}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    haptic('tap');
                    setViewingId(rec.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewingId(rec.id);
                    }
                  }}
                >
                  <div className="meal-rec-head">
                    <span className="meal-rec-orb" aria-hidden>
                      {rec.emoji}
                    </span>
                    <div className="meal-rec-title">
                      <strong>{rec.name}</strong>
                      <div className="meal-rec-badges">
                        <span className="meal-badge">⏱ {recipeTotalMin(rec)} min</span>
                        <span className="meal-badge">🍽️ {rec.servings}</span>
                        {rec.forkedFromName && <span className="meal-badge fork">⑂ {t('meals.variantBadge')}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`meal-fav-btn ${rec.favorite ? 'on' : ''}`}
                      aria-label={t('meals.favorites')}
                      aria-pressed={Boolean(rec.favorite)}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(rec.id);
                        haptic('tap');
                      }}
                    >
                      {rec.favorite ? '❤️' : '🤍'}
                    </button>
                  </div>

                  {rec.ingredients.length > 0 && (
                    <div className="meal-rec-ings">
                      {rec.ingredients.slice(0, 6).map((ing, idx) => (
                        <span key={`${ing.name}-${idx}`} className="meal-rec-ing">
                          {ing.name}
                        </span>
                      ))}
                      {rec.ingredients.length > 6 && <span className="meal-rec-ing muted">+{rec.ingredients.length - 6}</span>}
                    </div>
                  )}

                  <div className="meal-rec-foot" onClick={(e) => e.stopPropagation()}>
                    {hasShopping && rec.ingredients.length > 0 && (
                      <button type="button" className="btn small" onClick={() => sendRecipeToShopping(rec)}>
                        🛒 {t('meals.shopShort')}
                      </button>
                    )}
                    <button type="button" className="btn small" onClick={() => forkAndEdit(rec)}>
                      ⑂ {t('meals.forkBtn')}
                    </button>
                    {!rec.builtIn && (
                      <button type="button" className="btn small" onClick={() => setEditing({ recipe: rec, isNew: false })}>
                        {t('common.edit')}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      {picking && (
        <MealSlotPicker
          ymd={picking.ymd}
          initialSlot={picking.slot}
          plan={state.plan}
          slots={activeSlots}
          recipes={recipes}
          onPick={(slot, meal) => {
            setPlannedMeal(picking.ymd, slot, meal);
            playSound('eventSaved');
            haptic('tap');
            setPicking(null);
          }}
          onClear={(slot) => {
            setPlannedMeal(picking.ymd, slot, null);
            playSound('shopPop');
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}

      {viewingId && recipeById.get(viewingId) && (
        <RecipeDetailModal
          recipe={recipeById.get(viewingId)!}
          hasShopping={hasShopping}
          onToggleFavorite={() => toggleFavorite(viewingId)}
          onShop={() => sendRecipeToShopping(recipeById.get(viewingId)!)}
          onFork={() => {
            const rec = recipeById.get(viewingId)!;
            setViewingId(null);
            forkAndEdit(rec);
          }}
          onEdit={
            recipeById.get(viewingId)!.builtIn
              ? undefined
              : () => {
                  const rec = recipeById.get(viewingId)!;
                  setViewingId(null);
                  setEditing({ recipe: rec, isNew: false });
                }
          }
          onClose={() => setViewingId(null)}
        />
      )}

      {editing && (
        <RecipeEditor
          initial={editing.recipe}
          isNew={editing.isNew}
          onSave={(r) => {
            upsertRecipe(r);
            playSound('eventSaved');
            haptic('tap');
            setEditing(null);
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  removeRecipe(editing.recipe.id);
                  setEditing(null);
                }
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
