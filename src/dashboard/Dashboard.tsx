import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as RPointerEvent,
} from 'react';
import { useStore } from '../store';
import { addDays, dayKey, startOfDay } from '../lib/dates';
import { proxyOf, useEvents } from '../lib/events';
import { useHolidayMarks } from '../lib/holidays';
import { useSessionTab, useSize, writeSessionTab } from '../lib/hooks';
import { usePinboardNotes } from '../lib/pinboard';
import { useShopping } from '../lib/shopping';
import { useGamesSettings } from '../games/store';
import { requestGame } from '../lib/gamesNav';
import {
  addAppTile,
  addBirthdayPersonWidget,
  addRouteMapWidget,
  setPositions,
  setWidgetRoute,
  removeWidget,
  dashboardLayout,
  pagesOf,
  pageTitle,
  transferWidget,
  type DashboardPage,
  resizeWidget,
  SIZES,
  widgetDef,
  type WidgetInstance,
  type WidgetSize,
} from '../lib/dashboard';
import { requestBirthday, sortBirthdaysUpcoming, useBirthdays } from '../lib/birthdays';
import { useDeparturesStore } from '../lib/departures';
import { mealsSettingsStore, mealsStore, upcomingMeals } from '../lib/meals';
import { requestMeal } from '../lib/mealsNav';
import { requestTimetable } from '../lib/timetableNav';
import { requestTraining } from '../lib/trainingNav';
import { requestStudy } from '../lib/studyNav';
import { SCHOOL_LOOKAHEAD } from '../lib/schoolDay';
import { requestCleaning } from '../lib/cleaningNav';
import { requestReminder } from '../lib/reminderNav';
import { requestPetTask } from '../lib/petNav';
import { petCareRows, petsStore, scopedPets } from '../lib/pets';
import { remindersStore, reminderRows, scopedReminders } from '../lib/reminders';
import { cleaningStore, orderedCleaningTasks } from '../lib/cleaning';
import { fmt } from '../lib/dates';
import { useMiniApps } from '../modules/miniAppsStore';
import { WIDGET_OWNER_MODULE, isAnyModuleEnabled, toMiniAppModuleId } from '../modules/registry';
import { ViewTabs } from '../components/ViewTabs';
import { GlyphIcon } from '../components/Icon';
import { PageEditor } from './PageEditor';
import { usePersisted } from '../lib/persisted';
import { setActivePlace, useWeatherSettings } from '../lib/weather';
import { onDashboardPageRequest, onDashboardScreenRequest } from '../lib/dashboardNav';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Modal } from '../components/Modal';
import type { SettingsTab } from '../settings/SettingsPanel';
import { DashCtx, WIDGET_COMPONENTS, type DashData } from './widgets';
import { WidgetGalleryBody } from './WidgetGallery';
import './dashboard.css';
import { useToday } from '../lib/clock';
import { t } from '../i18n';
import { launchApp } from '../native/launcher';
import { OverlayToast } from '../components/OverlayToast';
import { AppPicker } from '../apps/AppPicker';
import { GAP, gridGeometry } from './geometry';
import { packScreens, fitsAt, freeCells, rowsOf, type Cell } from './pack';

const LONG_PRESS_MS = 550;
/** short hold in edit mode on touch so swiping still scrolls a full dashboard */
const EDIT_LONG_PRESS_MS = 280;
/** how long a dragged widget rests over a place before it moves there */
const DWELL_MS = 220;
/** top/bottom edge band (px) that auto-scrolls the grid while dragging a widget */
const EDGE_SCROLL_PX = 64;
const EDGE_SCROLL_MAX = 12;
/** gap (px) between adjacent dashboard pages during live swipe/slide */
const PAGER_GAP = 20;
const SWIPE_LOCK_PX = 10;
const SWIPE_COMMIT_RATIO = 0.22;
/** release velocity (px/s) that commits a quick flick */
const SWIPE_FLICK_V = 380;
/**
 * Critically damped spring angular frequency (rad/s, zeta = 1.0 -> k = 182.25, c = 27.0).
 * Matches iOS UIScrollView / Android SpringAnimation (no bounce): preserves finger release
 * velocity with C1 continuity and settles in ~360-400ms with a calm, velvety deceleration.
 */
const SPRING_OMEGA = 13.5;
/** pixel geometry for the morphing Android-style page indicator dots */
const DOT_SIZE = 8;
const DOT_STEP = 22;
const DOT_PAD = (DOT_STEP - DOT_SIZE) / 2;

function applyWormStyle(el: HTMLElement | null, from: number, to: number, progress: number) {
  if (!el) return;
  const p = Math.max(0, Math.min(1, progress));
  if (from === to || p === 0) {
    el.style.transform = `translate3d(${from * DOT_STEP + DOT_PAD}px, 0, 0)`;
    el.style.width = `${DOT_SIZE}px`;
    return;
  }
  const lead = Math.min(1, p * 2);
  const trail = Math.max(0, (p - 0.5) * 2);
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const span = hi - lo;
  const start = to > from ? from + trail * span : from - lead * span;
  const end = to > from ? from + lead * span : from - trail * span;
  const leftPx = start * DOT_STEP + DOT_PAD;
  const widthPx = Math.max(DOT_SIZE, (end - start) * DOT_STEP + DOT_SIZE);
  el.style.transform = `translate3d(${leftPx}px, 0, 0)`;
  el.style.width = `${widthPx}px`;
}

interface DashboardSlide {
  key: string;
  pageId: string;
  pageIndex: number;
  screenIndex: number;
  screenCount: number;
  anchorId: string;
  widgets: WidgetInstance[];
  cells: Cell[];
  weatherPrompt?: string;
}

function hasHorizontalScrollableAncestor(start: EventTarget | null, stopAt: HTMLElement | null): boolean {
  let el = start instanceof HTMLElement ? start : null;
  while (el && el !== stopAt) {
    if (el.scrollWidth > el.clientWidth + 2) {
      const ox = getComputedStyle(el).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface Props {
  reloadKey: number;
  editing: boolean;
  onEditing: (on: boolean) => void;
  openModule: DashData['openModule'];
  startFrame: (startId?: string) => void;
  /** tap on the clock: the screensaver exactly as set up in the photo frame */
  startScreensaver: () => void;
  openSettings: (tab?: SettingsTab) => void;
}

export function Dashboard({ reloadKey, editing, onEditing, openModule, startFrame, startScreensaver, openSettings }: Props) {
  const { members, calendars, settings, deviceMemberId, resetMemberFilter } = useStore();
  const gamesSettings = useGamesSettings();
  const miniApps = useMiniApps();
  const documentLayout = usePersisted(dashboardLayout);
  const pages = useMemo(() => pagesOf(documentLayout), [documentLayout]);
  const [pageId, setPageId] = useSessionTab<string>(
    'dashboardPages',
    '',
    pages.map((p) => p.id),
  );
  const page = pages.find((p) => p.id === pageId) ?? pages[0];
  const stored = page.widgets;
  const [managePages, setManagePages] = useState(false);
  const [launchError, setLaunchError] = useState('');
  useEffect(() => {
    if (!launchError) return;
    const timer = window.setTimeout(() => setLaunchError(''), 4000);
    return () => window.clearTimeout(timer);
  }, [launchError]);
  const swipe = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    dx: number;
    vx: number;
    startTrackX: number;
    locked: 'none' | 'x' | 'y';
  } | null>(null);
  const [viewportRef, viewportSize] = useSize<HTMLElement>();
  const gridRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const wormRef = useRef<HTMLSpanElement>(null);
  const springRef = useRef({
    x: 0,
    v: 0,
    targetIdx: 0,
    raf: 0,
    dragRaf: 0,
    lastT: 0,
    dragging: false,
    animating: false,
  });
  const [jumpIdx, setJumpIdx] = useState<number | null>(null);
  const skipPageFadeRef = useRef(false);
  const hasPages = pages.length > 1;
  const { places } = useWeatherSettings();
  useEffect(() => onDashboardPageRequest(setPageId), [setPageId]);
  // disabled Mini-Apps keep their widgets in storage, just hidden (they come back when re-enabled)
  const filterEnabledWidgets = useCallback(
    (list: WidgetInstance[]) =>
      list.filter((w) => {
        if (w.type === 'miniapp') {
          return Boolean(
            w.miniAppId && isAnyModuleEnabled(toMiniAppModuleId(w.miniAppId), settings.schoolEnabled, gamesSettings.enabled, miniApps),
          );
        }
        const owner = WIDGET_OWNER_MODULE[w.type];
        return !owner || isAnyModuleEnabled(owner, settings.schoolEnabled, gamesSettings.enabled, miniApps);
      }),
    [settings.schoolEnabled, gamesSettings.enabled, miniApps],
  );
  const widgets = useMemo(() => filterEnabledWidgets(stored), [filterEnabledWidgets, stored]);
  const [stageRef, stageSize] = useSize<HTMLDivElement>();
  const size = useMemo(
    () => ({ width: Math.max(0, viewportSize.width - 20), height: Math.max(0, viewportSize.height - 20) }),
    [viewportSize.width, viewportSize.height],
  );
  const [gallery, setGallery] = useState(false);
  const weatherPrompt = places.length ? undefined : widgets.find((w) => WIDGET_OWNER_MODULE[w.type] === 'weather')?.id;

  /* ---------------- shared data for all widgets */
  const todayKey = dayKey(useToday());
  const range = useMemo(() => {
    const start = startOfDay(new Date(todayKey + 'T12:00'));
    return { start, end: addDays(start, 2) };
  }, [todayKey]);
  const marksRange = useMemo(() => ({ start: range.start, end: addDays(range.start, SCHOOL_LOOKAHEAD) }), [range.start]);
  const holidaySettings = useMemo(
    () => ({ region: settings.holidays.region, showPublic: true, showSchool: true }),
    [settings.holidays.region],
  );
  const { marks } = useHolidayMarks(marksRange, holidaySettings);

  const [nonce, setNonce] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else setNonce((n) => n + 1);
  }, [reloadKey]);
  useEffect(() => {
    const t = setInterval(() => setNonce((n) => n + 1), settings.refreshMinutes * 60_000);
    const onVis = () => document.visibilityState === 'visible' && setNonce((n) => n + 1);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [settings.refreshMinutes]);
  const { events: raw } = useEvents(range, members, calendars, proxyOf(settings), nonce);
  const events = useMemo(() => {
    const ids = new Set(members.map((m) => m.id));
    return raw
      .map((e) => ({ ...e, memberIds: e.memberIds.filter((id) => ids.has(id)) }))
      .filter(
        (e) =>
          e.sourceModuleId === 'cycle' ||
          Boolean(e.birthdayId) ||
          (deviceMemberId ? e.memberIds.includes(deviceMemberId) : e.memberIds.length > 0),
      );
  }, [raw, members, deviceMemberId]);

  const pinboard = usePinboardNotes();
  const shopping = useShopping();
  const data = useMemo<DashData>(
    () => ({ events, pinboard, shopping, marks, openModule, startFrame, openSettings }),
    [events, pinboard, shopping, marks, openModule, startFrame, openSettings],
  );

  /* ---------------- grid geometry */
  // Measure the stable stage for capacity and the actual grid for drag coordinates.
  const { cols, cellW, rows, rowH: baseHeight } = gridGeometry(size.width, stageSize.height - 10);
  const matrix = rows ? `${cols}x${rows}` : String(cols);
  const rowH = rows ? (size.height - GAP * (rows - 1)) / rows : baseHeight;
  const screens = useMemo(
    () =>
      packScreens(
        widgets.map((w) => ({
          ...SIZES[w.size],
          pos: w.pos?.[matrix] ?? w.pos?.[String(cols)],
        })),
        cols,
        rows,
      ),
    [widgets, matrix, cols, rows],
  );
  // Use a widget as the anchor so rotation and returning from a Wapp keep its context.
  const [anchor, setAnchor] = useSessionTab<string>('dashboardScreen', '');
  const screenIndex = Math.max(
    0,
    screens.findIndex((s) => s.entries.some((e) => widgets[e.index].id === anchor)),
  );
  const screen = screens[screenIndex];
  const layout = useMemo(() => screen.entries.map((e) => widgets[e.index]), [screen, widgets]);
  const cells = useMemo(() => screen.entries.map((e) => e.cell), [screen]);
  const boxes = useMemo(() => layout.map((w) => ({ w: Math.min(SIZES[w.size].w, cols), h: SIZES[w.size].h })), [layout, cols]);
  const free = editing ? freeCells(boxes, cells, cols, rows || rowsOf(boxes, cells) + 1) : [];
  const canPage = hasPages || screens.length > 1;

  // Unified flat list of all (page, screen) slides so neighbors stay mounted with stable React keys
  // (zero unmount/remount flicker at handoff, zero mount stutter on swipe start).
  const allSlides = useMemo<DashboardSlide[]>(() => {
    const out: DashboardSlide[] = [];
    pages.forEach((p, pIdx) => {
      const list = filterEnabledWidgets(p.widgets);
      const packed = packScreens(
        list.map((w) => ({
          ...SIZES[w.size],
          pos: w.pos?.[matrix] ?? w.pos?.[String(cols)],
        })),
        cols,
        rows,
      );
      const wp = places.length ? undefined : list.find((w) => WIDGET_OWNER_MODULE[w.type] === 'weather')?.id;
      packed.forEach((s, sIdx) => {
        const layoutWidgets = s.entries.map((e) => list[e.index]);
        out.push({
          key: `${p.id}:${s.offset}`,
          pageId: p.id,
          pageIndex: pIdx,
          screenIndex: sIdx,
          screenCount: packed.length,
          anchorId: layoutWidgets[0]?.id ?? '',
          widgets: layoutWidgets,
          cells: s.entries.map((e) => e.cell),
          weatherPrompt: wp,
        });
      });
    });
    return out;
  }, [pages, filterEnabledWidgets, matrix, cols, rows, places.length]);

  const activeSlideIndex = Math.max(
    0,
    allSlides.findIndex((s) => s.pageId === page.id && s.screenIndex === screenIndex),
  );
  const pageFirstSlideIndex = Math.max(
    0,
    allSlides.findIndex((s) => s.pageId === page.id && s.screenIndex === 0),
  );

  const getStride = useCallback(() => {
    const width = viewportRef.current?.clientWidth || size.width + 20;
    return Math.max(1, width) + PAGER_GAP;
  }, [viewportRef, size.width]);

  const applyTrackAndWorm = useCallback(
    (x: number, stride: number) => {
      const track = trackRef.current;
      if (track) track.style.transform = `translate3d(${-x}px, 0, 0)`;
      if (screens.length > 1 && wormRef.current) {
        const localPos = x / stride - pageFirstSlideIndex;
        const maxLocal = screens.length - 1;
        if (localPos >= 0 && localPos <= maxLocal) {
          const base = Math.floor(localPos);
          const frac = localPos - base;
          applyWormStyle(wormRef.current, base, Math.min(maxLocal, base + 1), frac);
        } else if (localPos < 0) {
          const stretch = Math.min(6, Math.abs(localPos) * 14);
          wormRef.current.style.transform = `translate3d(${DOT_PAD - stretch}px, 0, 0)`;
          wormRef.current.style.width = `${DOT_SIZE + stretch}px`;
        } else {
          const stretch = Math.min(6, (localPos - maxLocal) * 14);
          wormRef.current.style.transform = `translate3d(${maxLocal * DOT_STEP + DOT_PAD}px, 0, 0)`;
          wormRef.current.style.width = `${DOT_SIZE + stretch}px`;
        }
      }
    },
    [screens.length, pageFirstSlideIndex],
  );

  const commitSlide = useCallback(
    (target: DashboardSlide | undefined) => {
      if (target) {
        skipPageFadeRef.current = true;
        if (target.pageId !== page.id) setPageId(target.pageId);
        setAnchor(target.anchorId);
      }
      setJumpIdx(null);
    },
    [page.id, setPageId, setAnchor],
  );

  const runSpringTo = useCallback(
    (targetIdx: number, initialVelocityPxPerSec = 0) => {
      const clamped = Math.max(0, Math.min(allSlides.length - 1, targetIdx));
      const target = allSlides[clamped];
      const spring = springRef.current;
      if (spring.raf) {
        cancelAnimationFrame(spring.raf);
        spring.raf = 0;
      }
      const stride = getStride();
      const targetX = clamped * stride;
      if (editing || size.width <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        spring.x = targetX;
        spring.v = 0;
        spring.targetIdx = clamped;
        spring.animating = false;
        applyTrackAndWorm(targetX, stride);
        commitSlide(target);
        return;
      }
      if (Math.abs(clamped - activeSlideIndex) > 1) setJumpIdx(clamped);
      spring.targetIdx = clamped;
      spring.v = initialVelocityPxPerSec;
      spring.animating = true;
      spring.lastT = performance.now();

      const step = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - spring.lastT) / 1000));
        spring.lastT = now;
        const curStride = getStride();
        const destX = spring.targetIdx * curStride;
        const d0 = spring.x - destX;
        const v0 = spring.v;
        // Exact analytical critically-damped harmonic spring (unconditionally stable at any FPS)
        const e = Math.exp(-SPRING_OMEGA * dt);
        const d1 = (d0 + (v0 + SPRING_OMEGA * d0) * dt) * e;
        const v1 = (v0 - SPRING_OMEGA * (v0 + SPRING_OMEGA * d0) * dt) * e;
        spring.x = destX + d1;
        spring.v = v1;
        if (Math.abs(d1) < 0.4 && Math.abs(v1) < 12) {
          spring.x = destX;
          spring.v = 0;
          spring.animating = false;
          spring.raf = 0;
          applyTrackAndWorm(destX, curStride);
          commitSlide(allSlides[spring.targetIdx]);
          return;
        }
        applyTrackAndWorm(spring.x, curStride);
        spring.raf = requestAnimationFrame(step);
      };
      spring.raf = requestAnimationFrame(step);
    },
    [allSlides, activeSlideIndex, editing, size.width, getStride, applyTrackAndWorm, commitSlide],
  );

  const slideToPageId = useCallback(
    (id: string) => {
      if (id === page.id) return;
      const idx = allSlides.findIndex((s) => s.pageId === id && s.screenIndex === 0);
      if (idx >= 0) runSpringTo(idx, 0);
    },
    [page.id, allSlides, runSpringTo],
  );

  const slideToScreenIndex = useCallback(
    (index: number) => {
      if (index === screenIndex || !screens[index]) return;
      const idx = allSlides.findIndex((s) => s.pageId === page.id && s.screenIndex === index);
      if (idx >= 0) runSpringTo(idx, 0);
    },
    [screenIndex, screens, allSlides, page.id, runSpringTo],
  );

  useEffect(() => {
    const spring = springRef.current;
    return () => {
      if (spring.raf) cancelAnimationFrame(spring.raf);
      if (spring.dragRaf) cancelAnimationFrame(spring.dragRaf);
    };
  }, []);

  // Synchronously keep resting track & worm aligned on resize, rotation, edit toggle, or external navigation.
  useLayoutEffect(() => {
    const spring = springRef.current;
    if (editing) {
      if (spring.raf) {
        cancelAnimationFrame(spring.raf);
        spring.raf = 0;
      }
      if (spring.dragRaf) {
        cancelAnimationFrame(spring.dragRaf);
        spring.dragRaf = 0;
      }
      spring.animating = false;
      spring.dragging = false;
    }
    if (spring.dragging || spring.animating) return;
    const stride = getStride();
    spring.x = activeSlideIndex * stride;
    spring.v = 0;
    spring.targetIdx = activeSlideIndex;
    applyTrackAndWorm(spring.x, stride);
  }, [activeSlideIndex, size.width, editing, getStride, applyTrackAndWorm]);
  const lastStored = useRef({ id: page.id, stored });
  useLayoutEffect(() => {
    const prev = lastStored.current;
    lastStored.current = { id: page.id, stored };
    if (
      editing &&
      prev.id === page.id &&
      stored.length === prev.stored.length + 1 &&
      stored.slice(0, -1).every((w, i) => w.id === prev.stored[i].id)
    )
      setAnchor(stored[stored.length - 1].id);
  }, [page.id, stored, editing, setAnchor]);

  const geometry = { layout, boxes, cells, cols, cellW, rowH, pageId: page.id, rows, matrix, offset: screen.offset };
  const geo = useRef(geometry);
  useLayoutEffect(() => {
    geo.current = geometry;
  });

  /* ---------------- long press, drag & drop */
  const press = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
    curX: number;
    curY: number;
    armed: boolean;
    timer?: number;
  } | null>(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; offX: number; offY: number; w: number; h: number } | null>(null);
  const lastTarget = useRef<string | null>(null);
  /** where the finger holds the dragged widget (set once the drag has started) */
  const dragOff = useRef<{ x: number; y: number } | null>(null);
  const dragPos = useRef<{ x: number; y: number } | null>(null);
  const dragId = useRef<string | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const gridMetricsRef = useRef<{ rect: DOMRect; pad: number } | null>(null);
  const dragMoveRaf = useRef(0);
  /** timer until the dragged widget takes the place it rests over */
  const dwell = useRef(0);
  const scrollRaf = useRef(0);
  const beginDragRef = useRef<(id: string, originX: number, originY: number, curX: number, curY: number) => boolean>(() => false);

  // Attach non-passive touchmove ONLY while in edit mode so normal viewing never delays the touch compositor
  useEffect(() => {
    if (!editing) return;
    const el = gridRef.current;
    if (!el) return;
    const block = (e: TouchEvent) => {
      if (press.current?.armed || dragId.current) e.preventDefault();
    };
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, [gridRef, editing]);

  const endPress = () => {
    if (press.current?.timer) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  useEffect(() => {
    const stopAutoScroll = () => {
      if (scrollRaf.current) {
        cancelAnimationFrame(scrollRaf.current);
        scrollRaf.current = 0;
      }
    };
    /** moves the dragged widget to `cell` if it is free, or swaps it with a widget of the same size there */
    const place = (id: string, cell: Cell) => {
      const g = geo.current;
      const idx = g.layout.findIndex((w) => w.id === id);
      if (idx < 0) return;
      const cur = g.cells[idx];
      if (cur.x === cell.x && cur.y === cell.y) return;
      if (g.rows && cell.y + g.boxes[idx].h > g.rows) return;
      const save = (changes: Record<string, Cell>) => {
        const fixed = Object.fromEntries(
          g.layout.map((w, i) => {
            const at = changes[w.id] ?? g.cells[i];
            return [w.id, { x: at.x, y: at.y + g.offset }];
          }),
        );
        setPositions(g.matrix, fixed, g.pageId);
      };
      if (fitsAt(g.boxes, g.cells, idx, cell, g.cols)) {
        save({ [id]: cell });
        return;
      }
      const other = g.cells.findIndex(
        (c, i) => i !== idx && c.x === cell.x && c.y === cell.y && g.boxes[i].w === g.boxes[idx].w && g.boxes[i].h === g.boxes[idx].h,
      );
      if (other >= 0) save({ [id]: cell, [g.layout[other].id]: cur });
    };
    // the cell under the dragged widget's top-left corner: free → it moves there,
    // a widget of the same size → the two swap places
    const updateTarget = (id: string, clientX: number, clientY: number) => {
      const g = geo.current;
      const grid = gridRef.current;
      const off = dragOff.current;
      const idx = g.layout.findIndex((w) => w.id === id);
      if (!grid || !off || idx < 0) return;
      const metrics = gridMetricsRef.current ?? {
        rect: grid.getBoundingClientRect(),
        pad: parseFloat(getComputedStyle(grid).paddingLeft) || 0,
      };
      const gx = clientX - off.x - metrics.rect.left - metrics.pad;
      const gy = clientY - off.y - metrics.rect.top - metrics.pad + grid.scrollTop;
      const cell: Cell = {
        x: Math.max(0, Math.min(g.cols - g.boxes[idx].w, Math.round(gx / (g.cellW + GAP)))),
        y: Math.max(0, Math.round(gy / (g.rowH + GAP))),
      };
      if (g.rows) cell.y = Math.min(cell.y, g.rows - g.boxes[idx].h);
      const key = `${cell.x},${cell.y}`;
      if (key === lastTarget.current) return;
      lastTarget.current = key;
      // only when the widget rests over a place for a moment – passing over others must not reshuffle them
      window.clearTimeout(dwell.current);
      dwell.current = window.setTimeout(() => place(id, cell), DWELL_MS);
    };
    const startAutoScroll = () => {
      if (scrollRaf.current) return;
      const step = () => {
        const id = dragId.current;
        const pos = dragPos.current;
        const grid = gridRef.current;
        if (!id || !pos || !grid) {
          scrollRaf.current = 0;
          return;
        }
        const box = gridMetricsRef.current?.rect ?? grid.getBoundingClientRect();
        let dy = 0;
        if (pos.y < box.top + EDGE_SCROLL_PX) {
          const ratio = Math.min(1, (box.top + EDGE_SCROLL_PX - pos.y) / EDGE_SCROLL_PX);
          dy = -Math.ceil(ratio * EDGE_SCROLL_MAX);
        } else if (pos.y > box.bottom - EDGE_SCROLL_PX) {
          const ratio = Math.min(1, (pos.y - (box.bottom - EDGE_SCROLL_PX)) / EDGE_SCROLL_PX);
          dy = Math.ceil(ratio * EDGE_SCROLL_MAX);
        }
        if (dy !== 0) {
          const before = grid.scrollTop;
          grid.scrollTop += dy;
          if (grid.scrollTop !== before) updateTarget(id, pos.x, pos.y);
        }
        scrollRaf.current = requestAnimationFrame(step);
      };
      scrollRaf.current = requestAnimationFrame(step);
    };
    const beginDrag = (id: string, originX: number, originY: number, curX: number, curY: number) => {
      const el = document.querySelector<HTMLElement>(`[data-wid="${id}"]`);
      const grid = gridRef.current;
      if (!el || !grid) return false;
      const r = el.getBoundingClientRect();
      gridMetricsRef.current = {
        rect: grid.getBoundingClientRect(),
        pad: parseFloat(getComputedStyle(grid).paddingLeft) || 0,
      };
      suppressClick.current = true;
      lastTarget.current = null;
      dragOff.current = { x: originX - r.left, y: originY - r.top };
      dragPos.current = { x: curX, y: curY };
      dragId.current = id;
      setDrag({ id, x: curX, y: curY, offX: originX - r.left, offY: originY - r.top, w: r.width, h: r.height });
      if (!geo.current.rows) startAutoScroll();
      return true;
    };
    beginDragRef.current = beginDrag;

    const flushDragFrame = () => {
      dragMoveRaf.current = 0;
      const id = dragId.current;
      const pos = dragPos.current;
      const off = dragOff.current;
      if (!id || !pos || !off) return;
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${pos.x - off.x}px, ${pos.y - off.y}px, 0) scale(1.04)`;
      }
      updateTarget(id, pos.x, pos.y);
    };

    const onMove = (e: PointerEvent) => {
      const p = press.current;
      if (!p || e.pointerId !== p.pointerId) return;
      p.curX = e.clientX;
      p.curY = e.clientY;
      const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (!p.armed) {
        if (dist > 10) endPress(); // a scroll, not a long press
        return;
      }
      if (!dragOff.current) {
        if (dist < 6) return;
        if (!beginDrag(p.id, p.x, p.y, e.clientX, e.clientY)) return;
        updateTarget(p.id, e.clientX, e.clientY);
      } else {
        dragPos.current = { x: e.clientX, y: e.clientY };
        if (!dragMoveRaf.current) dragMoveRaf.current = requestAnimationFrame(flushDragFrame);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (press.current && e.pointerId !== press.current.pointerId) return;
      endPress();
      stopAutoScroll();
      if (dragMoveRaf.current) {
        cancelAnimationFrame(dragMoveRaf.current);
        dragMoveRaf.current = 0;
      }
      // let go over a place: it counts at once
      if (dwell.current && dragOff.current && lastTarget.current) {
        window.clearTimeout(dwell.current);
        const [x, y] = lastTarget.current.split(',').map(Number);
        if (dragId.current) place(dragId.current, { x, y });
      }
      dwell.current = 0;
      dragOff.current = null;
      dragPos.current = null;
      dragId.current = null;
      gridMetricsRef.current = null;
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      stopAutoScroll();
      if (dragMoveRaf.current) {
        cancelAnimationFrame(dragMoveRaf.current);
        dragMoveRaf.current = 0;
      }
      window.clearTimeout(dwell.current);
      endPress();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gridRef]);

  const onPointerDown = (w: WidgetInstance) => (e: RPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.dw-edit-btn')) return;
    suppressClick.current = false;
    // mouse drags immediately (wheel/scrollbar handles scrolling); touch/pen uses a short hold so swiping scrolls
    const immediate = editing && e.pointerType === 'mouse';
    const p = {
      id: w.id,
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      armed: immediate,
      timer: undefined as number | undefined,
    };
    if (editing && !immediate) {
      p.timer = window.setTimeout(() => {
        if (press.current !== p) return;
        p.armed = true;
        navigator.vibrate?.(12);
        beginDragRef.current(p.id, p.x, p.y, p.curX, p.curY);
      }, EDIT_LONG_PRESS_MS);
    } else if (!editing) {
      // interactive parts (checkboxes, items) keep their own tap
      if ((e.target as HTMLElement).closest('button')) return;
      p.timer = window.setTimeout(() => {
        if (press.current !== p) return;
        p.armed = true;
        suppressClick.current = true;
        navigator.vibrate?.(10);
        onEditing(true);
      }, LONG_PRESS_MS);
    }
    press.current = p;
  };

  const onClick = (w: WidgetInstance) => () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (editing) return;
    if (w.type === 'clock') return startScreensaver();
    if (w.type === 'app') {
      const app = w.app;
      if (app) launchApp(app).catch(() => setLaunchError(t('apps.startFailed', { name: app.label })));
      return;
    }
    const mod = widgetDef(w.type).module;
    if (mod === 'games') requestGame('records');
    if (mod === 'study') {
      const allowed = miniApps.builtInMembers?.study;
      if (deviceMemberId && allowed?.length && !allowed.includes(deviceMemberId)) return;
      resetMemberFilter();
      requestStudy('schedule');
    }
    if (mod === 'training') {
      const allowed = miniApps.builtInMembers?.training;
      if (deviceMemberId && allowed?.length && !allowed.includes(deviceMemberId)) return;
      resetMemberFilter();
      requestTraining('next');
    }
    if (mod === 'timetable' && deviceMemberId && members.some((m) => m.id === deviceMemberId && m.timetable)) {
      requestTimetable([deviceMemberId]);
    }
    if (mod === 'cleaning') requestCleaning(orderedCleaningTasks(cleaningStore.get().tasks, new Date())[0]?.task.id);
    if (mod === 'pets') requestPetTask(petCareRows(scopedPets(petsStore.get(), miniApps.builtInMembers?.pets), new Date())[0]?.task.id);
    if (mod === 'reminders')
      requestReminder(reminderRows(scopedReminders(remindersStore.get(), miniApps.builtInMembers?.reminders), new Date())[0]?.item.id);
    if (mod === 'meals') {
      const now = new Date();
      const first = upcomingMeals(mealsStore.get(), mealsSettingsStore.get(), now)[0];
      requestMeal(first?.date ?? now, first?.slot);
    }
    if (w.type === 'birthdayPerson' && w.birthdayId) requestBirthday(w.birthdayId);
    if (mod === 'shopping') writeSessionTab('shopping', 'list');
    if (mod === 'pinboard') {
      writeSessionTab('pinboard', 'open');
      resetMemberFilter();
    }
    if (mod === 'weather' && places[0]) setActivePlace(places[0].id);
    if (mod) openModule(mod);
  };

  /* ---------------- size menu */
  const [sizeMenu, setSizeMenu] = useState<{ id: string; rect: DOMRect } | null>(null);
  const [wasEditing, setWasEditing] = useState(editing);
  if (wasEditing !== editing) {
    setWasEditing(editing);
    if (!editing) setSizeMenu(null);
    if (editing && jumpIdx !== null) setJumpIdx(null);
  }
  const menuWidget = sizeMenu && layout.find((w) => w.id === sizeMenu.id);

  /* ---------------- smooth layout changes (FLIP): widgets glide from their old place and size */
  const flipBoxes = useRef(new Map<string, { x: number; y: number; w: number; h: number; size: WidgetSize }>());
  const screenKey = JSON.stringify([page.id, matrix, screen.offset]);
  const previousPage = useRef(screenKey);
  useLayoutEffect(() => {
    if (previousPage.current === screenKey) return;
    previousPage.current = screenKey;
    setSizeMenu(null);
    endPress();
    swipe.current = null;
    if (dragId.current) {
      window.clearTimeout(dwell.current);
      dwell.current = 0;
      dragId.current = null;
      dragOff.current = null;
      dragPos.current = null;
      gridMetricsRef.current = null;
      setDrag(null);
    }
    flipBoxes.current.clear();
    const grid = gridRef.current;
    if (!grid) return;
    grid.scrollTop = 0;
    const skipFade = skipPageFadeRef.current;
    skipPageFadeRef.current = false;
    if (!skipFade && grid.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      grid.animate(
        [
          { opacity: 0.35, translate: '10px 0' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 210, easing: 'ease-out' },
      );
  }, [screenKey, gridRef]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const stage = stageRef.current;
    if (!grid || !stage || editing || rows) return;
    const update = () => stage.classList.toggle('has-more', grid.scrollHeight - grid.clientHeight - grid.scrollTop > 10);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    grid.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      grid.removeEventListener('scroll', update);
      stage.classList.remove('has-more');
    };
  }, [editing, gridRef, stageRef, layout, cols, rowH, rows]);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prev = flipBoxes.current;
    const next = new Map<string, { x: number; y: number; w: number; h: number; size: WidgetSize }>();
    grid.querySelectorAll<HTMLElement>(':scope > [data-wid]').forEach((el) => {
      const id = el.dataset.wid!;
      const box = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, size: el.dataset.size as WidgetSize };
      next.set(id, box);
      if (reduce || !el.animate) return;
      const old = prev.get(id);
      if (!old) {
        if (prev.size > 0) {
          el.animate(
            [
              { opacity: 0, scale: '0.88' },
              { opacity: 1, scale: '1' },
            ],
            { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' },
          );
          if (!rows) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
        }
        return;
      }
      const dx = old.x + old.w / 2 - (box.x + box.w / 2);
      const dy = old.y + old.h / 2 - (box.y + box.h / 2);
      const sx = old.w / box.w;
      const sy = old.h / box.h;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.005 && Math.abs(sy - 1) < 0.005) return;
      // `translate`/`scale` are separate from `transform`, so the wiggle keeps running
      el.animate(
        [
          { translate: `${dx}px ${dy}px`, scale: `${sx} ${sy}` },
          { translate: '0 0', scale: '1 1' },
        ],
        {
          duration: 380,
          easing: 'cubic-bezier(.2,.8,.2,1)',
        },
      );
      // new size: let the content fade in instead of showing it stretched
      if (old.size !== box.size) {
        el.querySelector('.dw-inner')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 380 });
      }
    });
    flipBoxes.current = next;
  }, [layout, cols, rows, size.width, gridRef]);

  const dragged = drag && layout.find((w) => w.id === drag.id);

  // Live 1:1 catchable launcher touch drag with critically-damped spring settle.
  const pagerDragRef = useRef({ runSpringTo, applyTrackAndWorm, getStride, slideCount: allSlides.length });
  useLayoutEffect(() => {
    pagerDragRef.current = { runSpringTo, applyTrackAndWorm, getStride, slideCount: allSlides.length };
  });

  useEffect(() => {
    if (!canPage || editing) {
      swipe.current = null;
      return;
    }
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        swipe.current = null;
        return;
      }
      if (hasHorizontalScrollableAncestor(e.target, viewport)) return;
      const touch = e.touches[0];
      swipe.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastT: performance.now(),
        dx: 0,
        vx: 0,
        startTrackX: springRef.current.x,
        locked: 'none',
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = swipe.current;
      if (!s || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;
      if (s.locked === 'y') return;
      const spring = springRef.current;
      if (s.locked === 'none') {
        if (Math.hypot(dx, dy) < SWIPE_LOCK_PX) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
          s.locked = 'y';
          return;
        }
        s.locked = 'x';
        endPress();
        suppressClick.current = true;
        if (spring.raf) {
          cancelAnimationFrame(spring.raf);
          spring.raf = 0;
        }
        spring.animating = false;
        spring.dragging = true;
        // Re-anchor cleanly to the exact pixel where the spring was caught mid-flight.
        s.startTrackX = spring.x;
        s.startX = touch.clientX;
        s.lastX = touch.clientX;
        s.lastT = performance.now();
        s.dx = 0;
        s.vx = 0;
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const dt = Math.max(1, now - s.lastT);
      const instantVx = ((touch.clientX - s.lastX) / dt) * 1000; // px/s
      s.vx = s.vx * 0.35 + instantVx * 0.65;
      s.lastX = touch.clientX;
      s.lastT = now;
      s.dx = touch.clientX - s.startX;

      const stride = pagerDragRef.current.getStride();
      const maxX = Math.max(0, pagerDragRef.current.slideCount - 1) * stride;
      const rawX = s.startTrackX - s.dx;
      let clampedX = rawX;
      if (rawX < 0) {
        clampedX = (rawX * 0.28) / (1 + Math.abs(rawX) / (stride * 1.1));
      } else if (rawX > maxX) {
        const over = rawX - maxX;
        clampedX = maxX + (over * 0.28) / (1 + over / (stride * 1.1));
      }
      spring.x = clampedX;
      if (!spring.dragRaf) {
        spring.dragRaf = requestAnimationFrame(() => {
          spring.dragRaf = 0;
          pagerDragRef.current.applyTrackAndWorm(spring.x, pagerDragRef.current.getStride());
        });
      }
    };

    const finishDrag = (cancelled: boolean) => {
      const s = swipe.current;
      swipe.current = null;
      const spring = springRef.current;
      if (!s || s.locked !== 'x') return;
      spring.dragging = false;
      if (spring.dragRaf) {
        cancelAnimationFrame(spring.dragRaf);
        spring.dragRaf = 0;
      }
      const stride = pagerDragRef.current.getStride();
      const maxIdx = Math.max(0, pagerDragRef.current.slideCount - 1);
      const baseIdx = Math.max(0, Math.min(maxIdx, Math.round(s.startTrackX / stride)));
      // Track velocity is opposite to finger velocity (finger left -> trackX increases).
      const trackVel = cancelled ? 0 : Math.max(-3600, Math.min(3600, -s.vx));
      let targetIdx = baseIdx;
      if (!cancelled) {
        const deltaSlides = (spring.x - baseIdx * stride) / stride;
        if (Math.abs(deltaSlides) > 0.5) {
          targetIdx = Math.max(0, Math.min(maxIdx, Math.round(spring.x / stride)));
        } else if (baseIdx < maxIdx && (deltaSlides >= SWIPE_COMMIT_RATIO || (trackVel >= SWIPE_FLICK_V && deltaSlides >= 0.04))) {
          targetIdx = baseIdx + 1;
        } else if (baseIdx > 0 && (deltaSlides <= -SWIPE_COMMIT_RATIO || (trackVel <= -SWIPE_FLICK_V && deltaSlides <= -0.04))) {
          targetIdx = baseIdx - 1;
        }
      }
      pagerDragRef.current.runSpringTo(targetIdx, trackVel);
    };

    const onTouchEnd = () => finishDrag(false);
    const onTouchCancel = () => finishDrag(true);

    viewport.addEventListener('touchstart', onTouchStart, { passive: true });
    viewport.addEventListener('touchmove', onTouchMove, { passive: false });
    viewport.addEventListener('touchend', onTouchEnd, { passive: true });
    viewport.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      viewport.removeEventListener('touchstart', onTouchStart);
      viewport.removeEventListener('touchmove', onTouchMove);
      viewport.removeEventListener('touchend', onTouchEnd);
      viewport.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [canPage, editing, viewportRef]);

  useEffect(() =>
    onDashboardScreenRequest((direction) => {
      if (editing) return false;
      const targetIdx = activeSlideIndex + (direction === 'next' ? 1 : -1);
      if (targetIdx < 0 || targetIdx >= allSlides.length) return false;
      runSpringTo(targetIdx, 0);
      return true;
    }),
  );

  const mountedSlideIndices = useMemo(() => {
    if (editing || !canPage || size.width <= 0) return [activeSlideIndex];
    const out: number[] = [];
    for (let i = 0; i < allSlides.length; i++) {
      if (Math.abs(i - activeSlideIndex) <= 1 || i === jumpIdx) out.push(i);
    }
    return out;
  }, [editing, canPage, size.width, activeSlideIndex, allSlides.length, jumpIdx]);

  return (
    <DashCtx.Provider value={data}>
      {launchError && (
        <OverlayToast tone="danger" onClose={() => setLaunchError('')}>
          {launchError}
        </OverlayToast>
      )}
      {hasPages && (
        <div className="dash-page-tabs">
          <ViewTabs
            options={pages.map((p) => ({ id: p.id, label: pageTitle(p) }))}
            value={page.id}
            ariaLabel={t('dashboard.pages')}
            onChange={(id) => {
              if (!drag) {
                setSizeMenu(null);
                slideToPageId(id);
              }
            }}
          />
        </div>
      )}
      <div ref={stageRef} className="dash-stage">
        <div className={`dash-toolbar-wrap ${editing ? 'open' : ''}`} aria-hidden={!editing} inert={!editing}>
          <div className="dash-toolbar">
            <span className="dash-hint muted">{t('dashboard.hint')}</span>
            <span className="board-spacer" />
            <button
              type="button"
              className="icon-btn dash-more"
              aria-label={t('dashboard.pages')}
              title={t('dashboard.pages')}
              aria-haspopup="dialog"
              onClick={() => setManagePages(true)}
            >
              <GlyphIcon name="wappMore" glyph="•••" />
            </button>
            <button className="btn" onClick={() => setGallery(true)}>
              {t('dashboard.addWidget')}
            </button>
            <button className="btn primary" onClick={() => onEditing(false)}>
              {t('common.done')}
            </button>
          </div>
        </div>
        <main ref={viewportRef} className={`dash-pager-viewport ${canPage && !editing ? 'can-page' : ''}`}>
          <div ref={trackRef} className="dash-pager-track">
            {mountedSlideIndices.map((idx) => {
              const slide = allSlides[idx];
              if (!slide) return null;
              const isActive = idx === activeSlideIndex;
              const slideWidgets = isActive ? layout : slide.widgets;
              const slideCells = isActive ? cells : slide.cells;
              const slideWeatherPrompt = isActive ? weatherPrompt : slide.weatherPrompt;
              return (
                <div
                  key={slide.key}
                  className="dash-slide"
                  style={{ left: `calc(${idx} * (100% + ${PAGER_GAP}px))` }}
                  aria-hidden={!isActive || undefined}
                  inert={!isActive}
                >
                  <div
                    ref={isActive ? gridRef : undefined}
                    className={`${isActive ? 'dash' : 'dash-neighbor-grid'} ${rows ? 'matrix' : ''} ${canPage ? 'paged' : ''} ${isActive && editing ? 'editing' : ''} ${isActive && drag ? 'dragging' : ''}`}
                    style={{ '--cols': cols, '--rows': rows, '--row': `${rowH}px`, '--gap': `${GAP}px` } as CSSProperties}
                  >
                    {size.width > 0 &&
                      slideWidgets.map((w, i) => {
                        const s = SIZES[w.size];
                        const Comp = WIDGET_COMPONENTS[w.type];
                        const span = Math.min(s.w, cols);
                        // wiggle angle so the corners move ~1.2px whatever the widget's size
                        const halfDiag = Math.hypot(span * cellW + (span - 1) * GAP, s.h * rowH + (s.h - 1) * GAP) / 2;
                        const wig = Math.min(0.9, Math.max(0.12, (1.2 / halfDiag) * (180 / Math.PI)));
                        const target = isActive && !editing && widgetDef(w.type).module;
                        return (
                          <section
                            key={w.id}
                            data-wid={w.id}
                            data-size={w.size}
                            className={`dw dw-${w.type} size-${w.size} ${isActive && drag?.id === w.id ? 'placeholder' : ''} ${isActive && sizeMenu?.id === w.id ? 'menu-open' : ''}`}
                            style={
                              {
                                gridColumn: `${slideCells[i].x + 1} / span ${span}`,
                                gridRow: `${slideCells[i].y + 1} / span ${s.h}`,
                                '--i': i,
                                '--wig': `${wig.toFixed(3)}deg`,
                                '--edit-scale': 1 - 52 / (rowH * s.h + (s.h - 1) * GAP),
                              } as CSSProperties
                            }
                            onPointerDown={isActive ? onPointerDown(w) : undefined}
                            onClick={isActive ? onClick(w) : undefined}
                            tabIndex={target ? 0 : undefined}
                            aria-label={target ? (w.type === 'cycle' ? t('cycle.privateArea') : widgetDef(w.type).title) : undefined}
                            onKeyDown={
                              isActive
                                ? (e) => {
                                    if (!target || e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
                                    e.preventDefault();
                                    if (!e.repeat) onClick(w)();
                                  }
                                : undefined
                            }
                            onContextMenu={isActive ? (e) => e.preventDefault() : undefined}
                          >
                            <div className="dw-inner" inert={isActive && editing}>
                              <ErrorBoundary label={widgetDef(w.type).title} compact>
                                {slideWeatherPrompt && w.id !== slideWeatherPrompt && WIDGET_OWNER_MODULE[w.type] === 'weather' ? (
                                  <div className="dash-weather-wait">
                                    <strong>{widgetDef(w.type).title}</strong>
                                    <span aria-hidden>—</span>
                                  </div>
                                ) : (
                                  <Comp size={w.size} widget={w} />
                                )}
                              </ErrorBoundary>
                            </div>
                            {isActive && editing && (
                              <>
                                <button
                                  className="dw-edit-btn dw-remove"
                                  aria-label={t('dashboard.removeWidget', { title: widgetDef(w.type).title })}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (w.id === anchor) setAnchor(layout.find((item) => item.id !== w.id)?.id ?? '');
                                    removeWidget(w.id, page.id);
                                  }}
                                >
                                  <svg className="dw-remove-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden>
                                    <line x1="2.2" y1="6" x2="9.8" y2="6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                                  </svg>
                                </button>
                                {(hasPages || widgetDef(w.type).sizes.length > 1) && (
                                  <button
                                    className="dw-edit-btn dw-resize"
                                    aria-label={t('dashboard.resize', { size: SIZES[w.size].label, w: s.w, h: s.h })}
                                    aria-haspopup="menu"
                                    aria-expanded={sizeMenu?.id === w.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setSizeMenu((m) => (m?.id === w.id ? null : { id: w.id, rect }));
                                    }}
                                  >
                                    <SizeGlyph size={w.size} />
                                    {s.w}×{s.h}
                                  </button>
                                )}
                              </>
                            )}
                          </section>
                        );
                      })}
                    {/* free places while editing: a widget can be moved into any of them */}
                    {isActive &&
                      size.width > 0 &&
                      free.map((c) => (
                        <div
                          key={`hole-${c.x}-${c.y}`}
                          className="dash-hole"
                          aria-hidden
                          style={{ gridColumn: `${c.x + 1} / span 1`, gridRow: `${c.y + 1} / span 1` }}
                        />
                      ))}
                    {(!isActive || !editing) && size.width > 0 && slideWidgets.length === 0 && (
                      <div className="dash-empty">
                        <p>{t('dashboard.empty')}</p>
                        {isActive && (
                          <button
                            className="btn primary"
                            onClick={() => {
                              onEditing(true);
                              setGallery(true);
                            }}
                          >
                            {t('dashboard.addWidgetLong')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </main>
        {screens.length > 1 && (
          <nav className="dash-screens" aria-label={t('dashboard.pages')}>
            <div className="dash-dots">
              <div className="dash-dots-btns">
                {screens.map((s, i) => (
                  <button
                    key={s.offset}
                    type="button"
                    className={`dash-dot-btn ${i === screenIndex ? 'active' : ''}`}
                    aria-label={t('dashboard.screenCount', { current: i + 1, total: screens.length })}
                    aria-current={i === screenIndex ? 'page' : undefined}
                    disabled={!!drag}
                    onClick={() => slideToScreenIndex(i)}
                  >
                    <span className="dash-dot" aria-hidden />
                  </button>
                ))}
              </div>
              <span ref={wormRef} className="dash-dot-worm" aria-hidden />
            </div>
          </nav>
        )}
      </div>
      {drag && dragged && (
        <div
          ref={ghostRef}
          inert
          className={`dw dw-${dragged.type} size-${dragged.size} dw-ghost`}
          style={{
            left: 0,
            top: 0,
            width: drag.w,
            height: drag.h,
            transform: `translate3d(${drag.x - drag.offX}px, ${drag.y - drag.offY}px, 0) scale(1.04)`,
          }}
        >
          <div className="dw-inner">
            {(() => {
              const Comp = WIDGET_COMPONENTS[dragged.type];
              return <Comp size={dragged.size} widget={dragged} />;
            })()}
          </div>
        </div>
      )}
      {gallery && <Gallery pageId={page.id} onClose={() => setGallery(false)} />}
      {managePages && <PageEditor pages={pages} page={page} onSelect={setPageId} onClose={() => setManagePages(false)} />}
      {sizeMenu && menuWidget && (
        <SizeMenu
          widget={menuWidget}
          destinations={pages.filter((p) => p.id !== page.id)}
          onTransfer={(to) => {
            transferWidget(menuWidget.id, page.id, to);
            setAnchor(menuWidget.id);
            setPageId(to);
          }}
          onSelectRoute={(routeId) => {
            setWidgetRoute(menuWidget.id, routeId, page.id);
            setSizeMenu(null);
          }}
          anchor={sizeMenu.rect}
          onPick={(s) => {
            setAnchor(menuWidget.id);
            resizeWidget(menuWidget.id, s, page.id);
            setSizeMenu(null);
          }}
          onClose={() => setSizeMenu(null)}
        />
      )}
    </DashCtx.Provider>
  );
}

/** footprint of a widget size, drawn in a 3×2 grid */
function SizeGlyph({ size }: { size: WidgetSize }) {
  const { w, h } = SIZES[size];
  return (
    <span className="size-glyph" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <i key={i} className={i % 3 < w && Math.floor(i / 3) < h ? 'on' : ''} />
      ))}
    </span>
  );
}

const MENU_W = 250;
const MENU_CLOSE_MS = 140;

/** pick one of the sizes the widget offers – shown next to the size button, outside the wiggling grid */
function SizeMenu({
  destinations,
  onTransfer,
  onSelectRoute,
  widget,
  anchor,
  onPick,
  onClose,
}: {
  destinations: DashboardPage[];
  onTransfer: (id: string) => void;
  onSelectRoute?: (routeId?: string) => void;
  widget: WidgetInstance;
  anchor: DOMRect;
  onPick: (s: WidgetSize) => void;
  onClose: () => void;
}) {
  const miniApps = useMiniApps();
  const { routes: allRoutes } = useDeparturesStore();
  const roadRoutes = useMemo(
    () => (widget.type === 'routeMap' ? allRoutes.filter((r) => r.mode !== 'transit') : []),
    [allRoutes, widget.type],
  );
  const def = widgetDef(widget.type);
  const extSpec =
    widget.type === 'miniapp' ? miniApps.installed.find((m) => m.manifest.id === widget.miniAppId)?.manifest.widget : undefined;
  const sizes = extSpec?.sizes.length ? extSpec.sizes : def.sizes;
  const routeExtraH = roadRoutes.length > 0 ? 44 + (roadRoutes.length + 1) * 48 : 0;
  const height = Math.min(
    window.innerHeight - 16,
    44 + sizes.length * 54 + routeExtraH + (destinations.length ? 44 + destinations.length * 48 : 0),
  );
  const below = anchor.bottom + 8 + height < window.innerHeight;
  const top = below ? anchor.bottom + 8 : Math.max(8, anchor.top - 8 - height);
  const left = Math.min(window.innerWidth - MENU_W - 8, Math.max(8, anchor.right - MENU_W));
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const trigger = document.activeElement;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const requestClose = (after?: () => void) => {
    if (closeTimer.current !== undefined) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      after?.();
      onClose();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      after?.();
      onClose();
    }, MENU_CLOSE_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && requestClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  return (
    <>
      <div className="size-menu-backdrop" onPointerDown={() => requestClose()} />
      <div
        className={`size-menu ${closing ? 'closing' : ''}`}
        ref={menuRef}
        role="menu"
        onKeyDown={(e) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab'].includes(e.key)) return;
          e.preventDefault();
          const items = Array.from(e.currentTarget.querySelectorAll('button'));
          const index = items.indexOf(e.target as HTMLButtonElement);
          const delta = e.key === 'ArrowUp' || e.shiftKey ? -1 : 1;
          const target = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + delta + items.length) % items.length;
          items[target]?.focus();
        }}
        aria-label={t('dashboard.sizeOf', { title: def.title })}
        style={{ top, left, maxHeight: `calc(100dvh - ${top + 8}px)`, '--origin': below ? 'top right' : 'bottom right' } as CSSProperties}
      >
        <div className="size-menu-title">{t('dashboard.sizeTitle', { title: def.title })}</div>
        {sizes.map((s) => (
          <button
            key={s}
            role="menuitemradio"
            aria-checked={widget.size === s}
            className={`size-opt ${widget.size === s ? 'on' : ''}`}
            onClick={() => requestClose(() => onPick(s))}
          >
            <span className="size-opt-glyph">
              <SizeGlyph size={s} />
            </span>
            <span className="size-opt-label">{SIZES[s].label}</span>
            <span className="size-opt-dim">
              {SIZES[s].w} × {SIZES[s].h}
            </span>
          </button>
        ))}
        {roadRoutes.length > 0 && onSelectRoute && (
          <>
            <div className="size-menu-title">{t('departures.pickRouteMenuTitle')}</div>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={!widget.routeId}
              className={`size-opt ${!widget.routeId ? 'on' : ''}`}
              onClick={() => requestClose(() => onSelectRoute(undefined))}
            >
              <span className="size-opt-label">{t('departures.pickRouteAuto')}</span>
            </button>
            {roadRoutes.map((r) => (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={widget.routeId === r.id}
                className={`size-opt ${widget.routeId === r.id ? 'on' : ''}`}
                key={r.id}
                onClick={() => requestClose(() => onSelectRoute(r.id))}
              >
                <span className="size-opt-label">
                  {r.icon} {r.label}
                </span>
              </button>
            ))}
          </>
        )}
        {destinations.length > 0 && (
          <>
            <div className="size-menu-title">{t('dashboard.moveToPage')}</div>
            {destinations.map((p) => (
              <button
                type="button"
                className="size-opt dash-transfer"
                role="menuitem"
                key={p.id}
                onClick={() => requestClose(() => onTransfer(p.id))}
              >
                {pageTitle(p)}
              </button>
            ))}
          </>
        )}
      </div>
    </>
  );
}

function Gallery({ pageId, onClose }: { pageId: string; onClose: () => void }) {
  // app tiles, person-pinned birthday countdowns & route maps: pick target first
  const [pickingApp, setPickingApp] = useState(false);
  const [pickingBdaySize, setPickingBdaySize] = useState<WidgetSize | null>(null);
  const [pickingRouteSize, setPickingRouteSize] = useState<WidgetSize | null>(null);
  const { routes } = useDeparturesStore();
  const roadRoutes = useMemo(() => routes.filter((r) => r.mode !== 'transit'), [routes]);
  if (pickingApp)
    return (
      <AppPicker
        onClose={() => setPickingApp(false)}
        onPick={(app) => {
          addAppTile(app, pageId);
          onClose();
        }}
      />
    );
  if (pickingBdaySize)
    return (
      <BirthdayPersonPicker
        onClose={() => setPickingBdaySize(null)}
        onPick={(birthdayId) => {
          addBirthdayPersonWidget(birthdayId, pickingBdaySize, pageId);
          onClose();
        }}
      />
    );
  if (pickingRouteSize)
    return (
      <RouteWidgetPicker
        routes={roadRoutes}
        onClose={() => setPickingRouteSize(null)}
        onPick={(routeId) => {
          addRouteMapWidget(pickingRouteSize, routeId, pageId);
          onClose();
        }}
      />
    );
  return (
    <Modal onClose={onClose} layerClass="dash-gallery-backdrop" label={t('dashboard.gallery')}>
      <WidgetGalleryBody
        pageId={pageId}
        onPickApp={() => setPickingApp(true)}
        onPickBirthdayPerson={(size) => setPickingBdaySize(size)}
        onPickRouteMap={(size) => {
          if (roadRoutes.length === 0) {
            addRouteMapWidget(size, undefined, pageId);
            onClose();
          } else {
            setPickingRouteSize(size);
          }
        }}
        onClose={onClose}
      />
    </Modal>
  );
}

function RouteWidgetPicker({
  routes,
  onPick,
  onClose,
}: {
  routes: ReturnType<typeof useDeparturesStore>['routes'];
  onPick: (routeId?: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} label={t('departures.pickRouteTitle')}>
      <div className="modal bday-picker">
        <div className="event-editor-head">
          <h2>🗺️ {t('departures.pickRouteTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        <div className="bday-picker-list">
          <button type="button" className="bday-picker-row" onClick={() => onPick(undefined)}>
            <span className="bday-picker-name">
              <strong>{t('departures.pickRouteAuto')}</strong>
              <small className="muted">{t('departures.pickRouteAutoHint')}</small>
            </span>
          </button>
          {routes.map((r) => (
            <button key={r.id} type="button" className="bday-picker-row" onClick={() => onPick(r.id)}>
              <span className="bday-picker-name">
                <strong>
                  {r.icon} {r.label}
                </strong>
                <small className="muted">
                  {r.from.name} → {r.to.name}
                </small>
              </span>
              <span className="bday-picker-days">{t(`departures.modes.${r.mode}`)}</span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function BirthdayPersonPicker({ onPick, onClose }: { onPick: (birthdayId: string) => void; onClose: () => void }) {
  const { birthdays } = useBirthdays();
  const today = useToday();
  const sorted = useMemo(() => sortBirthdaysUpcoming(birthdays, today), [birthdays, today]);
  return (
    <Modal onClose={onClose} label={t('birthdays.pickPersonTitle')}>
      <div className="modal bday-picker">
        <div className="event-editor-head">
          <h2>🎯 {t('birthdays.pickPersonTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
        {sorted.length === 0 ? (
          <p className="muted">{t('birthdays.pickPersonEmpty')}</p>
        ) : (
          <div className="bday-picker-list">
            {sorted.map((u) => (
              <button key={u.birthday.id} type="button" className="bday-picker-row" onClick={() => onPick(u.birthday.id)}>
                <span className="bday-picker-name">
                  <strong>{u.birthday.name}</strong>
                  <small className="muted">
                    {fmt(u.date, { day: 'numeric', month: 'long' })}
                    {u.age !== undefined ? ` · ${t('birthdays.turnsAge', { age: u.age })}` : ''}
                  </small>
                </span>
                <span className="bday-picker-days">
                  {u.isToday ? t('birthdays.today') : t('birthdays.inDaysShort', { n: u.daysUntil })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
