import { shoppingSaved } from '../lib/shopping';
import { useCheckOff, reportCheckFailure } from '../lib/useCheckOff';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  BUILTIN,
  CATEGORIES,
  EMOJI_CHOICES,
  norm,
  useShopping,
  visibleShoppingEntries,
  type CategoryId,
  type ListEntry,
  type ShopItem,
} from '../lib/shopping';
import { useShoppingCatalogExtras, useShoppingCategoryExtras, type ShoppingCategoryId } from '../modules/shoppingProviders';
import { useIsPhone, useSessionTab, useTapOrLongPress, useSize } from '../lib/hooks';
import { Sym } from '../components/Sym';
import { BarcodeScanModal } from '../components/BarcodeScanModal';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { lookupOpenFoodFacts } from '../lib/openFoodFacts';
import { pickListDensity, planFullscreenLayout, PANTRY_SIZES, stepPantrySize, type PantrySize } from './layout';
import type { Paint } from '../lib/colors';
import { useStore } from '../store';
import { arrayOf, oneOf, persisted, usePersisted } from '../lib/persisted';
import { putInCart, takeOutOfCart, useCart } from './cart';
import { inSavedOrder } from '../lib/featureOrder';
import { useShopInterplay } from './interplay';
import './shopping.css';
import { getLanguage, t, locale } from '../i18n';

type Pane = 'list' | 'pantry';

/** how long the "abgehakt" animation runs before the item leaves the list */

const UNDO_MS = 5000;
const FREQUENT_MAX = 12;

const CATS_KEY = 'fc.shopping.cats';
const PANTRY_SIZE_KEY = 'fc.shopping.pantrySize';

interface DisplayCategory {
  id: ShoppingCategoryId;
  label: string;
  short: string;
  icon: string;
  color: string;
}

/** department filter of the pantry, per device (supports core + Mini-App plugin categories) */
const catsStore = persisted<ShoppingCategoryId[]>(CATS_KEY, (raw) =>
  arrayOf(raw, (id): id is ShoppingCategoryId => typeof id === 'string' && id.length > 0),
);
const setCats = catsStore.set;

/** pantry tile density (normal + two smaller tiers), persisted per device */
const pantrySizeStore = persisted<PantrySize>(PANTRY_SIZE_KEY, (raw) => oneOf(raw, PANTRY_SIZES, 'normal'));
const setPantrySize = pantrySizeStore.set;

/** Tap = only this department, long press = add/remove it (same as the person chips). */
function CategoryChip({
  cat,
  active,
  dimmed,
  onTap,
  onLongPress,
}: {
  cat: DisplayCategory;
  active: boolean;
  dimmed: boolean;
  onTap: () => void;
  onLongPress: () => void;
}) {
  const press = useTapOrLongPress(onTap, onLongPress);
  const { paint } = useStore();
  const color = paint(cat.color);
  return (
    <button
      className={`chip tinted shop-cat-chip ${active ? 'on' : ''} ${dimmed ? 'off' : ''}`}
      style={{
        borderColor: dimmed ? undefined : color,
        background: active ? `color-mix(in srgb, ${color} 22%, var(--surface))` : undefined,
      }}
      aria-pressed={active}
      {...press}
    >
      <span className="shop-cat-icon" style={{ ['--cat' as string]: color }}>
        <Sym emoji={cat.icon} />
      </span>
      {cat.short}
    </button>
  );
}

const fallbackCatColor = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.color]));
/** long names get a smaller font instead of a break in the middle of the word (not every device hyphenates German) */
const nameSize = (name: string) => (name.length > 13 ? 'xlong' : name.length > 10 ? 'long' : '');
const fallbackCatIcon = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.icon]));

/** item picture in the chosen symbol style; the department icon stands in if the style lacks it */
function ItemSym({ item, catIcon }: { item: ShopItem; catIcon?: Map<string, string> }) {
  return (
    <span className="shop-emoji">
      <Sym emoji={item.emoji} fallback={(catIcon ?? fallbackCatIcon).get(item.cat)} />
    </span>
  );
}
const tileStyle = (item: ShopItem, paint: Paint, catColor?: Map<string, string>): CSSProperties => ({
  ['--cat' as string]: paint((catColor ?? fallbackCatColor).get(item.cat)) ?? '#8a8f98',
});

type UndoAction = { kind: 'one'; entry: ListEntry; name: string } | { kind: 'clear'; entries: ListEntry[] };

export function ShoppingModule() {
  const shop = useShopping();
  return <ShoppingView key={shop.scope} shop={shop} />;
}
function ShoppingView({ shop }: { shop: ReturnType<typeof useShopping> }) {
  const title = shop.family ? t(shop.canWrite ? 'shopping.familyTitle' : 'shopping.familyReader') : t('shopping.title');
  const { paint, settings } = useStore();
  const [pane, setPane] = useSessionTab<Pane>('shopping', 'list', shop.canWrite ? undefined : ['list']);
  const [query, setQuery] = useState('');
  const [editMode, setEditMode] = useState(false);
  /** pantry filter; empty = all departments */
  const cats = usePersisted(catsStore);
  const pantrySize = usePersisted(pantrySizeStore);
  const { completing: leaving, trigger } = useCheckOff();
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const cart = useCart(shop.scope);
  const [cartOpen, setCartOpen] = useState(false);
  const [undo, setUndo] = useState<UndoAction | null>(null);
  const [creating, setCreating] = useState<{ name: string; cat: CategoryId } | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanErr, setScanErr] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [confirmClear, setConfirmClear] = useState<Set<ListEntry> | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearFailed, setClearFailed] = useState(false);
  const [multi, setMulti] = useState(false);
  const [quantities, setQuantities] = useState(false);
  const [confirmItem, setConfirmItem] = useState<ShopItem | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const freshTimers = useRef<Map<string, number>>(new Map());
  const [listScrollRef, listSize] = useSize<HTMLDivElement>();
  const pantryScrollRef = useRef<HTMLDivElement>(null);
  const listTabRef = useRef<HTMLButtonElement>(null);
  const phone = useIsPhone(760);

  // Two-finger pinch-to-zoom (touch) & Ctrl+Wheel (trackpad) on the pantry grid
  useEffect(() => {
    const el = pantryScrollRef.current;
    if (!el) return;
    let startDist = 0;
    let stepFired = false;
    let pinchActive = false;
    let suppressClickUntil = 0;
    let wheelAccum = 0;
    let rafId = 0;
    let pendingDist = 0;

    const distOf = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        startDist = distOf(e.touches);
        stepFired = false;
        pinchActive = true;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || startDist <= 0) return;
      e.preventDefault();
      if (stepFired) return;
      pendingDist = distOf(e.touches);
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (stepFired || startDist <= 0) return;
        const ratio = pendingDist / startDist;
        if (ratio <= 0.8) {
          stepFired = true;
          setPantrySize((cur) => stepPantrySize(cur, -1));
        } else if (ratio >= 1.25) {
          stepFired = true;
          setPantrySize((cur) => stepPantrySize(cur, 1));
        }
      });
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        startDist = 0;
      }
      if (e.touches.length === 0) {
        if (pinchActive) suppressClickUntil = performance.now() + 350;
        pinchActive = false;
        stepFired = false;
      }
    };
    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      wheelAccum += e.deltaY;
      if (wheelAccum >= 60) {
        wheelAccum = 0;
        setPantrySize((cur) => stepPantrySize(cur, -1));
      } else if (wheelAccum <= -60) {
        wheelAccum = 0;
        setPantrySize((cur) => stepPantrySize(cur, 1));
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('click', onClickCapture, { capture: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('click', onClickCapture, { capture: true });
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  const extraItems = useShoppingCatalogExtras();
  const extraCats = useShoppingCategoryExtras();
  const allCategories = useMemo<DisplayCategory[]>(() => [...CATEGORIES, ...extraCats], [extraCats]);
  // Only the pantry follows the own order, the list keeps the way through the store.
  const pantryCats = useMemo(() => inSavedOrder(allCategories, settings.pantryOrder), [allCategories, settings.pantryOrder]);
  const catColor = useMemo(() => new Map<string, string>(allCategories.map((c) => [c.id, c.color])), [allCategories]);
  const catIcon = useMemo(() => new Map<string, string>(allCategories.map((c) => [c.id, c.icon])), [allCategories]);

  const items = useMemo(() => {
    if (shop.family) return [...BUILTIN, ...shop.custom];
    const hidden = new Set(shop.hidden);
    return [...BUILTIN.filter((i) => !hidden.has(i.id)), ...shop.custom, ...extraItems];
  }, [shop.family, shop.hidden, shop.custom, extraItems]);
  const itemById = useMemo(() => new Map([...BUILTIN, ...shop.custom, ...extraItems].map((i) => [i.id, i])), [shop.custom, extraItems]);
  const qtyById = useMemo(() => new Map(shop.list.map((e) => [e.itemId, e.qty])), [shop.list]);

  // the list in supermarket order (plus plugged-in Mini-App categories at the end)
  const listed = useMemo(() => {
    const order = new Map<string, number>(allCategories.map((c, i) => [c.id, i]));
    return shop.list
      .map((e) => ({ entry: e, item: itemById.get(e.itemId) }))
      .filter((x): x is { entry: ListEntry; item: ShopItem } => !!x.item)
      .sort((a, b) => (order.get(a.item.cat) ?? 999) - (order.get(b.item.cat) ?? 999) || a.entry.addedAt - b.entry.addedAt);
  }, [shop.list, itemById, allCategories]);
  const listCount = listed.length;
  const clearCount = confirmClear ? listed.filter(({ entry }) => confirmClear.has(entry)).length : 0;
  const retained = shop.list.length - clearCount;
  // the list by department, in the order of the store (allCategories)
  const listGroups = useMemo(() => {
    const groups: { cat: DisplayCategory; rows: typeof listed }[] = [];
    for (const row of listed) {
      const last = groups[groups.length - 1];
      if (last?.cat.id === row.item.cat) last.rows.push(row);
      else groups.push({ cat: allCategories.find((c) => c.id === row.item.cat) ?? CATEGORIES[CATEGORIES.length - 1], rows: [row] });
    }
    return groups;
  }, [listed, allCategories]);
  const listDensity = useMemo(
    () =>
      pickListDensity(
        listGroups.map((g) => g.rows.length),
        listSize.width,
        listSize.height,
      ),
    [listGroups, listSize.width, listSize.height],
  );

  const q = norm(query);
  // "Sonstiges" & plugin categories only get a chip once they have items
  const filterCats = useMemo(
    () => pantryCats.filter((c) => (c.id !== 'other' && CATEGORIES.some((b) => b.id === c.id)) || items.some((i) => i.cat === c.id)),
    [pantryCats, items],
  );
  const allCats = cats.length === 0;
  // a search always looks through the whole pantry, so nothing is hidden by a forgotten filter
  const catOk = useCallback((cat: ShoppingCategoryId) => q !== '' || allCats || cats.includes(cat), [q, allCats, cats]);
  const pantryGroups = useMemo(() => {
    const match = (i: ShopItem) => !q || norm(i.name).includes(q);
    return pantryCats
      .filter((c) => catOk(c.id))
      .map((c) => ({ cat: c, items: items.filter((i) => i.cat === c.id && match(i)) }))
      .filter((g) => g.items.length > 0 || (!q && g.cat.id !== 'other' && CATEGORIES.some((b) => b.id === g.cat.id)));
  }, [pantryCats, items, q, catOk]);
  const frequent = useMemo(() => {
    if (q || editMode) return [];
    return items
      .filter((i) => (shop.bought[i.id] ?? 0) >= 2 && catOk(i.cat))
      .sort((a, b) => shop.bought[b.id] - shop.bought[a.id] || a.name.localeCompare(b.name, locale()))
      .slice(0, FREQUENT_MAX);
  }, [items, shop.bought, q, editMode, catOk]);
  const exact = q && items.some((i) => norm(i.name) === q);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const timers = freshTimers.current;

    return () => {
      mountedRef.current = false;
      window.clearTimeout(undoTimer.current);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  const markFresh = (itemId: string) => {
    const prev = freshTimers.current.get(itemId);
    if (prev) window.clearTimeout(prev);
    setFresh((s) => new Set(s).add(itemId));
    freshTimers.current.set(
      itemId,
      window.setTimeout(() => {
        freshTimers.current.delete(itemId);
        setFresh((s) => {
          if (!s.has(itemId)) return s;
          const n = new Set(s);
          n.delete(itemId);
          return n;
        });
      }, 320),
    );
  };

  const showUndo = (next: UndoAction) => {
    if (!mountedRef.current) return;
    window.clearTimeout(undoTimer.current);
    setUndo(next);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
  };

  const checkOff = (entry: ListEntry, item: ShopItem, tile: HTMLElement) => {
    if (!leaving.has(entry.itemId)) drop(tile);
    trigger(entry.itemId, async () => {
      const removed = shop.check(entry.itemId, entry) && (await shoppingSaved());
      if (removed) {
        putInCart(shop.scope, entry);
        showUndo({ kind: 'one', entry, name: item.name });
      } else reportCheckFailure();
    });
  };
  const putBack = (entry: ListEntry) => {
    // Already on the list again: then only the cart has to let go of it.
    if (shop.restore(entry) || qtyById.has(entry.itemId)) takeOutOfCart(entry);
    else reportCheckFailure();
  };
  const inCart = cart.filter((entry) => itemById.has(entry.itemId));

  const clearAll = async () => {
    if (!confirmClear || clearing) return;
    const entries = visibleShoppingEntries().filter((entry) => confirmClear.has(entry));
    setClearing(true);
    try {
      if (!entries.length || entries.length !== clearCount || !shop.clearList(entries) || !(await shoppingSaved())) {
        setClearFailed(true);
        return;
      }
      setConfirmClear(null);
      showUndo({ kind: 'clear', entries });
    } finally {
      setClearing(false);
    }
  };

  const { send, toShelf, drop } = useShopInterplay(listScrollRef, pantryScrollRef, listTabRef, listGroups, pantryGroups, listDensity);
  const showShelf = (cat: ShoppingCategoryId) => {
    // A filter or search must not hide the shelf.
    if (!pantryGroups.some((g) => g.cat.id === cat)) {
      setQuery('');
      setCats([]);
    }
    toShelf(cat);
  };

  const tapPantry = (item: ShopItem, tile: HTMLElement) => {
    if (editMode) {
      setConfirmItem(item);
      return;
    }
    const isNew = !qtyById.has(item.id);
    if (!shop.add(item.id)) return;
    if (isNew) markFresh(item.id);
    send(item.id, tile);
  };

  const handleBarcode = async (raw: string) => {
    if (scanBusy) return;
    setScanBusy(true);
    setScanErr(null);
    try {
      const product = await lookupOpenFoodFacts(raw, getLanguage());
      if (!product) {
        setScanErr(t('prepping.barcodeNotFound'));
        return;
      }
      setScanOpen(false);
      const existing = items.find((i) => norm(i.name) === norm(product.name));
      if (existing) {
        if (shop.add(existing.id)) {
          markFresh(existing.id);
          send(existing.id);
        }
      } else if (shop.family) {
        setQuery(product.name);
      } else {
        setCreating({ name: product.name, cat: product.shoppingCategory });
      }
    } catch {
      setScanErr(t('prepping.barcodeError'));
    } finally {
      setScanBusy(false);
    }
  };

  return (
    <>
      {shop.canWrite && (
        <div className="shop-switch segmented" role="tablist">
          <button
            ref={listTabRef}
            role="tab"
            aria-selected={pane === 'list'}
            className={pane === 'list' ? 'active' : ''}
            onClick={() => setPane('list')}
          >
            {listCount > 0 ? t('shopping.listCount', { n: listCount }) : t('shopping.list')}
          </button>
          <button
            role="tab"
            aria-selected={pane === 'pantry'}
            className={pane === 'pantry' ? 'active' : ''}
            onClick={() => setPane('pantry')}
          >
            {t('shopping.pantryTab')}
          </button>
        </div>
      )}
      <div style={shop.canWrite ? undefined : { gridTemplateColumns: 'minmax(0,1fr)' }} className={`shop shop-show-${pane}`}>
        {/* ---------------------------------------------------- current list */}
        <section className="view shop-list" data-density={listDensity} aria-label={title}>
          <div className="shop-pane-head">
            <h2>{title}</h2>
            {listCount > 0 && <span className="shop-count">{listCount}</span>}
            <div className="shop-head-actions">
              {(inCart.length > 0 || leaving.size > 0) && (
                <button
                  type="button"
                  className="btn shop-cart"
                  aria-label={t('shopping.cartCount', { n: inCart.length })}
                  onClick={() => setCartOpen(true)}
                >
                  <span className="shop-cart-icon" aria-hidden>
                    <Sym emoji="🛒" />
                  </span>
                  <strong>{inCart.length}</strong>
                </button>
              )}
              {listCount > 0 && (
                <>
                  <button
                    disabled={!shop.canWrite}
                    className="btn shop-clear-btn"
                    onClick={() => {
                      setClearFailed(false);
                      setConfirmClear(new Set(listed.map(({ entry }) => entry)));
                    }}
                    aria-label={t('shopping.clearList')}
                    title={t('shopping.clearList')}
                  >
                    <svg
                      viewBox="0 0 20 20"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                    >
                      <path d="M3.5 5.5h13M8 3.5h4M6 5.5l.7 10.5a1.3 1.3 0 0 0 1.3 1.2h4a1.3 1.3 0 0 0 1.3-1.2L14 5.5M8.5 9v5M11.5 9v5" />
                    </svg>
                    <span>{t('shopping.clearList')}</span>
                  </button>
                  <button
                    className="btn shop-fs-btn"
                    onClick={() => setFullscreen(true)}
                    aria-label={t('shopping.fullscreen')}
                    title={t('shopping.fullscreen')}
                  >
                    <svg
                      viewBox="0 0 20 20"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                    >
                      <path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" />
                    </svg>
                    <span>{t('shopping.fullscreen')}</span>
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="shop-scroll" ref={listScrollRef}>
            {listCount === 0 ? (
              <div className="shop-empty">
                <span className={`shop-empty-icon ${inCart.length ? 'full' : ''}`}>🛒</span>
                <strong>{t(inCart.length ? 'shopping.allInCart' : 'shopping.empty')}</strong>
                {shop.canWrite && (
                  <>
                    <span className="muted">{t('shopping.emptyHint')}</span>
                    <button className="btn primary shop-to-pantry" onClick={() => setPane('pantry')}>
                      {t('shopping.toPantry')}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                {shop.canWrite && <div className="shop-group-head shop-list-hint">{t('shopping.tapToCheck')}</div>}
                {listGroups.map(({ cat, rows }) => {
                  const head = (
                    <>
                      <Sym emoji={cat.icon} className="shop-head-sym" /> {cat.label}
                      <span className="shop-group-n">{rows.every((r) => leaving.has(r.item.id)) ? '✓' : rows.length}</span>
                    </>
                  );
                  return (
                    <div
                      key={cat.id}
                      data-dept={cat.id}
                      className="shop-group shop-list-group"
                      style={{ ['--cat' as string]: paint(cat.color) }}
                    >
                      {shop.canWrite && !phone ? (
                        <button
                          type="button"
                          className="shop-group-head shop-to-shelf"
                          aria-label={t('shopping.toShelf', { cat: cat.label })}
                          onClick={() => showShelf(cat.id)}
                        >
                          {head}
                        </button>
                      ) : (
                        <div className="shop-group-head">{head}</div>
                      )}
                      <div className="shop-grid big">
                        {rows.map(({ entry, item }) => (
                          <button
                            key={item.id}
                            data-item={item.id}
                            disabled={!shop.canWrite}
                            className={`shop-tile on-list ${leaving.has(item.id) ? 'leaving' : ''} ${fresh.has(item.id) ? 'fresh' : ''}`}
                            style={tileStyle(item, paint, catColor)}
                            onClick={(event) => checkOff(entry, item, event.currentTarget)}
                            aria-label={
                              entry.qty > 1
                                ? t('shopping.checkQty', { name: item.name, n: entry.qty })
                                : t('shopping.check', { name: item.name })
                            }
                          >
                            <ItemSym item={item} catIcon={catIcon} />
                            <span className={`shop-name ${nameSize(item.name)}`}>{item.name}</span>
                            {entry.qty > 1 && <span className="shop-qty">×{entry.qty}</span>}
                            <span className="shop-check" aria-hidden>
                              ✓
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
          {undo && (
            <OverlayToast
              tone="ok"
              action={
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (undo.kind === 'one') putBack(undo.entry);
                    else shop.restoreList(undo.entries);
                    window.clearTimeout(undoTimer.current);
                    setUndo(null);
                  }}
                >
                  {t('dashboard.undo')}
                </button>
              }
            >
              {undo.kind === 'one' ? (
                <>
                  <strong>{undo.name}</strong> {t('shopping.checked')}
                </>
              ) : (
                t('shopping.removed', { n: undo.entries.length })
              )}
            </OverlayToast>
          )}
        </section>

        {/* ---------------------------------------------------- pantry */}
        {shop.canWrite && (
          <section className={`view shop-pantry ${editMode ? 'editing' : ''}`} data-size={pantrySize} aria-label={t('shopping.pantry')}>
            <div className="shop-pane-head">
              <h2>{t('shopping.pantry')}</h2>
              <div className="shop-search">
                <span aria-hidden>🔍</span>
                <input
                  type="search"
                  value={query}
                  placeholder={t('shopping.search')}
                  onChange={(e) => setQuery(e.target.value)}
                  enterKeyHint="search"
                />
                {query && (
                  <button className="shop-search-clear" onClick={() => setQuery('')} aria-label={t('shopping.clearSearch')}>
                    ×
                  </button>
                )}
              </div>
              <div className="shop-zoom" role="group" aria-label={t('shopping.pantrySize')}>
                <button
                  type="button"
                  className="btn shop-zoom-btn"
                  onClick={() => setPantrySize((cur) => stepPantrySize(cur, -1))}
                  disabled={pantrySize === 'dense'}
                  aria-label={t('shopping.zoomOut')}
                  title={t('shopping.zoomOut')}
                >
                  −
                </button>
                <button
                  type="button"
                  className="btn shop-zoom-btn"
                  onClick={() => setPantrySize((cur) => stepPantrySize(cur, 1))}
                  disabled={pantrySize === 'normal'}
                  aria-label={t('shopping.zoomIn')}
                  title={t('shopping.zoomIn')}
                >
                  +
                </button>
              </div>
              {!shop.family && (
                <button
                  type="button"
                  className="btn"
                  aria-label={t('prepping.scanBarcodeBtn')}
                  title={t('prepping.scanBarcodeBtn')}
                  onClick={() => {
                    setScanErr(null);
                    setScanOpen(true);
                  }}
                >
                  {t('prepping.scanBarcodeShort')}
                </button>
              )}
              {!shop.family && (
                <button className={`btn ${editMode ? 'primary' : ''}`} onClick={() => setEditMode((v) => !v)}>
                  {editMode ? t('common.done') : t('common.edit')}
                </button>
              )}
            </div>
            <nav className="filterbar shop-cats" aria-label={t('shopping.categories_')}>
              <button className={`chip all ${allCats ? 'on' : ''}`} aria-pressed={allCats} onClick={() => setCats([])}>
                {t('common.all')}
              </button>
              {filterCats.map((c) => {
                const toggle = () => setCats((cur) => (cur.includes(c.id) ? cur.filter((x) => x !== c.id) : [...cur, c.id]));
                return (
                  <CategoryChip
                    key={c.id}
                    cat={c}
                    active={cats.includes(c.id)}
                    dimmed={!allCats && !cats.includes(c.id)}
                    onTap={multi ? toggle : () => setCats((cur) => (cur.length === 1 && cur[0] === c.id ? [] : [c.id]))}
                    onLongPress={toggle}
                  />
                );
              })}
              <button className={`chip ${multi ? 'on' : ''}`} aria-pressed={multi} onClick={() => setMulti(!multi)}>
                {t('shopping.multiple')}
              </button>
              {listCount > 0 && !editMode && (
                <button className="chip" onClick={() => setQuantities(true)}>
                  {t('shopping.quantities')}
                </button>
              )}
            </nav>
            {editMode && (
              <div className="shop-edit-hint">
                {t('shopping.editHint')}
                {shop.hidden.length > 0 && (
                  <button className="link" onClick={() => shop.unhideAll()}>
                    {t('shopping.unhide', { n: shop.hidden.length })}
                  </button>
                )}
              </div>
            )}
            <div className="shop-scroll" ref={pantryScrollRef}>
              {frequent.length > 0 && (
                <div className="shop-group">
                  <div className="shop-group-head">
                    <span aria-hidden>⭐</span> {t('shopping.frequent')}
                  </div>
                  <div className="shop-grid">
                    {frequent.map((item) => (
                      <PantryTile
                        key={item.id}
                        item={item}
                        qty={qtyById.get(item.id) ?? 0}
                        editMode={false}
                        catColor={catColor}
                        catIcon={catIcon}
                        onTap={tapPantry}
                        onLess={(id, qty) => shop.setQty(id, qty)}
                      />
                    ))}
                  </div>
                </div>
              )}
              {shop.family && q && !exact && query.trim().length <= 80 && (
                <button
                  className="shop-quick-add"
                  onClick={() => {
                    if (shop.addFamilyProduct(query)) setQuery('');
                  }}
                >
                  {t('familyPilot.product', { name: query.trim() })}
                </button>
              )}
              {!shop.family && q && !exact && (
                <button className="shop-quick-add" onClick={() => setCreating({ name: query.trim(), cat: 'other' })}>
                  <span className="shop-emoji" aria-hidden>
                    ＋
                  </span>
                  {t('shopping.createFromQuery', { query: query.trim() })}
                </button>
              )}
              {pantryGroups.map(({ cat, items: catItems }) => (
                <div key={cat.id} data-dept={cat.id} className="shop-group" style={{ ['--cat' as string]: paint(cat.color) }}>
                  <div className="shop-group-head">
                    <Sym emoji={cat.icon} className="shop-head-sym" /> {cat.label}
                  </div>
                  <div className="shop-grid">
                    {catItems.map((item) => (
                      <PantryTile
                        key={item.id}
                        item={item}
                        qty={qtyById.get(item.id) ?? 0}
                        editMode={editMode}
                        catColor={catColor}
                        catIcon={catIcon}
                        onTap={tapPantry}
                        onLess={(id, qty) => shop.setQty(id, qty)}
                      />
                    ))}
                    {!shop.family && !q && CATEGORIES.some((b) => b.id === cat.id) && (
                      <button
                        className="shop-tile add"
                        onClick={() => setCreating({ name: '', cat: cat.id as CategoryId })}
                        aria-label={t('shopping.newIn', { cat: cat.label })}
                      >
                        <span className="shop-emoji" aria-hidden>
                          ＋
                        </span>
                        <span className="shop-name">{t('shopping.new')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {!shop.family && !q && !pantryGroups.some((g) => g.cat.id === 'other') && !editMode && (
                <button className="shop-quick-add" onClick={() => setCreating({ name: '', cat: 'other' })}>
                  <span className="shop-emoji" aria-hidden>
                    ＋
                  </span>
                  {t('shopping.createOwn')}
                </button>
              )}
            </div>
          </section>
        )}
      </div>
      {scanOpen && (
        <BarcodeScanModal
          mode="barcode"
          title={t('prepping.scanBarcodeTitle')}
          hint={t('prepping.scanBarcodeHint')}
          manualLabel={t('prepping.barcodeInputLabel')}
          manualPlaceholder="4001724819806"
          confirmLabel={t('prepping.barcodeLookupBtn')}
          busy={scanBusy}
          error={scanErr}
          onDetected={(code) => void handleBarcode(code)}
          onClose={() => {
            setScanOpen(false);
            setScanErr(null);
          }}
        />
      )}
      {creating && (
        <ItemEditor
          initial={creating}
          onClose={() => setCreating(null)}
          onSave={(name, emoji, cat) => {
            const existing = items.find((i) => norm(i.name) === norm(name));
            const item = existing ?? shop.createAndAdd(name, emoji, cat);
            if (!item) return;
            const isNew = !qtyById.has(item.id);
            if (existing) shop.add(item.id);
            if (isNew) markFresh(item.id);
            setCreating(null);
            setQuery('');
          }}
        />
      )}
      {cartOpen && inCart.length > 0 && (
        <Modal label={t('shopping.cart')} onClose={() => setCartOpen(false)}>
          <div className="modal shop-editor">
            <h2>{t('shopping.cart')}</h2>
            <p className="muted">{t('shopping.cartHint')}</p>
            <div className="shop-grid shop-cart-items">
              {inCart.map((entry) => {
                const item = itemById.get(entry.itemId)!;
                return (
                  <button
                    key={`${entry.itemId}-${entry.addedAt}`}
                    type="button"
                    className="shop-tile"
                    style={tileStyle(item, paint, catColor)}
                    aria-label={t('shopping.putBack', { name: item.name })}
                    onClick={() => putBack(entry)}
                  >
                    <ItemSym item={item} catIcon={catIcon} />
                    <span className={`shop-name ${nameSize(item.name)}`}>{item.name}</span>
                    {entry.qty > 1 && <span className="shop-qty">×{entry.qty}</span>}
                  </button>
                );
              })}
            </div>
            <button className="btn primary" onClick={() => setCartOpen(false)}>
              {t('common.done')}
            </button>
          </div>
        </Modal>
      )}
      {quantities && shop.canWrite && (
        <Modal label={t('shopping.quantities')} onClose={() => setQuantities(false)}>
          <div className="modal shop-editor shop-quantities">
            <h2>{t('shopping.quantities')}</h2>
            {listed.map(({ item, entry }) => (
              <div className="shop-quantity-row" key={item.id}>
                <span>{item.name}</span>
                <button
                  className="icon-btn"
                  disabled={entry.qty <= 1}
                  aria-label={t('shopping.oneLess', { name: item.name })}
                  onClick={() => shop.setQty(item.id, entry.qty - 1, entry.qty)}
                >
                  −
                </button>
                <output>{entry.qty}</output>
                <button
                  className="icon-btn"
                  disabled={entry.qty >= 99}
                  aria-label={t('shopping.oneMore', { name: item.name, n: entry.qty })}
                  onClick={() => shop.add(item.id)}
                >
                  +
                </button>
              </div>
            ))}
            <button className="btn primary" onClick={() => setQuantities(false)}>
              {t('common.done')}
            </button>
          </div>
        </Modal>
      )}
      {confirmClear && (
        <ConfirmDialog
          title={clearCount && retained ? t('shopping.clearVisible', { n: clearCount }) : t('shopping.clearTitle')}
          confirmLabel={clearCount && retained ? t('shopping.removeCount', { n: clearCount }) : t('shopping.clearConfirmBtn')}
          confirmDisabled={!clearCount}
          busy={clearing}
          onConfirm={clearAll}
          onClose={() => setConfirmClear(null)}
        >
          {clearFailed || (!clearCount && !clearing) ? (
            <p role="alert">{t('shopping.clearFailed')}</p>
          ) : (
            <p>{retained ? t('shopping.retained', { n: retained }) : t('shopping.clearConfirm', { n: clearCount })}</p>
          )}
        </ConfirmDialog>
      )}
      {confirmItem && (
        <ConfirmDialog
          title={confirmItem.name}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            shop.removeItem(confirmItem);
            setConfirmItem(null);
          }}
          onClose={() => setConfirmItem(null)}
        >
          <p>{t(confirmItem.custom ? 'shopping.confirmDelete' : 'shopping.confirmHide', { name: confirmItem.name })}</p>
        </ConfirmDialog>
      )}
      {fullscreen && listCount > 0 && <FullscreenList groups={listGroups} count={listCount} onClose={() => setFullscreen(false)} />}
    </>
  );
}

/** Clean, high-contrast full-screen shopping list designed for taking a quick phone photo. */
function FullscreenList({
  groups,
  count,
  onClose,
}: {
  groups: { cat: DisplayCategory; rows: { entry: ListEntry; item: ShopItem }[] }[];
  count: number;
  onClose: () => void;
}) {
  const { paint } = useStore();
  const [bodyRef, bodySize] = useSize<HTMLDivElement>();
  const plan = useMemo(
    () => planFullscreenLayout(groups, (g) => g.rows.length, bodySize.width, bodySize.height),
    [groups, bodySize.width, bodySize.height],
  );
  return (
    <Modal onClose={onClose} layerClass="modal-backdrop shop-fs-backdrop" label={t('shopping.title')}>
      <div className={`modal shop-fs density-${plan.density}`}>
        <div className="shop-fs-head">
          <h2>{t('shopping.title')}</h2>
          <span className="shop-count">{count}</span>
          <span className="board-spacer" />
          <button className="btn primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
        <div className="shop-fs-body" ref={bodyRef}>
          <div className="shop-fs-cols" style={{ gridTemplateColumns: `repeat(${Math.max(1, plan.cols.length)}, minmax(0, 1fr))` }}>
            {plan.cols.map((col, ci) => (
              <div key={ci} className="shop-fs-col">
                {col.map(({ cat, rows }) => (
                  <section key={cat.id} className="shop-fs-group" style={{ ['--cat' as string]: paint(cat.color) }}>
                    <header className="shop-fs-group-head">
                      <Sym emoji={cat.icon} className="shop-head-sym" />
                      <span>{cat.label}</span>
                      <span className="shop-group-n">{rows.length}</span>
                    </header>
                    <ul className="shop-fs-items">
                      {rows.map(({ entry, item }) => (
                        <li key={item.id} className="shop-fs-item">
                          <span className="shop-fs-sym">
                            <Sym emoji={item.emoji} fallback={cat.icon} />
                          </span>
                          <span className="shop-fs-name">{item.name}</span>
                          {entry.qty > 1 && <span className="shop-fs-qty">×{entry.qty}</span>}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function PantryTile({
  item,
  qty,
  editMode,
  catColor,
  catIcon,
  onTap,
  onLess,
}: {
  item: ShopItem;
  qty: number;
  editMode: boolean;
  catColor: Map<string, string>;
  catIcon: Map<string, string>;
  onTap: (item: ShopItem, tile: HTMLElement) => void;
  onLess: (itemId: string, qty: number) => void;
}) {
  const { paint } = useStore();
  return (
    <div className="shop-tile-wrap">
      <button
        className={`shop-tile ${qty > 0 ? 'picked' : ''} ${editMode ? 'removable' : ''}`}
        style={tileStyle(item, paint, catColor)}
        onClick={(event) => onTap(item, event.currentTarget)}
        aria-label={
          editMode
            ? t('shopping.removeItem', { name: item.name })
            : qty > 0
              ? t('shopping.oneMore', { name: item.name, n: qty })
              : t('shopping.addToList', { name: item.name })
        }
      >
        <ItemSym item={item} catIcon={catIcon} />
        <span className={`shop-name ${nameSize(item.name)}`}>{item.name}</span>
        {!editMode && qty > 0 && <span className="shop-qty">{qty > 1 ? `×${qty}` : '✓'}</span>}
        {editMode && (
          <span className="shop-remove" aria-hidden>
            ×
          </span>
        )}
      </button>
      {!editMode && qty > 0 && (
        <button className="shop-less" onClick={() => onLess(item.id, qty - 1)} aria-label={t('shopping.oneLess', { name: item.name })}>
          −
        </button>
      )}
    </div>
  );
}

function ItemEditor({
  initial,
  onSave,
  onClose,
}: {
  initial: { name: string; cat: CategoryId };
  onSave: (name: string, emoji: string, cat: CategoryId) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [cat, setCat] = useState<CategoryId>(initial.cat);
  const [emoji, setEmoji] = useState(() => CATEGORIES.find((c) => c.id === initial.cat)?.icon ?? '🛒');
  const ref = useRef<HTMLInputElement>(null);
  const { paint } = useStore();
  useEffect(() => ref.current?.focus(), []);
  const valid = name.trim().length > 0;
  const save = () => valid && onSave(name.trim(), emoji, cat);

  return (
    <Modal onClose={onClose} label={t('shopping.newItem')}>
      <div className="modal shop-editor" style={{ ['--cat' as string]: paint(fallbackCatColor.get(cat)) }}>
        <div className="shop-editor-preview" style={{ ['--cat' as string]: paint(fallbackCatColor.get(cat)) }}>
          <span className="shop-emoji">
            <Sym emoji={emoji} />
          </span>
          <input
            ref={ref}
            value={name}
            maxLength={40}
            placeholder={t('shopping.itemName')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
          />
        </div>
        <div className="shop-editor-section">
          <div className="muted small">{t('shopping.picture')}</div>
          <div className="shop-emoji-grid">
            {EMOJI_CHOICES.map((e) => (
              <button key={e} className={emoji === e ? 'on' : ''} onClick={() => setEmoji(e)} aria-pressed={emoji === e} aria-label={e}>
                <Sym emoji={e} />
              </button>
            ))}
          </div>
        </div>
        <div className="shop-editor-section">
          <div className="muted small">{t('shopping.where')}</div>
          <div className="shop-editor-cats">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                className={`chip ${cat === c.id ? 'on' : 'off'}`}
                style={{ paddingLeft: 12, borderColor: cat === c.id ? paint(c.color) : undefined }}
                aria-pressed={cat === c.id}
                onClick={() => setCat(c.id)}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className="modal-actions shop-editor-actions">
          <span className="board-spacer" />
          <button className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" onClick={save} disabled={!valid}>
            {t('shopping.onList')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
