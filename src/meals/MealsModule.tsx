import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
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
import { onMealImportUrl } from '../lib/mealsNav';
import { playSound } from '../lib/sounds';
import { shoppingSinkSaved, addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { MealSlotPicker } from './MealSlotPicker';
import { RecipeDetailModal } from './RecipeDetailModal';
import { RecipeEditor } from './RecipeEditor';
import { RecipeImportDialog } from './RecipeImportDialog';
import './meals.css';

type MealsTab = 'week' | 'recipes';
const CAROUSEL_ANIM_MS = 420;
const WHEEL_THRESHOLD = 44;
const WHEEL_COOLDOWN_MS = 320;

export function MealsModule() {
  const lang = useLanguage();
  const { state, settings, upsertRecipe, removeRecipe, toggleFavorite, setPlannedMeal, fillWeekRandomly } = useMeals();
  const { memberById } = useStore();
  const hasShopping = useHasShoppingSink();
  const today = useToday();
  const todayKey = dayKey(today);

  const [tab, setTab] = useSessionTab<MealsTab>('meals', 'week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [picking, setPicking] = useState<{ ymd: string; slot: MealSlot } | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ recipe: Recipe; isNew: boolean } | null>(null);
  const [importing, setImporting] = useState<{ url?: string; autoLoad?: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<MealTag | 'all' | 'fav' | 'mine'>('all');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(
    () =>
      onMealImportUrl((url) => {
        setTab('recipes');
        setImporting({ url, autoLoad: true });
      }),
    [setTab],
  );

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
  const todayIdxInWeek = useMemo(() => weekDays.findIndex((d) => d.isToday), [weekDays]);
  const defaultDayIdx = weekOffset === 0 && todayIdxInWeek >= 0 ? todayIdxInWeek : 0;

  // Horizontal day carousel state & refs (matches Waste carousel's calm 60fps glide & wheel pacing)
  const [activeDayIdx, setActiveDayIdx] = useState(defaultDayIdx);
  const hcalRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const centerIdxRef = useRef(defaultDayIdx);
  const animRafRef = useRef(0);
  const paintFrameRef = useRef<() => void>(() => {});
  const weekDaysRef = useRef(weekDays);
  useEffect(() => {
    weekDaysRef.current = weekDays;
  }, [weekDays]);

  const cancelCarouselAnim = useCallback(() => {
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = 0;
    }
    const track = hcalRef.current;
    if (track && track.style.scrollSnapType === 'none') {
      track.style.scrollSnapType = '';
    }
  }, []);

  const centerCard = useCallback(
    (idx: number, instant = false) => {
      const track = hcalRef.current;
      const card = cardRefs.current[idx];
      if (!track || !card) return;
      cancelCarouselAnim();
      const targetLeft = Math.max(0, card.offsetLeft + card.offsetWidth / 2 - track.clientWidth / 2);
      const reduced = instant || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const startLeft = track.scrollLeft;
      const distance = targetLeft - startLeft;

      if (reduced || Math.abs(distance) < 1) {
        track.scrollLeft = targetLeft;
        paintFrameRef.current();
        centerIdxRef.current = idx;
        setActiveDayIdx(idx);
        return;
      }

      track.style.scrollSnapType = 'none';
      const startTime = performance.now();
      const step = (now: number) => {
        const elapsed = now - startTime;
        const p = Math.min(1, elapsed / CAROUSEL_ANIM_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        track.scrollLeft = startLeft + distance * eased;
        paintFrameRef.current();
        if (p < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = 0;
          track.scrollLeft = targetLeft;
          track.style.scrollSnapType = '';
          paintFrameRef.current();
          centerIdxRef.current = idx;
          setActiveDayIdx(idx);
        }
      };
      animRafRef.current = requestAnimationFrame(step);
    },
    [cancelCarouselAnim],
  );

  const stepDay = useCallback(
    (dir: -1 | 1) => {
      const next = Math.max(0, Math.min(6, centerIdxRef.current + dir));
      if (next === centerIdxRef.current) return;
      centerCard(next);
      haptic('tap');
    },
    [centerCard],
  );

  useEffect(() => {
    if (tab !== 'week') return;
    const track = hcalRef.current;
    const viewport = viewportRef.current;
    if (!track) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let centers: number[] = [];
    let stepPx = 360;
    let raf = 0;
    let settleTimer: number | undefined;
    let wheelAcc = 0;
    let lastWheelStep = 0;

    const measure = () => {
      const n = weekDaysRef.current.length;
      centers = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        centers[i] = el ? el.offsetLeft + el.offsetWidth / 2 : 0;
      }
      if (n >= 2 && centers[1] > centers[0]) stepPx = centers[1] - centers[0];
      else if (cardRefs.current[0]) stepPx = Math.max(280, cardRefs.current[0].offsetWidth + 16);
    };

    const paintFrame = () => {
      raf = 0;
      const n = weekDaysRef.current.length;
      if (n === 0) return;
      if (centers.length !== n) measure();

      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;

      for (let i = 0; i < n; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const distPx = Math.abs(centers[i] - mid);
        if (distPx < bestDist) {
          bestDist = distPx;
          best = i;
        }
        if (reducedMotion) {
          el.style.transform = distPx < stepPx * 0.5 ? 'scale(1)' : 'scale(0.92)';
          el.style.opacity = distPx < stepPx * 0.5 ? '1' : '0.72';
        } else {
          const d = Math.min(1.8, distPx / stepPx);
          const near = Math.min(1, d);
          const far = Math.max(0, d - 1);
          const scale = 1 - 0.11 * near - 0.04 * far;
          const opacity = 1 - 0.26 * near - 0.16 * far;
          el.style.transform = `scale(${scale.toFixed(4)})`;
          el.style.opacity = opacity.toFixed(3);
        }
      }

      if (best !== centerIdxRef.current) {
        const prevEl = cardRefs.current[centerIdxRef.current];
        if (prevEl) prevEl.dataset.center = '0';
        const nextEl = cardRefs.current[best];
        if (nextEl) nextEl.dataset.center = '1';
        centerIdxRef.current = best;
        if (viewport) {
          const dayColor = nextEl?.style.getPropertyValue('--day-c') || 'var(--accent)';
          viewport.style.setProperty('--active-day-c', dayColor);
        }
      }
    };
    paintFrameRef.current = paintFrame;

    const scheduleSettle = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!animRafRef.current) {
          setActiveDayIdx((prev) => (prev === centerIdxRef.current ? prev : centerIdxRef.current));
        }
      }, 110);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paintFrame);
      scheduleSettle();
    };

    const onWheel = (ev: WheelEvent) => {
      const delta = Math.abs(ev.deltaX) >= Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (Math.abs(delta) < 1) return;
      ev.preventDefault();
      const now = performance.now();
      if (now - lastWheelStep < WHEEL_COOLDOWN_MS) return;
      wheelAcc += delta;
      if (Math.abs(wheelAcc) >= WHEEL_THRESHOLD) {
        const dir: -1 | 1 = wheelAcc > 0 ? 1 : -1;
        wheelAcc = 0;
        lastWheelStep = now;
        const next = Math.max(0, Math.min(weekDaysRef.current.length - 1, centerIdxRef.current + dir));
        if (next !== centerIdxRef.current) centerCard(next);
      }
    };

    const onPointerDown = () => cancelCarouselAnim();
    const ro = new ResizeObserver(() => {
      measure();
      if (!raf) raf = requestAnimationFrame(paintFrame);
    });
    ro.observe(track);

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('wheel', onWheel, { passive: false });
    track.addEventListener('pointerdown', onPointerDown, { passive: true });

    const initRaf = requestAnimationFrame(() => {
      measure();
      centerCard(defaultDayIdx, true);
    });

    return () => {
      cancelAnimationFrame(initRaf);
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      cancelCarouselAnim();
      ro.disconnect();
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('wheel', onWheel);
      track.removeEventListener('pointerdown', onPointerDown);
    };
  }, [tab, weekOffset, defaultDayIdx, centerCard, cancelCarouselAnim]);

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

  const sendRecipeToShopping = async (rec: Recipe) => {
    let added = 0;
    for (const ing of rec.ingredients) {
      if (addToShoppingSink(resolveMealIngredientShoppingId(ing.name), 1)) added += 1;
    }
    if (added > 0 && (await shoppingSinkSaved())) {
      playSound('shopPop');
      haptic('tap');
      setToast(t('meals.addedToShopping', { n: added }));
    }
  };

  const sendWeekToShopping = async () => {
    let added = 0;
    for (const ing of weekIngredients) {
      if (addToShoppingSink(ing.id, 1)) added += 1;
    }
    if (added > 0 && (await shoppingSinkSaved())) {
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
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => {
                haptic('tap');
                setImporting({});
              }}
            >
              🔗 {t('meals.importUrlBtn')}
            </button>
          )
        }
        primary={
          tab === 'week'
            ? hasShopping && weekIngredients.length > 0
              ? {
                  label: t('meals.shopWeekBtn', { n: weekIngredients.length }),
                  icon: 'shopping',
                  onClick: sendWeekToShopping,
                }
              : null
            : {
                label: t('meals.addRecipeBtn'),
                icon: 'wappPlus',
                onClick: () => {
                  haptic('tap');
                  setEditing({ recipe: newRecipe(), isNew: true });
                },
              }
        }
      />

      {toast && (
        <OverlayToast tone="ok" onClose={() => setToast(null)}>
          {toast}
        </OverlayToast>
      )}

      <div className={`meal-scroll ${tab === 'week' ? 'is-hcal' : ''}`}>
        {tab === 'week' && (
          <div className="meal-hcal-stage">
            <div className="meal-hcal-bar">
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
                {(weekOffset !== 0 || (todayIdxInWeek >= 0 && activeDayIdx !== todayIdxInWeek)) && (
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      if (weekOffset !== 0) {
                        setWeekOffset(0);
                      } else if (todayIdxInWeek >= 0) {
                        centerCard(todayIdxInWeek);
                        haptic('tap');
                      }
                    }}
                  >
                    {t('common.today')}
                  </button>
                )}
              </div>

              <div className="meal-hcal-nav">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t('common.back')}
                  disabled={activeDayIdx <= 0}
                  onClick={() => stepDay(-1)}
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t('common.forward')}
                  disabled={activeDayIdx >= weekDays.length - 1}
                  onClick={() => stepDay(1)}
                >
                  ›
                </button>
              </div>
            </div>

            <div ref={viewportRef} className="meal-hcal-viewport">
              <div className="meal-hcal-reticle" aria-hidden>
                <span className="meal-hcal-pointer meal-hcal-pointer-top" />
                <span className="meal-hcal-pointer meal-hcal-pointer-bot" />
              </div>

              <div className="meal-hcal-track" ref={hcalRef}>
                {weekDays.map((day, idx) => {
                  const isCenter = idx === activeDayIdx;
                  const firstPlanned = activeSlots
                    .map((slot) => state.plan[planKey(day.ymd, slot)])
                    .find((p) => p?.recipeId || p?.customTitle);
                  const firstRec = firstPlanned?.recipeId ? recipeById.get(firstPlanned.recipeId) : undefined;
                  const dayColor = firstRec?.color ?? 'var(--accent)';

                  return (
                    <section
                      key={day.ymd}
                      ref={(el) => {
                        cardRefs.current[idx] = el;
                      }}
                      data-center={isCenter ? '1' : '0'}
                      className={`meal-hcal-card ${day.isToday ? 'today' : ''}`}
                      style={{ '--day-c': dayColor } as CSSProperties}
                      onClick={() => {
                        if (idx !== centerIdxRef.current) {
                          centerCard(idx);
                          haptic('tap');
                        }
                      }}
                    >
                      <span className="meal-hcal-aura" aria-hidden />
                      <header className="meal-hcal-head">
                        <div className="meal-hcal-date-row">
                          <span className="meal-hcal-day-num">{day.date.getDate()}.</span>
                          <div className="meal-hcal-date-copy">
                            <span className="meal-hcal-wd">{fmt(day.date, { weekday: 'long' })}</span>
                            <span className="muted small">{fmt(day.date, { month: 'long', year: 'numeric' })}</span>
                          </div>
                        </div>
                        {day.isToday && <span className="meal-today-badge">{t('common.today')}</span>}
                      </header>

                      <div className="meal-hcal-slots">
                        {activeSlots.map((slot) => {
                          const planned = state.plan[planKey(day.ymd, slot)];
                          const rec = planned?.recipeId ? recipeById.get(planned.recipeId) : undefined;
                          const cook = planned?.cookMemberId ? memberById.get(planned.cookMemberId) : undefined;
                          const title = rec?.name ?? planned?.customTitle;

                          if (!title) {
                            return (
                              <button
                                key={slot}
                                type="button"
                                className="meal-hcal-slot-empty"
                                onClick={(ev) => {
                                  if (idx !== centerIdxRef.current) return;
                                  ev.stopPropagation();
                                  haptic('tap');
                                  setPicking({ ymd: day.ymd, slot });
                                }}
                              >
                                <span className="meal-slot-kicker">{t(`meals.slots.${slot}`)}</span>
                                <span className="meal-hcal-empty-cta">+ {t('meals.pickMeal')}</span>
                              </button>
                            );
                          }

                          return (
                            <div
                              key={slot}
                              className="meal-hcal-slot filled"
                              style={{ '--mc': rec?.color ?? cook?.color ?? 'var(--accent)' } as CSSProperties}
                            >
                              <button
                                type="button"
                                className="meal-hcal-slot-tap"
                                onClick={(ev) => {
                                  if (idx !== centerIdxRef.current) return;
                                  ev.stopPropagation();
                                  haptic('tap');
                                  setPicking({ ymd: day.ymd, slot });
                                }}
                              >
                                <span className="meal-hcal-orb" aria-hidden>
                                  {rec?.emoji ?? '🍽️'}
                                </span>
                                <div className="meal-hcal-slot-text">
                                  <span className="meal-slot-kicker">{t(`meals.slots.${slot}`)}</span>
                                  <strong className="meal-hcal-slot-name">{title}</strong>
                                  <div className="meal-slot-meta">
                                    {rec && <span className="muted small">⏱ {recipeTotalMin(rec)} min</span>}
                                    {cook && (
                                      <span className="meal-cook-tag">
                                        <Avatar member={cook} size={18} ring={false} />
                                        {cook.name}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>

                              <div className="meal-hcal-slot-acts">
                                {rec && (
                                  <button
                                    type="button"
                                    className="meal-hcal-slot-act"
                                    title={t('meals.openRecipe')}
                                    aria-label={t('meals.openRecipe')}
                                    onClick={(ev) => {
                                      if (idx !== centerIdxRef.current) return;
                                      ev.stopPropagation();
                                      haptic('tap');
                                      setViewingId(rec.id);
                                    }}
                                  >
                                    📖
                                  </button>
                                )}
                                {rec && hasShopping && (
                                  <button
                                    type="button"
                                    className="meal-hcal-slot-act"
                                    title={t('meals.shopRecipeHint')}
                                    aria-label={t('meals.shopRecipeHint')}
                                    onClick={(ev) => {
                                      if (idx !== centerIdxRef.current) return;
                                      ev.stopPropagation();
                                      sendRecipeToShopping(rec);
                                    }}
                                  >
                                    🛒
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </div>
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

      {importing && (
        <RecipeImportDialog
          initialUrl={importing.url}
          autoLoad={importing.autoLoad}
          onImported={(recipe) => {
            setImporting(null);
            setEditing({ recipe, isNew: true });
            haptic('tap');
          }}
          onClose={() => setImporting(null)}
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
