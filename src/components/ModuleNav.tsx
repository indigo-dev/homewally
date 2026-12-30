import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Modal, useModalClose } from './Modal';
import { useGamesSettings } from '../games/store';
import { useStore } from '../store';
import { externalWappIconName, GlyphIcon, Icon } from './Icon';
import { useIsPhone } from '../lib/hooks';
import { haptic } from '../lib/haptics';
import { navSwipeSteps, steppedWapp } from './frameLayout';
import { arrayOf, persisted, usePersisted } from '../lib/persisted';
import { capabilities } from '../native/platform';
import { t, useLanguage } from '../i18n';
import { pickLocalized } from '../modules/manifest';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, toMiniAppModuleId } from '../modules/registry';
import type { BuiltInModuleId, ModuleId } from '../lib/moduleIds';

export type { BuiltInModuleId, ModuleId } from '../lib/moduleIds';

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
/** Last opened Wapp of this device; it keeps its place in the phone bar while a core view is open. */
const lastWappStore = persisted<ModuleId | null>('fc.lastWapp', (raw) => (isValidOrderEntry(raw) ? raw : null), { syncTabs: false });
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

/** Soft edges show that more Wapps follow. Touches the DOM only when an end is reached or left, never per scroll frame. */
function markRailEdges(scroller: HTMLElement) {
  const rail = scroller.parentElement;
  if (!rail) return;
  const up = scroller.scrollTop > 2;
  const down = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 2;
  const more = up && down ? 'both' : up ? 'up' : down ? 'down' : 'none';
  if (rail.dataset.more !== more) rail.dataset.more = more;
}

interface SheetDrag {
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

interface RailDrag {
  id: ModuleId;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  timer?: number;
  visibleIds: ModuleId[];
  from: number;
  target: number;
  midpoints: number[];
  rowStep: number;
  scrollStart: number;
  edgeTop: number;
  edgeBottom: number;
  edgeSize: number;
  lastFrameTime: number;
  scrollCarry: number;
}

/**
 * App switcher (DESIGN_SYSTEM §2):
 * - Tablet: side rail with pinned core (Overview, Calendar, My Day, optional Android Launcher), independently scrolling active Wapps
 *   and one fixed place at the bottom: "+" while all Wapps fit, otherwise "All" with every Wapp as a tile.
 * - Phone: fixed bottom bar with the core targets and the current Wapp. Swiping the bar changes the Wapp; the grid button opens all of them.
 */
export const ModuleNav = memo(function ModuleNav({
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
  /** Rail only: how the active Wapps fit into the height that is really available. */
  const [railFit, setRailFit] = useState<'normal' | 'compact' | 'more'>('normal');
  const drag = useRef<RailDrag | null>(null);
  const railRaf = useRef<number | null>(null);
  const sheetDrag = useRef<SheetDrag | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrollAt = useRef(0);
  const sheetGridRef = useRef<HTMLDivElement>(null);
  const wappsBtnRef = useRef<HTMLButtonElement>(null);
  const btns = useRef(new Map<ModuleId, HTMLButtonElement>());
  const sheetBtns = useRef(new Map<ModuleId, HTMLButtonElement>());
  const swallowClick = useRef(false);
  const sheetSwallowClick = useRef(false);
  const lastWapp = usePersisted(lastWappStore);
  const navSwipe = useRef<{ pointerId: number; x: number; y: number; active: boolean; steps: number } | null>(null);
  const navSwallowClick = useRef(false);
  const [swipeTarget, setSwipeTarget] = useState<ModuleId | null>(null);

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
  const visibleSortableIds = sortableItems.map((m) => m.id);
  const visibleSortableIdsRef = useRef<ModuleId[]>(visibleSortableIds);
  useLayoutEffect(() => {
    visibleSortableIdsRef.current = visibleSortableIds;
  });

  const placeSheet = () => {
    const d = sheetDrag.current;
    const el = d && sheetBtns.current.get(d.id);
    if (!d || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${d.x - d.grabX - r.left}px, ${d.y - d.grabY - r.top}px) scale(1.06)`;
  };
  useLayoutEffect(() => {
    placeSheet();
  }, [order]);

  useEffect(
    () => () => {
      if (railRaf.current !== null) window.cancelAnimationFrame(railRaf.current);
      if (drag.current?.timer) window.clearTimeout(drag.current.timer);
      if (sheetDrag.current?.timer) window.clearTimeout(sheetDrag.current.timer);
    },
    [],
  );

  const stepRailDrag = (now: number) => {
    railRaf.current = null;
    const d = drag.current;
    if (!d || !d.active) return;

    const dt = now > 0 ? (d.lastFrameTime > 0 ? Math.min(48, Math.max(4, now - d.lastFrameTime)) : 16) : 0;
    d.lastFrameTime = now;

    const scroller = scrollRef.current;
    let autoScrolling = false;
    if (scroller && dt > 0) {
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;
      if (maxScroll > 1) {
        let deltaPx = 0;
        if (d.y < d.edgeTop && scroller.scrollTop > 0) {
          const intensity = Math.min(1, (d.edgeTop - d.y) / d.edgeSize);
          deltaPx = -((45 + 215 * intensity) * (dt / 1000));
        } else if (d.y > d.edgeBottom && scroller.scrollTop < maxScroll) {
          const intensity = Math.min(1, (d.y - d.edgeBottom) / d.edgeSize);
          deltaPx = (45 + 215 * intensity) * (dt / 1000);
        }
        if (deltaPx !== 0) {
          const total = d.scrollCarry + deltaPx;
          const whole = Math.trunc(total);
          d.scrollCarry = total - whole;
          if (whole !== 0) {
            scroller.scrollTop = Math.max(0, Math.min(maxScroll, scroller.scrollTop + whole));
          }
          const atLimit = (deltaPx < 0 && scroller.scrollTop <= 0) || (deltaPx > 0 && scroller.scrollTop >= maxScroll);
          autoScrolling = !atLimit;
        } else {
          d.scrollCarry = 0;
        }
      }
    }

    const scrollNow = scroller?.scrollTop ?? 0;
    const rawDy = d.y - d.startY + (scrollNow - d.scrollStart);
    const minDy = -d.from * d.rowStep - 12;
    const maxDy = (d.midpoints.length - 1 - d.from) * d.rowStep + 12;
    const dy = Math.max(minDy, Math.min(maxDy, rawDy));
    const liftedEl = btns.current.get(d.id);
    if (liftedEl) liftedEl.style.setProperty('--nav-drag-y', `${dy}px`);

    const center = d.midpoints[d.from] + dy;
    let target = d.from;
    for (let i = 0; i < d.midpoints.length; i++) {
      if (i < d.from && center < d.midpoints[i]) {
        target = i;
        break;
      }
      if (i > d.from && center > d.midpoints[i]) target = i;
    }
    if (target !== d.target) {
      d.target = target;
      for (let i = 0; i < d.visibleIds.length; i++) {
        if (i === d.from) continue;
        const btn = btns.current.get(d.visibleIds[i]);
        if (!btn) continue;
        const shift = i > d.from && i <= target ? -d.rowStep : i < d.from && i >= target ? d.rowStep : 0;
        if (shift) btn.style.translate = `0 ${shift}px`;
        else btn.style.removeProperty('translate');
      }
      haptic('tap');
    }

    if (autoScrolling) {
      railRaf.current = window.requestAnimationFrame(stepRailDrag);
    } else {
      d.lastFrameTime = 0;
    }
  };

  const scheduleRailFrame = () => {
    if (railRaf.current === null) {
      railRaf.current = window.requestAnimationFrame(stepRailDrag);
    }
  };

  const start = (d: RailDrag) => {
    const visibleIds = visibleSortableIdsRef.current;
    const from = visibleIds.indexOf(d.id);
    if (from < 0 || visibleIds.length < 2) {
      drag.current = null;
      return;
    }
    const boxes = visibleIds.map((id) => btns.current.get(id)?.getBoundingClientRect());
    if (boxes.some((b) => !b)) {
      drag.current = null;
      return;
    }
    const rects = boxes as DOMRect[];
    const scroller = scrollRef.current;
    const bounds = scroller?.getBoundingClientRect();
    const edgeSize = Math.min(64, Math.max(40, (bounds?.height ?? 200) * 0.16));

    d.active = true;
    d.startY = d.y;
    d.visibleIds = [...visibleIds];
    d.from = from;
    d.target = from;
    d.midpoints = rects.map((b) => b.top + b.height / 2);
    d.rowStep = rects[1].top - rects[0].top || rects[0].height + 4;
    d.scrollStart = scroller?.scrollTop ?? 0;
    d.edgeSize = edgeSize;
    d.edgeTop = (bounds?.top ?? 0) + edgeSize;
    d.edgeBottom = (bounds?.bottom ?? window.innerHeight) - edgeSize;
    d.lastFrameTime = 0;
    d.scrollCarry = 0;

    swallowClick.current = true;
    const el = btns.current.get(d.id);
    try {
      el?.setPointerCapture(d.pointerId);
    } catch {
      // ignore if pointer already ended
    }
    haptic('tap');
    navigator.vibrate?.(10);
    setDragging(d.id);
    scheduleRailFrame();
  };

  const finish = (commit = true, finalY?: number) => {
    const d = drag.current;
    if (d?.timer) window.clearTimeout(d.timer);
    if (railRaf.current !== null) {
      window.cancelAnimationFrame(railRaf.current);
      railRaf.current = null;
    }
    if (!d) return;
    // The click after a drag is swallowed. It may never come, so do not keep waiting for it.
    if (d.active) window.setTimeout(() => (swallowClick.current = false), 50);
    if (d.active && commit) {
      if (finalY !== undefined) d.y = finalY;
      stepRailDrag(0);
      if (railRaf.current !== null) {
        window.cancelAnimationFrame(railRaf.current);
        railRaf.current = null;
      }
    }
    drag.current = null;
    if (d.active) {
      btns.current.get(d.id)?.style.removeProperty('--nav-drag-y');
      for (const id of d.visibleIds) {
        btns.current.get(id)?.style.removeProperty('translate');
      }
      setDragging(null);
      if (commit && d.target !== d.from) {
        moveModuleToIndex(d.id, d.target, d.visibleIds);
      }
    }
  };

  // The button itself can miss the end of a press (released outside, window switched, second finger).
  // Watching the window makes sure a lifted button always returns to its place.
  const finishRef = useRef(finish);
  useLayoutEffect(() => {
    finishRef.current = finish;
  });
  useEffect(() => {
    const cancel = () => finishRef.current(false);
    const end = (e: PointerEvent) => {
      if (drag.current?.pointerId !== e.pointerId) return;
      if (e.type === 'pointercancel') cancel();
      else finishRef.current(true, e.clientY);
    };
    const hidden = () => document.hidden && cancel();
    // Some touch screens swallow the pointer event, but no finger or mouse button is down any more.
    const fingers = (e: TouchEvent) => e.touches.length === 0 && drag.current?.active && finishRef.current(e.type === 'touchend');
    const hover = (e: PointerEvent) => e.pointerType === 'mouse' && !e.buttons && drag.current?.active && cancel();
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', cancel);
    window.addEventListener('touchend', fingers);
    window.addEventListener('touchcancel', fingers);
    window.addEventListener('pointermove', hover);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('touchend', fingers);
      window.removeEventListener('touchcancel', fingers);
      window.removeEventListener('pointermove', hover);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);

  // Cancel any pending long-press drag immediately when the rail scrolls so touch scrolling
  // (including catching a momentum fling) is never hijacked by drag-reorder.
  useEffect(() => {
    if (isPhone) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onScroll = () => {
      lastScrollAt.current = performance.now();
      markRailEdges(scroller);
      const d = drag.current;
      if (d && !d.active) {
        if (d.timer) window.clearTimeout(d.timer);
        drag.current = null;
      }
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [isPhone]);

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

  const startSheetDrag = (d: SheetDrag) => {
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

  // Changing between bar and rail starts with a closed sheet, and so does a rail that shows every Wapp.
  const [sheetOnPhone, setSheetOnPhone] = useState(isPhone);
  if (sheetOnPhone !== isPhone) {
    setSheetOnPhone(isPhone);
    setWappsSheetOpen(false);
  } else if (!isPhone && wappsSheetOpen && railFit !== 'more') setWappsSheetOpen(false);

  const closeRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!wappsSheetOpen) return;
    // The sheet ends above the bar, so the bar stays visible and in place.
    document.documentElement.style.setProperty('--phone-nav-h', `${isPhone ? (navRef.current?.offsetHeight ?? 0) : 0}px`);
    closeRef.current?.focus({ preventScroll: true });
    const grid = sheetGridRef.current;
    const tile = grid?.querySelector<HTMLElement>('[aria-current="page"]');
    if (grid && tile) {
      const g = grid.getBoundingClientRect();
      const b = tile.getBoundingClientRect();
      if (b.bottom > g.bottom || b.top < g.top) grid.scrollTop += b.top - g.top - (g.height - b.height) / 2;
    }
  }, [wappsSheetOpen, isPhone]);

  // The open sheet makes the page inert. A tap on another target in the bar still goes straight there.
  useEffect(() => {
    if (!wappsSheetOpen || !isPhone) return;
    const onUp = (e: PointerEvent) => {
      const nav = navRef.current;
      if (!nav || e.clientY < nav.getBoundingClientRect().top) return;
      const hit = [...nav.querySelectorAll<HTMLButtonElement>('button[data-module]')].find((b) => {
        const box = b.getBoundingClientRect();
        return e.clientX >= box.left && e.clientX <= box.right;
      });
      const id = hit?.dataset.module as ModuleId | undefined;
      if (!id || id === active) return;
      e.stopPropagation();
      setWappsSheetOpen(false);
      onSelect(id);
    };
    window.addEventListener('pointerup', onUp, true);
    return () => window.removeEventListener('pointerup', onUp, true);
  }, [wappsSheetOpen, isPhone, active, onSelect]);

  useEffect(() => {
    if (!isPinned(active)) lastWappStore.set(active);
  }, [active]);

  const onPointerDown = (id: ModuleId) => (e: RPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse') onPreload?.(id);
    if (drag.current) finish(false);
    if (isPinned(id) || e.button !== 0 || visibleSortableIdsRef.current.length < 2) return;
    swallowClick.current = false;
    const d: RailDrag = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      visibleIds: [],
      from: -1,
      target: -1,
      midpoints: [],
      rowStep: 0,
      scrollStart: 0,
      edgeTop: 0,
      edgeBottom: 0,
      edgeSize: 48,
      lastFrameTime: 0,
      scrollCarry: 0,
    };
    if (e.pointerType !== 'mouse') {
      // Do not start a reorder hold right after stopping a momentum scroll.
      if (performance.now() - lastScrollAt.current < 180) return;
      d.timer = window.setTimeout(() => drag.current === d && start(d), HOLD_MS);
    }
    drag.current = d;
  };

  const onPointerMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    // The mouse button was released somewhere else: hovering must not start or continue a drag.
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
      finish(false);
      return;
    }
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.active) {
      const dist = Math.hypot(d.x - d.startX, d.y - d.startY);
      if (e.pointerType === 'mouse' ? dist > 6 : false) start(d);
      else if (dist > (e.pointerType === 'mouse' ? 10 : 8)) finish(false);
      return;
    }
    scheduleRailFrame();
  };

  const pinnedItems = [dashboardItem, calendarItem, mydayItem, appsItem].filter(Boolean) as NonNullable<typeof dashboardItem>[];
  const railKey = visibleSortableIds.join('|');

  // The real height decides, not the number of Wapps: normal size, then compact, then "All" at the bottom.
  // Both bottom buttons are equally high, so the result does not depend on the one currently shown.
  useLayoutEffect(() => {
    if (isPhone) return;
    const nav = navRef.current;
    const scroller = scrollRef.current;
    if (!nav || !scroller) return;
    const measure = () => {
      if (drag.current?.active) return;
      const overflows = () => scroller.scrollHeight > scroller.clientHeight + 1;
      const at = scroller.scrollTop;
      nav.classList.remove('compact');
      let next: typeof railFit = 'normal';
      if (overflows()) {
        nav.classList.add('compact');
        next = overflows() ? 'more' : 'compact';
      }
      if (scroller.scrollTop !== at) scroller.scrollTop = at;
      setRailFit(next);
      markRailEdges(scroller);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    if (nav.parentElement) ro.observe(nav.parentElement);
    nav.querySelectorAll('.module-nav-pinned, .module-nav-foot').forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [isPhone, railKey, lang]);

  // The open Wapp is always visible in the rail.
  const railShown = useRef(false);
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const btn = btns.current.get(active);
    if (isPhone || !scroller || !btn || isPinned(active)) return;
    const box = scroller.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const room = Math.max(0, Math.min(28, (box.height - b.height) / 2));
    const top = b.top < box.top + room ? b.top - box.top - room : b.bottom > box.bottom - room ? b.bottom - box.bottom + room : 0;
    const calm = !railShown.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    railShown.current = true;
    if (top) scroller.scrollBy({ top, behavior: calm ? 'auto' : 'smooth' });
  }, [active, isPhone, railFit, railKey]);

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

  // Keep scrolling butter-smooth on tablet/PWA: avoid per-scroll DOM attribute / mask-image mutations.

  const closeSheet = (restoreFocus = true) => {
    finishSheetDrag();
    setWappsSheetOpen(false);
    // The page behind the dialog accepts focus only after the dialog has closed.
    if (restoreFocus) window.setTimeout(() => wappsBtnRef.current?.focus({ preventScroll: true }), 0);
  };

  const onSheetTilePointerDown = (id: ModuleId) => (e: RPointerEvent<HTMLButtonElement>) => {
    onPreload?.(id);
    if (sortableItems.length < 2 || e.button !== 0) return;
    sheetSwallowClick.current = false;
    const r = e.currentTarget.getBoundingClientRect();
    const d: SheetDrag = {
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
          <Modal layerClass={`wapps-sheet-backdrop ${isPhone ? '' : 'from-rail'}`} label={t('nav.wapps')} onClose={() => closeSheet()}>
            <div
              className={`wapps-sheet ${isPhone ? '' : 'wapps-sheet-rail'}`}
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
              <SheetHead onClose={closeSheet} draggable={isPhone}>
                {isPhone && <span className="wapps-sheet-handle" aria-hidden />}
                <div className="wapps-sheet-title-row">
                  <h2>{t('nav.wapps')}</h2>
                  <div className="wapps-sheet-head-actions">
                    <SheetCloseButton ref={closeRef} onClose={closeSheet} />
                    {onOpenStore && sortableItems.length > 0 && (
                      <button
                        type="button"
                        className="btn wapps-sheet-add"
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
                {sortableItems.length > 1 && (
                  <p className="wapps-sheet-hint muted small">{t(isPhone ? 'nav.sheetHint' : 'nav.sortHint')}</p>
                )}
              </SheetHead>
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

  if (isPhone) {
    const isWappActive = !isPinned(active);
    const wappsHighlighted = wappsSheetOpen || isWappActive;
    const currentId = isWappActive ? active : lastWapp && visibleSortableIds.includes(lastWapp) ? lastWapp : visibleSortableIds[0];
    const shownWapp = allById.get(swipeTarget ?? currentId);
    const wappAt = (steps: number) => steppedWapp(visibleSortableIds, currentId, steps, !isWappActive);
    const openWapp = (id: ModuleId | undefined) => {
      if (!id || id === active) return;
      setWappsSheetOpen(false);
      onSelect(id);
    };
    const endNavSwipe = (commit: boolean) => {
      const s = navSwipe.current;
      navSwipe.current = null;
      if (!s?.active) return;
      // The click that belongs to this gesture follows immediately.
      window.setTimeout(() => (navSwallowClick.current = false), 50);
      setSwipeTarget(null);
      if (commit) openWapp(wappAt(s.steps));
    };
    const onNavPointerDown = (e: RPointerEvent<HTMLElement>) => {
      navSwallowClick.current = false;
      navSwipe.current =
        e.isPrimary && e.button === 0 && visibleSortableIds.length
          ? { pointerId: e.pointerId, x: e.clientX, y: e.clientY, active: false, steps: 0 }
          : null;
    };
    const onNavPointerMove = (e: RPointerEvent<HTMLElement>) => {
      const s = navSwipe.current;
      if (!s || s.pointerId !== e.pointerId) return;
      const dx = e.clientX - s.x;
      const dy = Math.abs(e.clientY - s.y);
      if (!s.active) {
        if (Math.abs(dx) < 12 && dy < 12) return;
        if (Math.abs(dx) < dy * 1.3) {
          navSwipe.current = null;
          return;
        }
        s.active = true;
        navSwallowClick.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const steps = navSwipeSteps(dx);
      if (steps === s.steps) return;
      s.steps = steps;
      const target = wappAt(steps) ?? null;
      if (target) {
        haptic('tap');
        onPreload?.(target);
      }
      setSwipeTarget(target);
    };

    return (
      <>
        <nav
          ref={navRef}
          className="module-nav module-nav-phone"
          aria-label={t('app.sections')}
          onPointerDown={onNavPointerDown}
          onPointerMove={onNavPointerMove}
          onPointerUp={() => endNavSwipe(true)}
          onPointerCancel={() => endNavSwipe(false)}
          onClickCapture={(e) => {
            if (!navSwallowClick.current) return;
            navSwallowClick.current = false;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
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
            </button>
          )}

          <div className={`phone-nav-wapp ${wappsHighlighted || swipeTarget ? 'active' : ''}`}>
            {shownWapp && (
              <button
                type="button"
                className={`phone-nav-btn phone-nav-current ${swipeTarget ? 'swiping' : ''}`}
                data-module={shownWapp.id}
                aria-label={isWappActive ? t('nav.switchWapp', { name: shownWapp.label }) : shownWapp.label}
                aria-current={isWappActive ? 'page' : undefined}
                aria-haspopup={isWappActive ? 'dialog' : undefined}
                aria-expanded={isWappActive ? wappsSheetOpen : undefined}
                onPointerDown={() => currentId && onPreload?.(currentId)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                  e.preventDefault();
                  openWapp(wappAt(e.key === 'ArrowRight' ? 1 : -1));
                }}
                onClick={() => {
                  haptic('tap');
                  if (isWappActive) setWappsSheetOpen((v) => !v);
                  else openWapp(currentId);
                }}
              >
                <span className="ui-glyph" aria-hidden>
                  {shownWapp.icon}
                </span>
                <Icon name={isMiniAppModuleId(shownWapp.id) ? externalWappIconName(miniAppIdOf(shownWapp.id)) : shownWapp.id} />
                <span key={shownWapp.id} className="phone-nav-label">
                  {shownWapp.label}
                </span>
              </button>
            )}
            <button
              ref={wappsBtnRef}
              type="button"
              className="phone-nav-btn phone-nav-wapps"
              aria-label={t('nav.wapps')}
              aria-expanded={wappsSheetOpen}
              aria-haspopup="dialog"
              onClick={() => {
                haptic('tap');
                setWappsSheetOpen((v) => !v);
              }}
            >
              <GlyphIcon glyph="▦" name="wappsGrid" />
              {!shownWapp && <span className="phone-nav-label">{t('nav.wapps')}</span>}
            </button>
          </div>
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
      onPointerUp={(e) => {
        const d = drag.current;
        if (d?.pointerId !== e.pointerId) return;
        // Held a little too long but not moved: that was meant as a tap.
        const tapped = d.active && d.target === d.from && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 8;
        finish(!tapped, e.clientY);
        if (tapped) onSelect(m.id);
      }}
      onPointerCancel={(e) => {
        if (drag.current?.pointerId === e.pointerId) finish(false);
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.pointerId === e.pointerId && drag.current.active) finish(true);
      }}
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

  const addButton =
    railFit === 'more' ? (
      <button
        ref={wappsBtnRef}
        type="button"
        className="module-btn module-btn-all"
        aria-label={t('nav.allWapps')}
        aria-haspopup="dialog"
        aria-expanded={wappsSheetOpen}
        onClick={() => {
          haptic('tap');
          setWappsSheetOpen(true);
        }}
      >
        <span className="module-icon ui-glyph" aria-hidden>
          ▦
        </span>
        <Icon name="wappsGrid" className="module-svg" />
        <span className="module-label">{t('common.all')}</span>
      </button>
    ) : onOpenStore ? (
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
    <>
      <nav
        ref={navRef}
        className={`module-nav ${dragging ? 'sorting' : ''} ${railFit === 'normal' ? '' : 'compact'}`}
        aria-label={t('app.sections')}
      >
        <span className="module-nav-label">{t('app.family')}</span>
        <div className="module-nav-pinned">{pinnedItems.map(renderButton)}</div>
        <div className="module-nav-rail">
          <div ref={scrollRef} className="module-nav-scroll">
            {sortableItems.map(renderButton)}
          </div>
        </div>
        {addButton && <div className="module-nav-foot">{addButton}</div>}
      </nav>
      {sheet}
    </>
  );
});

function SheetCloseButton({ ref, onClose }: { ref: React.Ref<HTMLButtonElement>; onClose: () => void }) {
  const close = useModalClose(onClose);
  return (
    <button ref={ref} type="button" className="icon-btn wapps-sheet-close" aria-label={t('common.close')} onClick={close}>
      <GlyphIcon glyph="✕" name="wappClose" />
    </button>
  );
}

/** Head of the Wapps sheet: dragging it down closes the sheet. */
function SheetHead({ onClose, draggable, children }: { onClose: () => void; draggable: boolean; children: ReactNode }) {
  const close = useModalClose(onClose);
  const drag = useRef<{ id: number; y: number; at: number } | null>(null);
  const end = (e: RPointerEvent<HTMLDivElement>, commit: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const dy = e.clientY - d.y;
    if (commit && (dy > 72 || (dy > 24 && dy / Math.max(1, e.timeStamp - d.at) > 0.5))) close();
    else e.currentTarget.parentElement?.style.removeProperty('transform');
  };
  return (
    <div
      className="wapps-sheet-head"
      onPointerDown={(e) => {
        if (!draggable || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
        drag.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        e.currentTarget.parentElement?.style.setProperty('transform', `translateY(${Math.max(0, e.clientY - d.y)}px)`);
      }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
    >
      {children}
    </div>
  );
}
