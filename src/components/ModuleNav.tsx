import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Modal, useModalClose } from './Modal';
import { useGamesSettings } from '../games/store';
import { useStore } from '../store';
import { externalWappIconName, GlyphIcon, Icon } from './Icon';
import { useIsPhone } from '../lib/hooks';
import { haptic } from '../lib/haptics';
import { arrayOf, persisted, usePersisted } from '../lib/persisted';
import { capabilities } from '../native/platform';
import { t, useLanguage } from '../i18n';
import { pickLocalized } from '../modules/manifest';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, toMiniAppModuleId } from '../modules/registry';

export type BuiltInModuleId =
  | 'dashboard'
  | 'calendar'
  | 'myday'
  | 'timetable'
  | 'pinboard'
  | 'shopping'
  | 'birthdays'
  | 'meds'
  | 'waste'
  | 'cycle'
  | 'meals'
  | 'training'
  | 'study'
  | 'timer'
  | 'departures'
  | 'finance'
  | 'prepping'
  | 'cleaning'
  | 'reminders'
  | 'pets'
  | 'health'
  | 'flatshare'
  | 'weather'
  | 'frame'
  | 'games'
  | 'apps';
export type ModuleId = BuiltInModuleId | `miniapp:${string}`;

/**
 * Core navigation targets (Dashboard, Calendar, My Day, and Android Launcher on supported devices) stay pinned.
 * Installed Wapps can be reordered in Settings or by dragging their navigation buttons on tablets.
 */
const MODULE_ICONS: [BuiltInModuleId, string][] = [
  ['dashboard', '🏠'],
  ['calendar', '📅'],
  ['myday', '⭕'],
  ['timetable', '🎒'],
  ['pinboard', '📌'],
  ['shopping', '🛒'],
  ['birthdays', '🎂'],
  ['meds', '💊'],
  ['waste', '🗑️'],
  ['cycle', '🌸'],
  ['meals', '🍽️'],
  ['training', '🏋️'],
  ['study', '🎓'],
  ['timer', '⏱️'],
  ['departures', '🚆'],
  ['finance', '💶'],
  ['prepping', '🛡️'],
  ['cleaning', '🧽'],
  ['reminders', '🔔'],
  ['pets', '🐾'],
  ['health', '🩺'],
  ['flatshare', '🔑'],
  ['weather', '⛅'],
  ['frame', '🖼️'],
  ['games', '🎲'],
  ...(capabilities.appLauncher ? [['apps', '🤖'] as [BuiltInModuleId, string]] : []),
];

export const MODULES: { id: BuiltInModuleId; label: string; icon: string }[] = MODULE_ICONS.map(([id, icon]) => ({
  id,
  icon,
  get label() {
    return t(`nav.${id}`);
  },
}));

const ORDER_KEY = 'fc.moduleOrder';
const PINNED: readonly BuiltInModuleId[] = capabilities.appLauncher
  ? ['dashboard', 'calendar', 'myday', 'apps']
  : ['dashboard', 'calendar', 'myday'];
const isPinned = (id: ModuleId) => id === 'dashboard' || id === 'calendar' || id === 'myday' || (capabilities.appLauncher && id === 'apps');
const SORTABLE: BuiltInModuleId[] = MODULES.filter((m) => !isPinned(m.id)).map((m) => m.id);
const MINIAPP_ORDER_RE = /^miniapp:[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const HOLD_MS = 380;

const isValidOrderEntry = (id: unknown): id is ModuleId =>
  typeof id === 'string' && (SORTABLE.includes(id as BuiltInModuleId) || MINIAPP_ORDER_RE.test(id));

export const moduleOrderStore = persisted<ModuleId[]>(ORDER_KEY, (raw) => {
  const known = arrayOf(raw, isValidOrderEntry);
  // modules added later go to the end
  return [...new Set([...known, ...SORTABLE])];
});
const orderStore = moduleOrderStore;
export const setModuleOrder = (order: ModuleId[]) => orderStore.set(order);

/** Moves a sortable module up/left (-1) or down/right (+1) among visible modules in the order store. */
export function moveModuleInOrder(id: ModuleId, dir: -1 | 1, candidates: readonly ModuleId[]): void {
  const current = orderStore.get();
  const full = [...new Set([...current, ...candidates])];
  const visible = full.filter((x) => candidates.includes(x));
  const vi = visible.indexOf(id);
  const vj = vi + dir;
  if (vi < 0 || vj < 0 || vj >= visible.length) return;
  const targetId = visible[vj];
  const a = full.indexOf(id);
  const b = full.indexOf(targetId);
  if (a < 0 || b < 0) return;
  const next = [...full];
  [next[a], next[b]] = [next[b], next[a]];
  orderStore.set(next);
}

/** Moves a sortable module to a target index among visible candidates in a single atomic store update. */
export function moveModuleToIndex(id: ModuleId, targetIndex: number, candidates: readonly ModuleId[]): void {
  const current = orderStore.get();
  const full = [...new Set([...current, ...candidates])];
  const visible = full.filter((x) => candidates.includes(x));
  const from = visible.indexOf(id);
  const clampedTo = Math.max(0, Math.min(visible.length - 1, targetIndex));
  if (from < 0 || from === clampedTo) return;
  const reorderedVisible = [...visible];
  const [moved] = reorderedVisible.splice(from, 1);
  reorderedVisible.splice(clampedTo, 0, moved);
  let vi = 0;
  orderStore.set(full.map((entry) => (candidates.includes(entry) ? reorderedVisible[vi++] : entry)));
}

/** position of a module in the navigation as the user sorted it */
export const navIndex = (id: ModuleId) => {
  const pinnedIdx = PINNED.indexOf(id as BuiltInModuleId);
  if (pinnedIdx >= 0) return pinnedIdx;
  const idx = orderStore.get().indexOf(id);
  return idx >= 0 ? idx + PINNED.length : orderStore.get().length + PINNED.length;
};

interface Drag {
  id: ModuleId;
  pointerId: number;
  startX: number;
  startY: number;
  /** pointer position inside the button when the drag started */
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  active: boolean;
  timer?: number;
}

/**
 * App switcher (DESIGN_SYSTEM §2):
 * - Tablet: side rail with pinned core (Overview, Calendar, My Day, optional Android Launcher), independently scrolling active Wapps, and pinned Store button.
 * - Phone: fixed, non-scrolling bottom bar with 4 (PWA) or 5 (Android Launcher) targets + compact Wapps bottom sheet.
 */
export function ModuleNav({
  active,
  onSelect,
  onPreload,
  onOpenStore,
}: {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  onPreload?: (id: ModuleId) => void;
  onOpenStore?: () => void;
}) {
  const order = usePersisted(orderStore);
  const games = useGamesSettings();
  const { settings } = useStore();
  const miniApps = useMiniApps();
  const lang = useLanguage();
  const isPhone = useIsPhone();
  const [dragging, setDragging] = useState<ModuleId | null>(null);
  const [wappsSheetOpen, setWappsSheetOpen] = useState(false);
  const [sheetDragging, setSheetDragging] = useState<ModuleId | null>(null);
  const drag = useRef<Drag | null>(null);
  const sheetDrag = useRef<Drag | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sheetGridRef = useRef<HTMLDivElement>(null);
  const wappsBtnRef = useRef<HTMLButtonElement>(null);
  const btns = useRef(new Map<ModuleId, HTMLButtonElement>());
  const sheetBtns = useRef(new Map<ModuleId, HTMLButtonElement>());
  const swallowClick = useRef(false);
  const sheetSwallowClick = useRef(false);

  /** moves the dragged button under the pointer (relative to its slot in the current order) */
  const place = () => {
    const d = drag.current;
    const el = d && btns.current.get(d.id);
    if (!d || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${d.x - d.grabX - r.left}px, ${d.y - d.grabY - r.top}px) scale(1.08)`;
  };
  const placeSheet = () => {
    const d = sheetDrag.current;
    const el = d && sheetBtns.current.get(d.id);
    if (!d || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${d.x - d.grabX - r.left}px, ${d.y - d.grabY - r.top}px) scale(1.06)`;
  };
  useLayoutEffect(() => {
    place();
    placeSheet();
  }, [order]);

  const vertical = () => (navRef.current ? getComputedStyle(navRef.current).flexDirection === 'column' : !isPhone);

  const start = (d: Drag) => {
    d.active = true;
    swallowClick.current = true;
    const el = btns.current.get(d.id);
    try {
      el?.setPointerCapture(d.pointerId);
    } catch {
      // ignore if pointer already ended
    }
    navigator.vibrate?.(10);
    setDragging(d.id);
    place();
  };

  const finish = () => {
    const d = drag.current;
    if (d?.timer) window.clearTimeout(d.timer);
    if (d) {
      const el = btns.current.get(d.id);
      if (el) el.style.transform = '';
    }
    drag.current = null;
    setDragging(null);
  };

  // Block page scrolling / pull-to-refresh ONLY while a button is actively being dragged (never during normal scroll!)
  useEffect(() => {
    if (!dragging) return;
    const nav = navRef.current;
    if (!nav) return;
    const block = (e: TouchEvent) => {
      if (drag.current?.active) e.preventDefault();
    };
    nav.addEventListener('touchmove', block, { passive: false });
    return () => nav.removeEventListener('touchmove', block);
  }, [dragging]);

  useEffect(() => {
    if (!sheetDragging) return;
    const grid = sheetGridRef.current;
    if (!grid) return;
    const block = (e: TouchEvent) => {
      if (sheetDrag.current?.active) e.preventDefault();
    };
    grid.addEventListener('touchmove', block, { passive: false });
    return () => grid.removeEventListener('touchmove', block);
  }, [sheetDragging]);

  const startSheetDrag = (d: Drag) => {
    d.active = true;
    sheetSwallowClick.current = true;
    const el = sheetBtns.current.get(d.id);
    try {
      el?.setPointerCapture(d.pointerId);
    } catch {
      // ignore if pointer already ended
    }
    haptic('tap');
    navigator.vibrate?.(12);
    setSheetDragging(d.id);
    placeSheet();
  };

  const finishSheetDrag = () => {
    const d = sheetDrag.current;
    if (d?.timer) window.clearTimeout(d.timer);
    if (d) {
      const el = sheetBtns.current.get(d.id);
      if (el) el.style.transform = '';
    }
    sheetDrag.current = null;
    setSheetDragging(null);
  };

  // Returning from the tablet rail starts with a closed sheet.
  if (!isPhone && wappsSheetOpen) setWappsSheetOpen(false);

  const closeRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (wappsSheetOpen) closeRef.current?.focus({ preventScroll: true });
  }, [wappsSheetOpen]);

  const onPointerDown = (id: ModuleId) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse') onPreload?.(id);
    if (isPinned(id) || e.button !== 0) return;
    swallowClick.current = false;
    const r = e.currentTarget.getBoundingClientRect();
    const d: Drag = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      grabX: e.clientX - r.left,
      grabY: e.clientY - r.top,
      x: e.clientX,
      y: e.clientY,
      active: false,
    };
    if (e.pointerType !== 'mouse') {
      d.timer = window.setTimeout(() => drag.current === d && start(d), HOLD_MS);
    } else {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    drag.current = d;
  };

  const onPointerMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.active) {
      const dist = Math.hypot(d.x - d.startX, d.y - d.startY);
      if (e.pointerType === 'mouse' ? dist > 6 : false) start(d);
      else if (dist > 10) finish();
      return;
    }
    place();
    const v = vertical();
    const pos = v ? d.y : d.x;
    const others = order.filter((id) => id !== d.id);
    let idx = 0;
    for (const id of others) {
      const r = btns.current.get(id)?.getBoundingClientRect();
      if (r && pos > (v ? r.top + r.height / 2 : r.left + r.width / 2)) idx++;
    }
    const next = [...others];
    next.splice(idx, 0, d.id);
    if (next.join() !== order.join()) setModuleOrder(next);
  };

  // Core (`dashboard`, `calendar`, `myday`, optional `apps`) + active Wapps in configured order
  const extItems = miniApps.installed.map((app) => ({
    id: toMiniAppModuleId(app.manifest.id),
    icon: app.manifest.icon,
    label: pickLocalized(app.manifest.name, app.manifest.id, lang),
    external: true as const,
  }));
  const allById = new Map<ModuleId, { id: ModuleId; icon: string; label: string; external?: boolean }>([
    ...MODULES.map((m) => [m.id, m] as const),
    ...extItems.map((m) => [m.id, m] as const),
  ]);
  const isEnabled = (id: ModuleId) => isAnyModuleEnabled(id, settings.schoolEnabled, games.enabled, miniApps);
  const dashboardItem = allById.get('dashboard');
  const calendarItem = allById.get('calendar');
  const mydayItem = allById.get('myday');
  const appsItem = capabilities.appLauncher && isEnabled('apps') ? allById.get('apps') : undefined;
  const orderedIds: ModuleId[] = [...new Set([...order, ...extItems.map((m) => m.id)])].filter((id) => !isPinned(id));
  const sortableItems = orderedIds
    .map((id) => allById.get(id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m))
    .filter((m) => isEnabled(m.id));

  const pinnedItems = [dashboardItem, calendarItem, mydayItem, appsItem].filter(Boolean) as NonNullable<typeof dashboardItem>[];
  const totalCount = pinnedItems.length + sortableItems.length + (onOpenStore ? 1 : 0);
  const compact = totalCount > 9;

  // Keep nav bar visual state in sync when the active module changes programmatically
  const prevActiveRef = useRef<ModuleId>(active);
  useEffect(() => {
    const prev = prevActiveRef.current;
    prevActiveRef.current = active;
    const prevBtn = prev !== active ? btns.current.get(prev) : undefined;
    const clearStaleFocus = () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLButtonElement && navRef.current?.contains(focused) && focused.dataset.module !== active) {
        focused.blur();
      }
    };
    clearStaleFocus();
    let releaseHoverRaf = 0;
    if (prevBtn) {
      prevBtn.blur();
      prevBtn.style.pointerEvents = 'none';
      releaseHoverRaf = window.requestAnimationFrame(() => {
        prevBtn.style.pointerEvents = '';
      });
    }
    const raf = window.requestAnimationFrame(clearStaleFocus);
    const onWinFocus = () => clearStaleFocus();
    const onVis = () => {
      if (document.visibilityState === 'visible') clearStaleFocus();
    };
    window.addEventListener('focus', onWinFocus);
    document.addEventListener('visibilitychange', onVis);
    if (active === 'dashboard') {
      scrollRef.current?.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
    return () => {
      window.cancelAnimationFrame(raf);
      if (releaseHoverRaf) window.cancelAnimationFrame(releaseHoverRaf);
      if (prevBtn) prevBtn.style.pointerEvents = '';
      window.removeEventListener('focus', onWinFocus);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [active]);

  useEffect(() => {
    if (isPhone) return;
    const el = scrollRef.current;
    if (!el) return;
    let raf = 0;
    const sync = () => {
      raf = 0;
      let next = 'none';
      const overflow = el.scrollHeight - el.clientHeight > 6;
      if (overflow) {
        const atTop = el.scrollTop <= 6;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 6;
        next = !atTop && !atBottom ? 'both' : !atTop ? 'top' : !atBottom ? 'bottom' : 'none';
      }
      if (el.dataset.edge !== next) el.dataset.edge = next;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync);
    };
    sync();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [sortableItems.length, isPhone]);

  if (isPhone) {
    const isWappActive = !isPinned(active);
    const wappsHighlighted = wappsSheetOpen || isWappActive;
    const visibleSortableIds = sortableItems.map((m) => m.id);
    const closeSheet = (restoreFocus = true) => {
      finishSheetDrag();
      setWappsSheetOpen(false);
      if (restoreFocus) wappsBtnRef.current?.focus();
    };

    const onSheetTilePointerDown = (id: ModuleId) => (e: RPointerEvent<HTMLButtonElement>) => {
      onPreload?.(id);
      if (sortableItems.length < 2 || e.button !== 0) return;
      sheetSwallowClick.current = false;
      const r = e.currentTarget.getBoundingClientRect();
      const d: Drag = {
        id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        grabX: e.clientX - r.left,
        grabY: e.clientY - r.top,
        x: e.clientX,
        y: e.clientY,
        active: false,
      };
      if (e.pointerType !== 'mouse') {
        d.timer = window.setTimeout(() => sheetDrag.current === d && startSheetDrag(d), HOLD_MS);
      } else {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      sheetDrag.current = d;
    };

    const onSheetTilePointerMove = (e: RPointerEvent<HTMLButtonElement>) => {
      const d = sheetDrag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (!d.active) {
        const dist = Math.hypot(d.x - d.startX, d.y - d.startY);
        if (e.pointerType === 'mouse' ? dist > 6 : false) startSheetDrag(d);
        else if (dist > 10) finishSheetDrag();
        return;
      }
      placeSheet();
      let bestIdx = -1;
      let bestDist = Infinity;
      visibleSortableIds.forEach((id, i) => {
        const el = sheetBtns.current.get(id);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dist = Math.hypot(d.x - cx, d.y - cy);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      });
      if (bestIdx >= 0 && visibleSortableIds[bestIdx] !== d.id) {
        moveModuleToIndex(d.id, bestIdx, visibleSortableIds);
      }
    };

    const sheet =
      wappsSheetOpen && typeof document !== 'undefined'
        ? createPortal(
            <Modal layerClass="wapps-sheet-backdrop" label={t('nav.wapps')} onClose={() => closeSheet()}>
              <div
                className="wapps-sheet"
                onKeyDown={(e) => {
                  if (e.key !== 'Tab') return;
                  const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
                  const first = buttons[0];
                  const last = buttons[buttons.length - 1];
                  if (e.target === (e.shiftKey ? first : last)) {
                    e.preventDefault();
                    (e.shiftKey ? last : first).focus();
                  }
                }}
              >
                <div className="wapps-sheet-head">
                  <span className="wapps-sheet-handle" aria-hidden />
                  <div className="wapps-sheet-title-row">
                    <h2>{t('nav.wapps')}</h2>
                    <div className="wapps-sheet-head-actions">
                      <SheetCloseButton ref={closeRef} onClose={closeSheet} />
                      {onOpenStore && sortableItems.length > 0 && (
                        <button
                          type="button"
                          className="btn primary wapps-sheet-add"
                          onClick={() => {
                            haptic('tap');
                            closeSheet(false);
                            onOpenStore();
                          }}
                        >
                          <GlyphIcon glyph="+" name="wappPlus" />
                          <span>{t('nav.addWapp')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {sortableItems.length > 1 && <p className="wapps-sheet-hint muted small">{t('nav.sortHint')}</p>}
                </div>
                {sortableItems.length === 0 ? (
                  <div className="wapps-sheet-empty">
                    <p className="muted">{t('nav.noActiveWapps')}</p>
                    {onOpenStore && (
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => {
                          closeSheet(false);
                          onOpenStore();
                        }}
                      >
                        {t('nav.addWapp')}
                      </button>
                    )}
                  </div>
                ) : (
                  <div ref={sheetGridRef} className={`wapps-sheet-grid ${sheetDragging ? 'sorting' : ''}`}>
                    {sortableItems.map((m) => {
                      const current = active === m.id;
                      const lifted = sheetDragging === m.id;
                      return (
                        <button
                          key={m.id}
                          ref={(el) => {
                            if (el) sheetBtns.current.set(m.id, el);
                            else sheetBtns.current.delete(m.id);
                          }}
                          type="button"
                          className={`wapps-sheet-tile ${current ? 'active' : ''} ${lifted ? 'lifted' : ''}`}
                          data-module={m.id}
                          aria-current={current ? 'page' : undefined}
                          title={sortableItems.length > 1 ? t('nav.sortHint') : m.label}
                          onPointerDown={onSheetTilePointerDown(m.id)}
                          onPointerMove={onSheetTilePointerMove}
                          onPointerUp={finishSheetDrag}
                          onPointerCancel={finishSheetDrag}
                          onContextMenu={(e) => e.preventDefault()}
                          onClick={() => {
                            if (sheetSwallowClick.current) {
                              sheetSwallowClick.current = false;
                              return;
                            }
                            haptic('tap');
                            setWappsSheetOpen(false);
                            onSelect(m.id);
                          }}
                        >
                          <span className="wapps-sheet-icon-box">
                            <span className="ui-glyph" aria-hidden>
                              {m.icon}
                            </span>
                            <Icon name={isMiniAppModuleId(m.id) ? externalWappIconName(miniAppIdOf(m.id)) : m.id} />
                          </span>
                          <span className="wapps-sheet-label">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </Modal>,
            document.body,
          )
        : null;

    return (
      <>
        <nav ref={navRef} className="module-nav module-nav-phone" aria-label={t('app.sections')}>
          <button
            type="button"
            className={`phone-nav-btn ${active === 'dashboard' && !wappsSheetOpen ? 'active' : ''}`}
            data-module="dashboard"
            aria-label={t('nav.dashboard')}
            aria-current={active === 'dashboard' ? 'page' : undefined}
            onClick={() => {
              haptic('tap');
              setWappsSheetOpen(false);
              onSelect('dashboard');
            }}
          >
            <GlyphIcon glyph="🏠" name="home" />
            <span className="phone-nav-label">{t('nav.dashboard')}</span>
          </button>

          <button
            type="button"
            className={`phone-nav-btn ${active === 'calendar' && !wappsSheetOpen ? 'active' : ''}`}
            data-module="calendar"
            aria-label={t('nav.calendar')}
            aria-current={active === 'calendar' ? 'page' : undefined}
            onPointerDown={() => onPreload?.('calendar')}
            onClick={() => {
              haptic('tap');
              setWappsSheetOpen(false);
              onSelect('calendar');
            }}
          >
            <GlyphIcon glyph="📅" name="calendar" />
            <span className="phone-nav-label">{t('nav.calendar')}</span>
          </button>

          <button
            type="button"
            className={`phone-nav-btn ${active === 'myday' && !wappsSheetOpen ? 'active' : ''}`}
            data-module="myday"
            aria-label={t('nav.myday')}
            aria-current={active === 'myday' ? 'page' : undefined}
            onPointerDown={() => onPreload?.('myday')}
            onClick={() => {
              haptic('tap');
              setWappsSheetOpen(false);
              onSelect('myday');
            }}
          >
            <GlyphIcon glyph="⭕" name="myday" />
            <span className="phone-nav-label">{t('nav.myday')}</span>
          </button>

          {appsItem && (
            <button
              type="button"
              className={`phone-nav-btn ${active === 'apps' && !wappsSheetOpen ? 'active' : ''}`}
              data-module="apps"
              aria-label={appsItem.label}
              aria-current={active === 'apps' ? 'page' : undefined}
              onPointerDown={() => onPreload?.('apps')}
              onClick={() => {
                haptic('tap');
                setWappsSheetOpen(false);
                onSelect('apps');
              }}
            >
              <GlyphIcon glyph="🤖" name="launcherGrid" />
              <span className="phone-nav-label">{appsItem.label}</span>
            </button>
          )}

          <button
            ref={wappsBtnRef}
            type="button"
            className={`phone-nav-btn phone-nav-wapps ${wappsHighlighted ? 'active' : ''}`}
            aria-label={t('nav.wapps')}
            aria-expanded={wappsSheetOpen}
            aria-haspopup="dialog"
            onClick={() => {
              haptic('tap');
              setWappsSheetOpen((v) => !v);
            }}
          >
            <GlyphIcon glyph="▦" name="wappsGrid" />
            <span className="phone-nav-label">{t('nav.wapps')}</span>
          </button>
        </nav>
        {sheet}
      </>
    );
  }

  const renderButton = (m: { id: ModuleId; icon: string; label: string; external?: boolean }) => (
    <button
      key={m.id}
      ref={(el) => {
        if (el) btns.current.set(m.id, el);
        else btns.current.delete(m.id);
      }}
      className={`module-btn ${active === m.id ? 'active' : ''} ${dragging === m.id ? 'lifted' : ''} ${isPinned(m.id) ? 'pinned' : ''}`}
      data-module={m.id}
      aria-label={isPinned(m.id) ? m.label : undefined}
      aria-current={active === m.id ? 'page' : undefined}
      title={isPinned(m.id) ? m.label : t('nav.sortHint')}
      onPointerDown={onPointerDown(m.id)}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (swallowClick.current) {
          swallowClick.current = false;
          return;
        }
        onSelect(m.id);
      }}
    >
      <span className="module-icon ui-glyph" aria-hidden>
        {m.icon}
      </span>
      <Icon name={isMiniAppModuleId(m.id) ? externalWappIconName(miniAppIdOf(m.id)) : m.id} className="module-svg" />
      <span className="module-label">{m.label}</span>
    </button>
  );

  const addButton = onOpenStore ? (
    <button
      type="button"
      className="module-btn module-btn-add"
      aria-label={t('nav.addWapp')}
      title={t('nav.wappStore')}
      onClick={onOpenStore}
    >
      <span className="module-icon ui-glyph" aria-hidden>
        +
      </span>
      <Icon name="wappPlus" className="module-svg" />
    </button>
  ) : null;

  return (
    <nav ref={navRef} className={`module-nav ${dragging ? 'sorting' : ''} ${compact ? 'compact' : ''}`} aria-label={t('app.sections')}>
      <span className="module-nav-label">{t('app.family')}</span>
      <div className="module-nav-pinned">{pinnedItems.map(renderButton)}</div>
      <div ref={scrollRef} className="module-nav-scroll" data-edge="none">
        {sortableItems.map(renderButton)}
      </div>
      {addButton && <div className="module-nav-foot">{addButton}</div>}
    </nav>
  );
}

function SheetCloseButton({ ref, onClose }: { ref: React.Ref<HTMLButtonElement>; onClose: () => void }) {
  const close = useModalClose(onClose);
  return (
    <button ref={ref} type="button" className="icon-btn wapps-sheet-close" aria-label={t('common.close')} onClick={close}>
      <GlyphIcon glyph="✕" name="wappClose" />
    </button>
  );
}
