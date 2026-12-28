import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useMinute } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import {
  allRecipes,
  applyDinners,
  collectIngredientsForDays,
  collectMealPurchases,
  createRecipeFork,
  dinnerSuggestions,
  mealSlots,
  moveOrSwapMeal,
  newRecipe,
  planKey,
  prioritySlot,
  updateMeal,
  useMeals,
  type MealPurchase,
  type MealSlot,
  type PlannedMeal,
} from '../lib/meals';
import {
  MEAL_CATEGORIES,
  MEAL_CATEGORY_EMOJI,
  recipeCategoryOf,
  recipeTotalMin,
  type MealCategory,
  type Recipe,
} from '../lib/mealsCatalog';
import { clearMealRequest, onMealImportUrl, pendingMeal, type MealTarget } from '../lib/mealsNav';
import { playSound } from '../lib/sounds';
import { useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { MealShopping } from './MealShopping';
import {
  DEFAULT_RECIPE_FILTER,
  filterRecipes,
  hasActiveRecipeFilter,
  MealSlotPicker,
  RecipeSearch,
  type RecipeFilterState,
} from './MealSlotPicker';
import { RecipeDetailModal } from './RecipeDetailModal';
import { RecipeEditor } from './RecipeEditor';
import { RecipeImportDialog } from './RecipeImportDialog';
import './meals.css';

type MealsTab = 'week' | 'recipes';
type Notice = { message: string; error?: boolean; undo?: () => boolean };

export function MealsModule() {
  const lang = useLanguage();
  const { state, settings, upsertRecipe, removeRecipe, toggleFavorite } = useMeals();
  const { memberById, settings: app } = useStore();
  const hasShopping = useHasShoppingSink();
  const now = useMinute();
  const todayKey = dayKey(now);
  const [initialTarget] = useState(pendingMeal);
  const [target, setTarget] = useSessionState<MealTarget | undefined>('meals:target', undefined, initialTarget);
  const [tab, setTab] = useSessionTab<MealsTab>('meals', 'week', undefined, initialTarget ? 'week' : undefined);
  const [picking, setPicking] = useState<{ date: Date; slot: MealSlot; key: string; current?: PlannedMeal } | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ recipe: Recipe; source?: Recipe } | null>(null);
  const [importing, setImporting] = useState<{ url?: string; autoLoad?: boolean } | null>(null);
  const [shopping, setShopping] = useState<{ items: MealPurchase[]; title: string } | null>(null);
  const [suggestions, setSuggestions] = useState<ReturnType<typeof dinnerSuggestions> | null>(null);
  const [query, setQuery] = useSessionState('meals:query', '');
  const [filter, setFilter] = useSessionState<RecipeFilterState>('meals:filter', DEFAULT_RECIPE_FILTER);
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(clearMealRequest, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 8000 : 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(
    () =>
      onMealImportUrl((url) => {
        setTab('recipes');
        setImporting({ url, autoLoad: true });
      }),
    [setTab],
  );

  const recipes = useMemo(() => allRecipes(state, lang), [state, lang]);
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const filtered = useMemo(() => filterRecipes(recipes, query, filter), [recipes, query, filter]);
  const groupedSections = useMemo(() => {
    const byCat = new Map<MealCategory, Recipe[]>();
    for (const r of filtered) {
      const cat = recipeCategoryOf(r);
      const list = byCat.get(cat);
      if (list) list.push(r);
      else byCat.set(cat, [r]);
    }
    return MEAL_CATEGORIES.filter((cat) => byCat.has(cat)).map((cat) => ({
      cat,
      items: byCat.get(cat)!,
    }));
  }, [filtered]);
  const slots = useMemo(() => mealSlots(settings), [settings]);
  const selected = target?.date ?? now;
  const selectedKey = dayKey(selected);
  const scroll = useSessionScroll<HTMLDivElement>(`meals:scroll:${tab}`);
  const prevSelectedKey = useRef(selectedKey);
  useEffect(() => {
    if (prevSelectedKey.current !== selectedKey) {
      prevSelectedKey.current = selectedKey;
      if (tab === 'week') scroll.current?.scrollTo(0, 0);
    }
  }, [selectedKey, tab, scroll]);
  const start = startOfWeek(selected, app.weekStartsOn);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const week = days.map(dayKey);
  const ingredients = tab === 'week' && hasShopping ? collectIngredientsForDays(state, week, slots, lang) : [];
  const dateLabel = (d: Date) => fmt(d, { day: 'numeric', month: 'short' });
  const range = `${dateLabel(start)} – ${dateLabel(days[6])}`;
  const timeSlot = prioritySlot(now, settings);
  const priority =
    target?.slot && slots.includes(target.slot)
      ? target.slot
      : selectedKey === todayKey
        ? state.plan[planKey(selectedKey, timeSlot)]
          ? timeSlot
          : (slots.find((s) => state.plan[planKey(selectedKey, s)]) ?? timeSlot)
        : (slots.find((s) => state.plan[planKey(selectedKey, s)]) ?? slots[0]);
  const viewing = viewingId ? byId.get(viewingId) : undefined;
  const edit = (r: Recipe) => setEditing({ recipe: r, source: state.recipes.find((item) => item.id === r.id) });
  const fork = (r: Recipe) => setEditing({ recipe: createRecipeFork(r, t('meals.variantSuffix')) });
  const shop = (r: Recipe) => setShopping({ title: r.name, items: collectMealPurchases(r.ingredients) });
  const changed = () => setNotice({ message: t('meals.changed'), error: true });

  function showMeal(date: Date, slot: MealSlot, highlight = false) {
    const key = planKey(dayKey(date), slot);
    const current = state.plan[key];
    const recipe = current?.recipeId ? byId.get(current.recipeId) : undefined;
    const cook = current?.cookMemberId ? memberById.get(current.cookMemberId) : undefined;
    const pick = () => {
      haptic('tap');
      setPicking({ date, slot, key, current });
    };
    return (
      <article key={key} className={`meal-panel ${highlight ? 'priority' : ''}`}>
        <div className="meal-plan-row">
          <b>{t(`meals.slots.${slot}`)}</b>
          {cook && (
            <span className="meal-cook-tag">
              <Avatar member={cook} size={22} ring={false} />
              {cook.name}
            </span>
          )}
        </div>
        {current ? (
          <>
            <button className="meal-dish" onClick={recipe ? () => setViewingId(recipe.id) : pick}>
              <span aria-hidden>{recipe?.emoji ?? '🍽️'}</span>
              <span>
                <strong>{recipe?.name ?? current.customTitle ?? t('meals.missingRecipe')}</strong>
                {recipe && (
                  <small>
                    {t('meals.minutesVal', { n: recipeTotalMin(recipe) })} · {recipe.servings} {t('meals.servingsLabel')}
                  </small>
                )}
              </span>
            </button>
            {current.notes && <small>{current.notes}</small>}
            {highlight && recipe && recipe.ingredients.length > 0 && (
              <div className="meal-inline-ings">
                <div className="meal-inline-ings-head">
                  <span className="meal-kicker">
                    {t('meals.ingredientsLabel')} ({recipe.ingredients.length})
                  </span>
                  <small>
                    {t('meals.prepTime')} {t('meals.minutesVal', { n: recipe.prepMin })}
                    {!!recipe.cookMin && ` · ${t('meals.cookTime')} ${t('meals.minutesVal', { n: recipe.cookMin })}`}
                  </small>
                </div>
                <ul className="meal-inline-ing-grid">
                  {recipe.ingredients.map((ing, i) => (
                    <li key={i} className="meal-inline-ing-row">
                      <span>{ing.name}</span>
                      {ing.amount && <b>{ing.amount}</b>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="meal-plan-row">
              <button className="btn" onClick={pick}>
                {t('common.edit')}
              </button>
              {highlight && hasShopping && recipe && recipe.ingredients.length > 0 && (
                <button className="btn" onClick={() => shop(recipe)}>
                  🛒 {t('meals.shopShort')}
                </button>
              )}
              {recipe && (
                <button className={`btn ${highlight ? 'primary' : ''}`} onClick={() => setViewingId(recipe.id)}>
                  {t('meals.openRecipe')}
                </button>
              )}
            </div>
          </>
        ) : (
          <button className="btn" onClick={pick}>
            + {t('meals.pickMeal')}
          </button>
        )}
      </article>
    );
  }

  return (
    <div className="meal-mod">
      <WappToolbar<MealsTab>
        tabs={[
          { id: 'week', label: t('meals.tabWeek') },
          { id: 'recipes', label: `${t('meals.tabRecipes')} (${recipes.length})` },
        ]}
        value={tab}
        ariaLabel={t('titles.meals')}
        onChange={setTab}
        secondary={
          tab === 'week' ? (
            <button
              className="btn"
              onClick={() => {
                const options = dinnerSuggestions(state, days, now);
                if (options.length) setSuggestions(options);
                else setNotice({ message: t('meals.noDinners') });
              }}
            >
              🎲 {t('meals.fillWeekBtn')}
            </button>
          ) : (
            <button className="btn" onClick={() => setImporting({})}>
              🔗 {t('meals.importUrlBtn')}
            </button>
          )
        }
        primary={
          tab === 'recipes'
            ? { label: t('meals.addRecipeBtn'), icon: 'wappPlus', onClick: () => setEditing({ recipe: newRecipe() }) }
            : ingredients.length
              ? {
                  label: t('meals.shopWeekBtn', { n: ingredients.length }),
                  icon: 'shopping',
                  onClick: () => setShopping({ items: ingredients, title: range }),
                }
              : null
        }
      />
      {notice && (
        <OverlayToast
          tone={notice.error ? 'warn' : notice.undo ? 'ok' : 'info'}
          onClose={() => setNotice(null)}
          action={
            notice.undo && (
              <button
                className="btn"
                onClick={() => {
                  if (notice.undo?.()) setNotice(null);
                  else changed();
                }}
              >
                {t('common.undo')}
              </button>
            )
          }
        >
          {notice.message}
        </OverlayToast>
      )}
      <div className="meal-scroll" ref={scroll} key={tab}>
        {tab === 'week' ? (
          <>
            <div className="meal-week-nav">
              <button className="icon-btn" aria-label={t('meals.previousWeek')} onClick={() => setTarget({ date: addDays(selected, -7) })}>
                ‹
              </button>
              <strong>{range}</strong>
              <button className="icon-btn" aria-label={t('meals.nextWeek')} onClick={() => setTarget({ date: addDays(selected, 7) })}>
                ›
              </button>
              {target && (
                <button className="btn" onClick={() => setTarget(undefined)}>
                  {t('common.today')}
                </button>
              )}
            </div>
            <div className="meal-days">
              {days.map((date, i) => {
                const key = week[i];
                return (
                  <button
                    key={key}
                    aria-pressed={key === selectedKey}
                    aria-current={key === todayKey ? 'date' : undefined}
                    aria-label={`${fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${slots.map((s) => `${t(`meals.slots.${s}`)}: ${t(state.plan[planKey(key, s)] ? 'meals.planned' : 'meals.free')}`).join(', ')}`}
                    onClick={() => setTarget(key === todayKey ? undefined : { date })}
                  >
                    {fmt(date, { weekday: 'short' })}
                    <strong>{date.getDate()}</strong>
                    <small aria-hidden>{slots.map((s) => (state.plan[planKey(key, s)] ? '●' : '○')).join('')}</small>
                  </button>
                );
              })}
            </div>
            <small className="meal-legend">
              ● {t('meals.planned')} · ○ {t('meals.free')} · {slots.map((s) => t(`meals.slots.${s}`)).join(' / ')}
            </small>
            <div className="meal-columns">
              <section>
                <h3>
                  {selectedKey === todayKey ? `${t('common.today')} · ` : ''}
                  {fmt(selected, { weekday: 'long', day: 'numeric', month: 'short' })}
                </h3>
                {showMeal(selected, priority, true)}
                {slots.filter((s) => s !== priority).map((s) => showMeal(selected, s))}
              </section>
              <section>
                <h3>{t('meals.nextDays')}</h3>
                {[1, 2].map((i) => {
                  const date = addDays(selected, i);
                  return (
                    <article className="meal-panel" key={dayKey(date)}>
                      <strong>{fmt(date, { weekday: 'long', day: 'numeric', month: 'short' })}</strong>
                      {slots.map((slot) => {
                        const key = planKey(dayKey(date), slot);
                        const current = state.plan[key];
                        const recipe = current?.recipeId ? byId.get(current.recipeId) : undefined;
                        return (
                          <button
                            key={slot}
                            className="meal-follow"
                            onClick={() => (current ? setTarget({ date, slot }) : setPicking({ date, slot, key }))}
                          >
                            <small>{t(`meals.slots.${slot}`)}</small>
                            {current
                              ? `${recipe?.emoji ?? '🍽️'} ${recipe?.name ?? current.customTitle ?? t('meals.missingRecipe')}`
                              : `+ ${t('meals.pickMeal')}`}
                          </button>
                        );
                      })}
                    </article>
                  );
                })}
              </section>
            </div>
          </>
        ) : (
          <div className="meal-repo">
            <RecipeSearch {...{ recipes, query, setQuery, filter, setFilter }} />
            {!filtered.length ? (
              <div className="meal-empty-filter" role="status">
                <p>{t('meals.noMatches')}</p>
                {(hasActiveRecipeFilter(filter) || query.trim().length > 0) && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setQuery('');
                      setFilter(DEFAULT_RECIPE_FILTER);
                    }}
                  >
                    {t('meals.resetFilters')}
                  </button>
                )}
              </div>
            ) : filter.category === 'all' ? (
              <div className="meal-cat-sections">
                {groupedSections.map(({ cat, items }) => (
                  <section key={cat} className="meal-cat-sec">
                    <h3 className="meal-cat-head">
                      <span aria-hidden>{MEAL_CATEGORY_EMOJI[cat]}</span>
                      <span>{t(`meals.categories.${cat}`)}</span>
                      <span className="meal-cat-count">{items.length}</span>
                    </h3>
                    <div className="meal-recipe-grid">
                      {items.map((r) => (
                        <article className="meal-rec-card" key={r.id}>
                          <div className="meal-rec-head">
                            <button className="meal-dish" onClick={() => setViewingId(r.id)}>
                              <span className="meal-rec-orb" aria-hidden>
                                {r.emoji}
                              </span>
                              <span>
                                <strong>{r.name}</strong>
                                <small>
                                  {t('meals.minutesVal', { n: recipeTotalMin(r) })} · {r.servings} {t('meals.servingsLabel')}
                                  {r.forkedFromName && ` · ${t('meals.variantBadge')}`}
                                </small>
                              </span>
                            </button>
                            <button
                              className={`meal-fav-btn ${r.favorite ? 'on' : ''}`}
                              aria-label={`${t('meals.favorites')}: ${r.name}`}
                              aria-pressed={!!r.favorite}
                              onClick={() => toggleFavorite(r.id)}
                            >
                              {r.favorite ? '❤️' : '🤍'}
                            </button>
                          </div>
                          <div className="meal-rec-ings">
                            {r.ingredients.slice(0, 6).map((ing, i) => (
                              <span key={i} className="meal-rec-ing">
                                {ing.name}
                              </span>
                            ))}
                            {r.ingredients.length > 6 && <span className="meal-rec-ing">+{r.ingredients.length - 6}</span>}
                          </div>
                          <div className="meal-rec-foot">
                            {hasShopping && r.ingredients.length > 0 && (
                              <button className="btn small" onClick={() => shop(r)}>
                                🛒 {t('meals.shopShort')}
                              </button>
                            )}
                            <button className="btn small" onClick={() => fork(r)}>
                              ⑂ {t('meals.forkBtn')}
                            </button>
                            {!r.builtIn && (
                              <button className="btn small" onClick={() => edit(r)}>
                                {t('common.edit')}
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="meal-recipe-grid">
                {filtered.map((r) => (
                  <article className="meal-rec-card" key={r.id}>
                    <div className="meal-rec-head">
                      <button className="meal-dish" onClick={() => setViewingId(r.id)}>
                        <span className="meal-rec-orb" aria-hidden>
                          {r.emoji}
                        </span>
                        <span>
                          <strong>{r.name}</strong>
                          <small>
                            {t('meals.minutesVal', { n: recipeTotalMin(r) })} · {r.servings} {t('meals.servingsLabel')}
                            {r.forkedFromName && ` · ${t('meals.variantBadge')}`}
                          </small>
                        </span>
                      </button>
                      <button
                        className={`meal-fav-btn ${r.favorite ? 'on' : ''}`}
                        aria-label={`${t('meals.favorites')}: ${r.name}`}
                        aria-pressed={!!r.favorite}
                        onClick={() => toggleFavorite(r.id)}
                      >
                        {r.favorite ? '❤️' : '🤍'}
                      </button>
                    </div>
                    <div className="meal-rec-ings">
                      {r.ingredients.slice(0, 6).map((ing, i) => (
                        <span key={i} className="meal-rec-ing">
                          {ing.name}
                        </span>
                      ))}
                      {r.ingredients.length > 6 && <span className="meal-rec-ing">+{r.ingredients.length - 6}</span>}
                    </div>
                    <div className="meal-rec-foot">
                      {hasShopping && r.ingredients.length > 0 && (
                        <button className="btn small" onClick={() => shop(r)}>
                          🛒 {t('meals.shopShort')}
                        </button>
                      )}
                      <button className="btn small" onClick={() => fork(r)}>
                        ⑂ {t('meals.forkBtn')}
                      </button>
                      {!r.builtIn && (
                        <button className="btn small" onClick={() => edit(r)}>
                          {t('common.edit')}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {suggestions && (
        <Modal label={t('meals.fillWeekBtn')} onClose={() => setSuggestions(null)}>
          <div className="modal meal-picker">
            <div className="meal-picker-head">
              <h2>{t('meals.fillWeekBtn')}</h2>
            </div>
            <div className="meal-pick-scroll">
              {suggestions.map(({ date, key, recipe }) => (
                <div className="meal-purchase" key={key}>
                  <b>{dateLabel(date)}</b>
                  {state.plan[key] || dayKey(date) < todayKey || !byId.has(recipe.id) ? t('meals.changed') : recipe.name}
                </div>
              ))}
            </div>
            <div className="meal-picker-foot">
              <button className="btn" onClick={() => setSuggestions(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  const { count, undo } = applyDinners(suggestions, new Date());
                  setSuggestions(null);
                  if (count) {
                    playSound('eventSaved');
                    setNotice({ message: t('meals.weekFilledToast', { n: count }), undo });
                  } else changed();
                }}
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {picking && (
        <MealSlotPicker
          {...picking}
          slots={slots}
          plan={state.plan}
          recipes={recipes}
          stale={picking.current !== state.plan[picking.key] || !slots.includes(picking.slot)}
          onClose={() => setPicking(null)}
          onMove={(targetKey) => {
            const { key, current } = picking;
            setPicking(null);
            const res = moveOrSwapMeal(key, targetKey, current);
            if (!res) {
              changed();
              return;
            }
            playSound('eventSaved');
            setNotice({ message: t(res.swapped ? 'meals.swapped' : 'meals.moved'), undo: res.undo });
          }}
          onSave={(meal) => {
            const { key, current } = picking;
            setPicking(null);
            if (!updateMeal(key, current, meal)) {
              changed();
              return;
            }
            playSound(meal ? 'eventSaved' : 'shopPop');
            setNotice({ message: t(meal ? 'meals.saved' : 'meals.removed'), undo: () => updateMeal(key, meal, current) });
          }}
        />
      )}
      {viewing && (
        <RecipeDetailModal
          key={viewing.id}
          recipe={viewing}
          hasShopping={hasShopping}
          onToggleFavorite={() => toggleFavorite(viewing.id)}
          onFork={() => {
            setViewingId(null);
            fork(viewing);
          }}
          onEdit={
            viewing.builtIn
              ? undefined
              : () => {
                  setViewingId(null);
                  edit(viewing);
                }
          }
          onClose={() => setViewingId(null)}
        />
      )}
      {shopping && (
        <MealShopping
          {...shopping}
          onClose={() => setShopping(null)}
          onResult={(message, error) => {
            setShopping(null);
            setNotice({ message, error });
          }}
        />
      )}
      {importing && (
        <RecipeImportDialog
          {...importing}
          initialUrl={importing.url}
          onImported={(recipe) => {
            setImporting(null);
            setEditing({ recipe });
          }}
          onClose={() => setImporting(null)}
        />
      )}
      {editing && (
        <RecipeEditor
          initial={editing.recipe}
          isNew={!editing.source}
          stale={!!editing.source && !state.recipes.includes(editing.source)}
          uses={Object.values(state.plan).filter((p) => p.recipeId === editing.recipe.id).length}
          onSave={(recipe) => {
            upsertRecipe(recipe);
            playSound('eventSaved');
            setEditing(null);
          }}
          onDelete={
            editing.source
              ? () => {
                  removeRecipe(editing.recipe.id);
                  setEditing(null);
                }
              : undefined
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
