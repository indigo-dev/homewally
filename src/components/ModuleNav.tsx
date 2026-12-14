import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useGamesSettings } from '../games/store';
import { useStore } from '../store';
import { externalWappIconName, Icon } from './Icon';
import { arrayOf, persisted, usePersisted } from '../lib/persisted';
import { capabilities } from '../native/platform';
import { t, useLanguage } from '../i18n';
import { pickLocalized } from '../modules/manifest';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf, toMiniAppModuleId } from '../modules/registry';

export type BuiltInModuleId =
  | 'dashboard'
  | 'calendar'
  | 'timetable'
  | 'todos'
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
  | 'flatshare'
  | 'weather'
  | 'frame'
  | 'games'
  | 'apps';
export type ModuleId = BuiltInModuleId | `miniapp:${string}`;

/**
 * The dashboard always comes first. Installed Wapps can be reordered in Settings or by dragging their navigation buttons.
 * "Apps" (start other Android apps) only exists in the Android app.
 */
const MODULE_ICONS: [BuiltInModuleId, string][] = [
  ['dashboard', '🏠'],
  ['calendar', '📅'],
  ['timetable', '🎒'],
  ['todos', '📌'],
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
  ['flatshare', '🧽'],
  ['weather', '⛅'],
  ['frame', '🖼️'],
  ['games', '🎲'],
  ...(capabilities.appLauncher ? [['apps', '📱'] as [BuiltInModuleId, string]] : []),
];

export const MODULES: { id: BuiltInModuleId; label: string; icon: string }[] = MODULE_ICONS.map(([id, icon]) => ({
  id,
  icon,
  get label() {
    return t(`nav.${id}`);
  },
}));

const ORDER_KEY = 'fc.moduleOrder';
const PINNED = ['dashboard'] as const;
const isPinned = (id: ModuleId) => id === 'dashboard';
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
  if (id === 'dashboard') return 0;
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

/** App switcher: side rail on tablets, bottom bar on phones. Long press (touch) or drag (mouse) reorders. */
export function ModuleNav({
  active,
  onSelect,
  onPreload,
}: {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  onPreload?: (id: ModuleId) => void;
}) {
  const order = usePersisted(orderStore);
  const games = useGamesSettings();
  const { settings } = useStore();
  const miniApps = useMiniApps();
  const lang = useLanguage();
  const [dragging, setDragging] = useState<ModuleId | null>(null);
  const drag = useRef<Drag | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const btns = useRef(new Map<ModuleId, HTMLButtonElement>());
  const swallowClick = useRef(false);

  /** moves the dragged button under the pointer (relative to its slot in the current order) */
  const place = () => {
    const d = drag.current;
    const el = d && btns.current.get(d.id);
    if (!d || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${d.x - d.grabX - r.left}px, ${d.y - d.grabY - r.top}px) scale(1.08)`;
  };
  useLayoutEffect(place, [order]);

  const vertical = () => (navRef.current ? getComputedStyle(navRef.current).flexDirection === 'column' : true);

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
    // touch / pen: hold to pick up (without capturing pointer yet so native touch scrolling works); mouse: just drag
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
      else if (dist > 10) finish(); // finger moved before the hold: no reorder
      return;
    }
    place();
    // new index: count the other sortable buttons whose centre lies before the pointer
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

  // Core (`dashboard` + `calendar`) plus active Mini-Apps (built-in & installed `.wma`) in user order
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
  const orderedIds: ModuleId[] = [...new Set([...order, ...extItems.map((m) => m.id)])];
  const list = [...PINNED, ...orderedIds]
    .map((id) => allById.get(id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m))
    .filter((m) => isAnyModuleEnabled(m.id, settings.schoolEnabled, games.enabled, miniApps));

  const compact = list.length > 9;

  // Keep nav bar visual state in sync when the active module changes programmatically (e.g. Android Home / Back / Voice):
  // clear stale focus & sticky WebView :hover on the previously tapped nav button and scroll back to top for Dashboard.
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
      // Force Chromium / Android WebView to drop sticky :hover and repaint the deactivated icon immediately.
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
      navRef.current?.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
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
    const el = navRef.current;
    if (!el) return;
    let raf = 0;
    const sync = () => {
      raf = 0;
      const overflow = el.scrollHeight - el.clientHeight > 6;
      const next = !overflow
        ? 'none'
        : el.scrollTop > 6 && el.scrollTop + el.clientHeight < el.scrollHeight - 6
          ? 'both'
          : el.scrollTop > 6
            ? 'top'
            : el.scrollTop + el.clientHeight < el.scrollHeight - 6
              ? 'bottom'
              : 'none';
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
  }, [list.length]);

  return (
    <nav
      ref={navRef}
      className={`module-nav ${dragging ? 'sorting' : ''} ${compact ? 'compact' : ''}`}
      data-edge="none"
      aria-label={t('app.sections')}
    >
      <span className="module-nav-label">{t('app.family')}</span>
      {list.map((m) => (
        <button
          key={m.id}
          ref={(el) => {
            if (el) btns.current.set(m.id, el);
            else btns.current.delete(m.id);
          }}
          className={`module-btn ${active === m.id ? 'active' : ''} ${dragging === m.id ? 'lifted' : ''} ${isPinned(m.id) ? 'pinned' : ''}`}
          data-module={m.id}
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
      ))}
    </nav>
  );
}
