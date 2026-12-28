import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { PersonPicker } from '../components/PersonPicker';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import { addDays, dayKey, fmt } from '../lib/dates';
import { planKey, type MealSlot, type PlannedMeal } from '../lib/meals';
import {
  MEAL_CATEGORIES,
  MEAL_CATEGORY_EMOJI,
  recipeCategoryOf,
  recipeTotalMin,
  type MealCategory,
  type Recipe,
} from '../lib/mealsCatalog';
import { useStore } from '../store';

export interface RecipeFilterState {
  category: 'all' | MealCategory;
  diet: 'all' | 'veggie' | 'vegan';
  kidsOnly: boolean;
  quickOnly: boolean;
  favOnly: boolean;
  mineOnly: boolean;
}

export const DEFAULT_RECIPE_FILTER: RecipeFilterState = {
  category: 'all',
  diet: 'all',
  kidsOnly: false,
  quickOnly: false,
  favOnly: false,
  mineOnly: false,
};

export function hasActiveRecipeFilter(filter: RecipeFilterState): boolean {
  return filter.category !== 'all' || filter.diet !== 'all' || filter.kidsOnly || filter.quickOnly || filter.favOnly || filter.mineOnly;
}

function isQuickRecipe(r: Recipe): boolean {
  return r.tags.includes('quick') || recipeTotalMin(r) <= 25;
}

function matchesSecondary(r: Recipe, query: string, filter: RecipeFilterState): boolean {
  if (filter.favOnly && !r.favorite) return false;
  if (filter.mineOnly && r.builtIn) return false;
  if (filter.quickOnly && !isQuickRecipe(r)) return false;
  if (filter.kidsOnly && !r.tags.includes('kids')) return false;
  if (filter.diet === 'vegan' && !r.tags.includes('vegan')) return false;
  if (filter.diet === 'veggie' && !r.tags.includes('veggie') && !r.tags.includes('vegan')) return false;
  return !query || r.name.toLowerCase().includes(query) || r.ingredients.some((i) => i.name.toLowerCase().includes(query));
}

export function filterRecipes(recipes: Recipe[], query: string, filter: RecipeFilterState): Recipe[] {
  const q = query.trim().toLowerCase();
  return recipes
    .filter((r) => {
      if (filter.category !== 'all' && recipeCategoryOf(r) !== filter.category) return false;
      return matchesSecondary(r, q, filter);
    })
    .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name));
}

/** Determines which contextual filter chips are meaningful for the currently chosen category. */
export function availableFiltersForCategory(recipes: Recipe[], category: 'all' | MealCategory) {
  const inCat = category === 'all' ? recipes : recipes.filter((r) => recipeCategoryOf(r) === category);
  const allQuick = inCat.length > 0 && inCat.every(isQuickRecipe);
  const allVeggie = inCat.length > 0 && inCat.every((r) => r.tags.includes('veggie') || r.tags.includes('vegan'));
  const allKids = inCat.length > 0 && inCat.every((r) => r.tags.includes('kids'));
  return {
    quick: inCat.some(isQuickRecipe) && (category === 'all' || !allQuick),
    veggie: inCat.some((r) => r.tags.includes('veggie') || r.tags.includes('vegan')) && (category === 'all' || !allVeggie),
    vegan: inCat.some((r) => r.tags.includes('vegan')),
    kids: inCat.some((r) => r.tags.includes('kids')) && (category === 'all' || !allKids),
    mine: inCat.some((r) => !r.builtIn),
  };
}

export function RecipeSearch({
  recipes,
  query,
  setQuery,
  filter,
  setFilter,
  compact = false,
}: {
  recipes: Recipe[];
  query: string;
  setQuery: (q: string) => void;
  filter: RecipeFilterState;
  setFilter: (f: RecipeFilterState) => void;
  compact?: boolean;
}) {
  const q = query.trim().toLowerCase();

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | MealCategory, number> = {
      all: 0,
      pasta: 0,
      oven: 0,
      pan: 0,
      soup: 0,
      quickCold: 0,
      sweet: 0,
    };
    for (const r of recipes) {
      if (!matchesSecondary(r, q, filter)) continue;
      counts.all++;
      counts[recipeCategoryOf(r)]++;
    }
    return counts;
  }, [recipes, q, filter]);

  const avail = useMemo(() => availableFiltersForCategory(recipes, filter.category), [recipes, filter.category]);
  const patch = (next: Partial<RecipeFilterState>) => setFilter({ ...filter, ...next });
  const activeCount =
    Number(filter.category !== 'all') +
    Number(filter.diet !== 'all') +
    Number(filter.kidsOnly) +
    Number(filter.quickOnly) +
    Number(filter.favOnly) +
    Number(filter.mineOnly);

  return (
    <div className={`meal-filter-panel ${compact ? 'compact' : ''}`}>
      <div className="meal-cat-bar" role="group" aria-label={t('meals.categoriesAria')}>
        <button
          type="button"
          className={`chip meal-cat-chip ${filter.category === 'all' ? 'on' : ''}`}
          aria-pressed={filter.category === 'all'}
          onClick={() => patch({ category: 'all' })}
        >
          {t('common.all')} <span className="meal-chip-cnt">{categoryCounts.all}</span>
        </button>
        {MEAL_CATEGORIES.map((cat) => {
          const on = filter.category === cat;
          const cnt = categoryCounts[cat];
          return (
            <button
              key={cat}
              type="button"
              className={`chip meal-cat-chip ${on ? 'on' : ''}`}
              aria-pressed={on}
              onClick={() => patch({ category: on ? 'all' : cat })}
            >
              <span aria-hidden>{MEAL_CATEGORY_EMOJI[cat]}</span> {t(`meals.categories.${cat}`)}{' '}
              <span className="meal-chip-cnt">{cnt}</span>
            </button>
          );
        })}
      </div>

      <div className="meal-repo-bar">
        <input
          className="meal-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('meals.searchPlaceholder')}
          aria-label={t('meals.searchPlaceholder')}
        />
        <div className="meal-quick-filters" role="group" aria-label={t('meals.filtersAria')}>
          {(avail.quick || filter.quickOnly) && (
            <button
              type="button"
              className={`chip small ${filter.quickOnly ? 'on' : ''}`}
              aria-pressed={filter.quickOnly}
              onClick={() => patch({ quickOnly: !filter.quickOnly })}
            >
              {t('meals.filterQuick')}
            </button>
          )}
          {(avail.veggie || filter.diet === 'veggie') && (
            <button
              type="button"
              className={`chip small ${filter.diet === 'veggie' ? 'on' : ''}`}
              aria-pressed={filter.diet === 'veggie'}
              onClick={() => patch({ diet: filter.diet === 'veggie' ? 'all' : 'veggie' })}
            >
              {t('meals.filterVeggie')}
            </button>
          )}
          {(avail.vegan || filter.diet === 'vegan') && (
            <button
              type="button"
              className={`chip small ${filter.diet === 'vegan' ? 'on' : ''}`}
              aria-pressed={filter.diet === 'vegan'}
              onClick={() => patch({ diet: filter.diet === 'vegan' ? 'all' : 'vegan' })}
            >
              {t('meals.filterVegan')}
            </button>
          )}
          {(avail.kids || filter.kidsOnly) && (
            <button
              type="button"
              className={`chip small ${filter.kidsOnly ? 'on' : ''}`}
              aria-pressed={filter.kidsOnly}
              onClick={() => patch({ kidsOnly: !filter.kidsOnly })}
            >
              {t('meals.filterKids')}
            </button>
          )}
          <button
            type="button"
            className={`chip small ${filter.favOnly ? 'on' : ''}`}
            aria-pressed={filter.favOnly}
            onClick={() => patch({ favOnly: !filter.favOnly })}
          >
            ❤️ {t('meals.favorites')}
          </button>
          {(avail.mine || filter.mineOnly) && (
            <button
              type="button"
              className={`chip small ${filter.mineOnly ? 'on' : ''}`}
              aria-pressed={filter.mineOnly}
              onClick={() => patch({ mineOnly: !filter.mineOnly })}
            >
              ✨ {t('meals.myRecipes')}
            </button>
          )}
          {(activeCount > 0 || query.trim().length > 0) && (
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setQuery('');
                setFilter(DEFAULT_RECIPE_FILTER);
              }}
            >
              ✕ {t('meals.resetFilters')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function MealSlotPicker({
  date,
  slot,
  slots,
  plan,
  current,
  recipes,
  stale,
  onSave,
  onMove,
  onClose,
}: {
  date: Date;
  slot: MealSlot;
  slots: readonly MealSlot[];
  plan: Readonly<Record<string, PlannedMeal>>;
  current?: PlannedMeal;
  recipes: Recipe[];
  stale: boolean;
  onSave: (meal?: PlannedMeal) => void;
  onMove?: (targetKey: string) => void;
  onClose: () => void;
}) {
  const { members, memberById } = useStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RecipeFilterState>(DEFAULT_RECIPE_FILTER);
  const [cook, setCook] = useState(current?.cookMemberId ?? null);
  const [recipeId, setRecipeId] = useState(current?.recipeId);
  const [title, setTitle] = useState(current?.customTitle ?? '');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const [mode, setMode] = useState<'recipe' | 'text'>(current?.customTitle && !current.recipeId ? 'text' : 'recipe');
  const [moveDate, setMoveDate] = useState(() => dayKey(addDays(date, 1)));
  const [moveSlot, setMoveSlot] = useState<MealSlot>(slot);
  const selected = recipes.find((r) => r.id === recipeId);
  const filtered = filterRecipes(recipes, query, filter);
  const label = `${fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${t(`meals.slots.${slot}`)}`;
  const invalid = stale || (!!cook && !memberById.has(cook));
  const currentKey = planKey(dayKey(date), slot);
  const targetKey = moveDate ? planKey(moveDate, moveSlot) : '';
  const targetHasMeal = Boolean(targetKey && targetKey !== currentKey && plan[targetKey]);
  const quickTexts = [t('meals.quickLeftovers'), t('meals.quickEatingOut'), t('meals.quickBread')];
  return (
    <Modal label={label} onClose={onClose}>
      <div className="modal meal-picker">
        <div className="meal-picker-head">
          <h2>{label}</h2>
          <button className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="meal-pick-scroll">
          {members.length > 0 && (
            <details className="meal-cook">
              <summary>
                {t('meals.whoCooks')} · {cook ? memberById.get(cook)?.name : t('meals.cookAnyone')}
              </summary>
              <PersonPicker
                mode="single"
                members={members}
                label={t('meals.whoCooks')}
                value={cook}
                onChange={setCook}
                allOption={{ label: t('meals.cookAnyone') }}
              />
            </details>
          )}
          {current && onMove && (
            <details className="meal-cook">
              <summary>⇄ {t('meals.moveOrSwapTitle')}</summary>
              <div className="meal-move-row">
                <input type="date" aria-label={t('meals.moveDateLabel')} value={moveDate} onChange={(e) => setMoveDate(e.target.value)} />
                <div className="meal-quick-filters" role="group" aria-label={t('meals.moveSlotLabel')}>
                  {slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`chip small ${moveSlot === s ? 'on' : ''}`}
                      aria-pressed={moveSlot === s}
                      onClick={() => setMoveSlot(s)}
                    >
                      {t(`meals.slots.${s}`)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn primary"
                  disabled={stale || !targetKey || targetKey === currentKey}
                  onClick={() => onMove(targetKey)}
                >
                  {targetHasMeal ? t('meals.swapBtn') : t('meals.moveBtn')}
                </button>
              </div>
            </details>
          )}
          <ViewTabs<'recipe' | 'text'>
            ariaLabel={t('meals.pickMeal')}
            options={[
              { id: 'recipe', label: t('meals.pickMeal') },
              { id: 'text', label: t('meals.freeText') },
            ]}
            value={mode}
            onChange={setMode}
          />
          {mode === 'text' ? (
            <>
              <div className="meal-quick-filters">
                {quickTexts.map((qt) => (
                  <button key={qt} type="button" className={`chip small ${title.trim() === qt ? 'on' : ''}`} onClick={() => setTitle(qt)}>
                    {qt}
                  </button>
                ))}
              </div>
              <input
                type="text"
                aria-label={t('meals.freeText')}
                placeholder={t('meals.freeTextPlaceholder')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </>
          ) : (
            <>
              <RecipeSearch {...{ recipes, query, setQuery, filter, setFilter }} compact />
              {!filtered.length && <p role="status">{t('meals.noMatches')}</p>}
              <div className="meal-pick-grid">
                {filtered.map((r) => (
                  <button
                    key={r.id}
                    className={`meal-pick-card ${recipeId === r.id ? 'on' : ''}`}
                    aria-pressed={recipeId === r.id}
                    onClick={() => setRecipeId(r.id)}
                  >
                    <span className="meal-pick-orb" aria-hidden>
                      {r.emoji}
                    </span>
                    <span className="meal-pick-info">
                      <strong>{r.name}</strong>
                      <span className="muted small">
                        {t('meals.minutesVal', { n: recipeTotalMin(r) })} · {r.ingredients.length} {t('meals.ingShort')}
                      </span>
                    </span>
                    {recipeId === r.id && '✓'}
                  </button>
                ))}
              </div>
            </>
          )}
          <input
            type="text"
            aria-label={t('meals.slotNotesLabel')}
            placeholder={t('meals.slotNotesPlaceholder')}
            maxLength={160}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        <div className="meal-picker-foot">
          {invalid ? (
            <span role="alert">{t('meals.changed')}</span>
          ) : (
            mode === 'recipe' && recipeId && <strong>{selected?.name ?? t('meals.missingRecipe')}</strong>
          )}
          {current && (
            <button className="btn danger" disabled={stale} onClick={() => onSave()}>
              {t('common.remove')}
            </button>
          )}
          <button
            className="btn primary"
            disabled={invalid || (mode === 'recipe' ? !selected : !title.trim())}
            onClick={() =>
              onSave({
                ...(mode === 'recipe' ? { recipeId } : { customTitle: title.trim() }),
                cookMemberId: cook ?? undefined,
                notes: notes.trim() || undefined,
              })
            }
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
