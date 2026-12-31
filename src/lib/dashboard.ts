import { publicDemo } from '../lib/publicDemo';
import { uid } from './id';
import { arrayOf, isRecord, persisted } from './persisted';
import { t } from '../i18n';
import { capabilities } from '../native/platform';
import type { ModuleId } from './moduleIds';

/**
 * Each page packs its own ordered widgets and manual positions. Pages live in
 * the device-local fc.dashboard backup field, never in family synchronization.
 */

export type WidgetType =
  | 'clock'
  | 'weather'
  | 'wxWind'
  | 'wxPrecip'
  | 'wxAir'
  | 'wxSun'
  | 'wxUv'
  | 'wxQuality'
  | 'wxHourly'
  | 'wxWeek'
  | 'events'
  | 'timetable'
  | 'myday'
  | 'presence'
  | 'pinboard'
  | 'shopping'
  | 'birthdays'
  | 'birthdayPerson'
  | 'meds'
  | 'waste'
  | 'cycle'
  | 'meals'
  | 'training'
  | 'study'
  | 'timer'
  | 'departures'
  | 'routes'
  | 'routeMap'
  | 'finance'
  | 'prepping'
  | 'cleaning'
  | 'reminders'
  | 'pets'
  | 'health'
  | 'flatshare'
  | 'photos'
  | 'holidays'
  | 'family'
  | 'games'
  | 'app'
  | 'battery'
  | 'miniapp';

/** Klein 1×1, Mittel 2×1, Hoch 1×2, Groß 2×2, Breit 3×2 */
export type WidgetSize = 's' | 'm' | 't' | 'l' | 'xl';

const size = (id: WidgetSize, w: number, h: number) => ({
  w,
  h,
  get label() {
    return t(`dashboard.sizes.${id}`);
  },
});

export const SIZES: Record<WidgetSize, { w: number; h: number; label: string }> = {
  s: size('s', 1, 1),
  m: size('m', 2, 1),
  t: size('t', 1, 2),
  l: size('l', 2, 2),
  xl: size('xl', 3, 2),
};

export interface WidgetDef {
  type: WidgetType;
  title: string;
  icon: string;
  description: string;
  sizes: WidgetSize[];
  /** module opened by tapping the widget */
  module?: ModuleId;
}

const DEFS: Omit<WidgetDef, 'title' | 'description'>[] = [
  { type: 'clock', icon: '🕰️', sizes: ['s', 'm'] },
  { type: 'events', icon: '📅', sizes: ['m', 't', 'l', 'xl'], module: 'calendar' },
  { type: 'family', icon: '👨‍👩‍👧', sizes: ['m', 't', 'l', 'xl'], module: 'calendar' },
  { type: 'weather', icon: '⛅', sizes: ['s', 'm', 'l', 'xl'], module: 'weather' },
  { type: 'wxHourly', icon: '📈', sizes: ['m', 'l', 'xl'], module: 'weather' },
  { type: 'wxWeek', icon: '🗓️', sizes: ['m', 'l', 'xl'], module: 'weather' },
  { type: 'wxWind', icon: '💨', sizes: ['s'], module: 'weather' },
  { type: 'wxPrecip', icon: '🌧️', sizes: ['s'], module: 'weather' },
  { type: 'wxAir', icon: '🌡️', sizes: ['s'], module: 'weather' },
  { type: 'wxSun', icon: '☀️', sizes: ['s'], module: 'weather' },
  { type: 'wxUv', icon: '🕶️', sizes: ['s'], module: 'weather' },
  { type: 'wxQuality', icon: '🌿', sizes: ['s'], module: 'weather' },
  { type: 'timetable', icon: '🎒', sizes: ['s', 'm', 't', 'l', 'xl'], module: 'timetable' },
  { type: 'myday', icon: '⭕', sizes: ['s', 'm', 't', 'l'], module: 'myday' },
  { type: 'presence', icon: '🏠', sizes: ['s', 'm', 'l'] },
  { type: 'pinboard', icon: '📌', sizes: ['s', 'm', 't', 'l'], module: 'pinboard' },
  { type: 'shopping', icon: '🛒', sizes: ['s', 'm', 't', 'l'], module: 'shopping' },
  { type: 'birthdays', icon: '🎂', sizes: ['s', 'm', 't', 'l'], module: 'birthdays' },
  { type: 'birthdayPerson', icon: '🎯', sizes: ['s', 'm'], module: 'birthdays' },
  { type: 'meds', icon: '💊', sizes: ['s', 'm', 't', 'l'], module: 'meds' },
  { type: 'waste', icon: '🗑️', sizes: ['s', 'm', 'l'], module: 'waste' },
  { type: 'cycle', icon: '🌸', sizes: ['s', 'm', 'l'], module: 'cycle' },
  { type: 'meals', icon: '🍽️', sizes: ['s', 'm', 'l'], module: 'meals' },
  { type: 'training', icon: '🏋️', sizes: ['s', 'm', 'l'], module: 'training' },
  { type: 'study', icon: '🎓', sizes: ['s', 'm', 'l'], module: 'study' },
  { type: 'timer', icon: '⏱️', sizes: ['s', 'm', 'l'], module: 'timer' },
  { type: 'departures', icon: '🚆', sizes: ['s', 'm', 'l'], module: 'departures' },
  { type: 'routes', icon: '🚗', sizes: ['s', 'm', 'l'], module: 'departures' },
  { type: 'routeMap', icon: '🗺️', sizes: ['m', 'l', 'xl'], module: 'departures' },
  { type: 'finance', icon: '💶', sizes: ['s', 'm', 'l'], module: 'finance' },
  { type: 'prepping', icon: '🛡️', sizes: ['s', 'm', 't', 'l'], module: 'prepping' },
  { type: 'cleaning', icon: '🧽', sizes: ['s', 'm', 't', 'l'], module: 'cleaning' },
  { type: 'reminders', icon: '🔔', sizes: ['s', 'm', 't', 'l'], module: 'reminders' },
  { type: 'pets', icon: '🐾', sizes: ['s', 'm', 't', 'l'], module: 'pets' },
  { type: 'health', icon: '🩺', sizes: ['s', 'm', 't', 'l'], module: 'health' },
  { type: 'flatshare', icon: '🔑', sizes: ['s', 'm', 't', 'l'], module: 'flatshare' },
  { type: 'photos', icon: '🖼️', sizes: ['s', 'm', 't', 'l', 'xl'], module: 'frame' },
  { type: 'holidays', icon: '🏖️', sizes: ['s', 'm'] },
  { type: 'games', icon: '🏆', sizes: ['s', 'm', 't', 'l'], module: 'games' },
  // Android-only widgets: app shortcut tiles and live tablet battery monitor
  ...(capabilities.battery ? [{ type: 'battery' as const, icon: '🔋', sizes: ['s' as const, 'm' as const, 't' as const] }] : []),
  ...(capabilities.appLauncher ? [{ type: 'app' as const, icon: '📱', sizes: ['s' as const] }] : []),
  { type: 'miniapp', icon: '🧩', sizes: ['s', 'm', 't', 'l'] },
];

/** the widgets with title and description in the active language */
export const WIDGETS: WidgetDef[] = DEFS.map((d) => ({
  ...d,
  get title() {
    return t(`dashboard.widgets.${d.type}.title`);
  },
  get description() {
    return t(`dashboard.widgets.${d.type}.description`);
  },
}));

export const widgetDef = (type: WidgetType) => WIDGETS.find((w) => w.type === type)!;

/** the Android app an app tile starts */
export interface AppLink {
  packageName: string;
  activity: string;
  label: string;
}

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  /** only for type 'app' */
  app?: AppLink;
  /** only for type 'miniapp' */
  miniAppId?: string;
  /** only for type 'birthdayPerson' */
  birthdayId?: string;
  /** optional pinned route ID for type 'routeMap' */
  routeId?: string;
  /** only for type 'clock': without the line of the day */
  plain?: boolean;
  /** Manual cell by matrix (e.g. '6x3') or legacy column count. Rows continue across screens. */
  pos?: Record<string, { x: number; y: number }>;
}

const isCell = (c: unknown): c is { x: number; y: number } =>
  isRecord(c) && Number.isInteger(c.x) && Number.isInteger(c.y) && (c.x as number) >= 0 && (c.y as number) >= 0;

/** keeps only valid hand-placed cells */
function cleanPos(w: WidgetInstance): WidgetInstance {
  if (w.pos === undefined) return w;
  const pos = isRecord(w.pos) ? Object.fromEntries(Object.entries(w.pos).filter(([, c]) => isCell(c))) : {};
  const { pos: _, ...rest } = w;
  return Object.keys(pos).length ? { ...rest, pos: pos as WidgetInstance['pos'] } : rest;
}

const isAppLink = (a: unknown): a is AppLink =>
  isRecord(a) && typeof a.packageName === 'string' && typeof a.activity === 'string' && typeof a.label === 'string';

/** Fills 6×3 on an iPad in landscape. */
const DEFAULT_LAYOUT: [WidgetType, WidgetSize][] = [
  ['clock', 'm'],
  ['weather', 'm'],
  ['holidays', 's'],
  ['wxQuality', 's'],
  ['events', 'l'],
  ['timetable', 't'],
  ['pinboard', 't'],
  ['shopping', 't'],
  ['photos', 't'],
];

const KEY = 'fc.dashboard';

function defaults(): WidgetInstance[] {
  const layout: [WidgetType, WidgetSize][] = publicDemo
    ? [
        ['clock', 'm'],
        ['weather', 'm'],
        ['birthdays', 'm'],
        ['events', 'l'],
        ['pinboard', 'l'],
        ['timetable', 'm'],
        ['shopping', 'm'],
      ]
    : DEFAULT_LAYOUT;
  return layout.map(([type, size]) => ({ id: uid(), type, size }));
}

const isWidget = (w: unknown): w is WidgetInstance =>
  isRecord(w) &&
  typeof w.id === 'string' &&
  WIDGETS.some((d) => d.type === w.type) &&
  widgetDef(w.type as WidgetType).sizes.includes(w.size as WidgetSize) &&
  (w.type !== 'app' || isAppLink(w.app)) &&
  (w.type !== 'miniapp' || (typeof w.miniAppId === 'string' && w.miniAppId.length > 0)) &&
  (w.type !== 'birthdayPerson' || (typeof w.birthdayId === 'string' && w.birthdayId.length > 0));

export interface DashboardPage {
  id: string;
  name: string;
  widgets: WidgetInstance[];
}

// Keep the original format until pages are customized. A single write covers
// both sides of a transfer, including empty pages and per-device positions.
type DashboardLayout = WidgetInstance[] | { pages: DashboardPage[] };
const FIRST_PAGE = 'home';
const cleanWidgets = (raw: unknown[]) => arrayOf(raw, isWidget).map(cleanPos);
export const dashboardLayout = persisted<DashboardLayout>(KEY, (raw) => {
  if (Array.isArray(raw)) return cleanWidgets(raw);
  if (!isRecord(raw) || !Array.isArray(raw.pages)) return defaults();
  const pages: DashboardPage[] = [];
  const seen = new Set<string>();
  for (const entry of raw.pages) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || !entry.id.trim() || seen.has(entry.id) || !Array.isArray(entry.widgets))
      continue;
    seen.add(entry.id);
    pages.push({ id: entry.id, name: typeof entry.name === 'string' ? entry.name.trim() : '', widgets: cleanWidgets(entry.widgets) });
  }
  return pages.length ? { pages } : defaults();
});

export function pagesOf(layout: DashboardLayout = dashboardLayout.get()): DashboardPage[] {
  return Array.isArray(layout) ? [{ id: FIRST_PAGE, name: '', widgets: layout }] : layout.pages;
}

export function pageTitle(page: DashboardPage) {
  return page.name || t('nav.dashboard');
}

function editWidgets(pageId: string | undefined, edit: (list: WidgetInstance[]) => WidgetInstance[]) {
  dashboardLayout.set((layout) => {
    const pages = pagesOf(layout);
    const target = pageId ?? pages[0].id;
    if (Array.isArray(layout)) return target === FIRST_PAGE ? edit(layout) : layout;
    return { pages: pages.map((p) => (p.id === target ? { ...p, widgets: edit(p.widgets) } : p)) };
  });
}

export function dashboardPageNameTaken(pages: DashboardPage[], name: string, exceptId?: string) {
  const key = name.trim().toLocaleLowerCase();
  return pages.some((p) => p.id !== exceptId && pageTitle(p).toLocaleLowerCase() === key);
}

export function addDashboardPage(name: string) {
  const page = { id: uid(), name: name.trim(), widgets: [] };
  if (!page.name || dashboardPageNameTaken(pagesOf(), page.name)) return;
  dashboardLayout.set((layout) => ({ pages: [...pagesOf(layout), page] }));
  return page.id;
}
export function renameDashboardPage(id: string, name: string) {
  if (!name.trim() || dashboardPageNameTaken(pagesOf(), name, id)) return;
  dashboardLayout.set((layout) => ({ pages: pagesOf(layout).map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) }));
}
export function moveDashboardPage(id: string, delta: -1 | 1) {
  dashboardLayout.set((layout) => {
    const pages = [...pagesOf(layout)];
    const from = pages.findIndex((p) => p.id === id);
    if (from < 0 || !pages[from + delta]) return layout;
    pages.splice(from + delta, 0, ...pages.splice(from, 1));
    return { pages };
  });
}
export function removeDashboardPage(id: string) {
  dashboardLayout.set((layout) => {
    const pages = pagesOf(layout);
    return pages.length > 1 ? { pages: pages.filter((p) => p.id !== id) } : layout;
  });
}
export function transferWidget(id: string, from: string, to: string) {
  dashboardLayout.set((layout) => {
    const pages = pagesOf(layout);
    const widget = pages.find((p) => p.id === from)?.widgets.find((w) => w.id === id);
    const dest = pages.find((p) => p.id === to);
    if (!widget || !dest || dest.widgets.some((w) => w.id === id)) return layout;
    const { pos: _, ...moved } = widget;
    return {
      pages: pages.map((p) =>
        p.id === from ? { ...p, widgets: p.widgets.filter((w) => w.id !== id) } : p === dest ? { ...p, widgets: [...p.widgets, moved] } : p,
      ),
    };
  });
}

export function addWidget(type: WidgetType, size: WidgetSize, pageId?: string) {
  editWidgets(pageId, (l) => [...l, { id: uid(), type, size }]);
}

/** adds a 1×1 tile that starts an Android app */
export function addAppTile(app: AppLink, pageId?: string) {
  const { packageName, activity, label } = app;
  editWidgets(pageId, (l) => [...l, { id: uid(), type: 'app', size: 's', app: { packageName, activity, label } }]);
}

/** adds a dashboard widget for an installed `.wma` Mini-App */
export function addMiniAppWidget(miniAppId: string, size: WidgetSize, pageId?: string) {
  editWidgets(pageId, (l) => [...l, { id: uid(), type: 'miniapp', size, miniAppId }]);
}

/** adds a birthday countdown widget pinned to a specific person */
export function addBirthdayPersonWidget(birthdayId: string, size: WidgetSize = 's', pageId?: string) {
  editWidgets(pageId, (l) => [...l, { id: uid(), type: 'birthdayPerson', size, birthdayId }]);
}

/** adds a visual route-map widget, optionally pinned to a specific saved route */
export function addRouteMapWidget(size: WidgetSize = 'l', routeId?: string, pageId?: string) {
  editWidgets(pageId, (l) => [...l, { id: uid(), type: 'routeMap', size, ...(routeId ? { routeId } : {}) }]);
}

/** updates the pinned route of a routeMap widget (undefined = automatic first road route) */
/** the clock with or without the line of the day */
export function setClockPlain(id: string, plain: boolean, pageId?: string) {
  editWidgets(pageId, (l) =>
    l.map((w) => {
      if (w.id !== id) return w;
      const { plain: _, ...rest } = w;
      return plain ? { ...rest, plain } : rest;
    }),
  );
}

export function setWidgetRoute(id: string, routeId?: string, pageId?: string) {
  editWidgets(pageId, (l) =>
    l.map((w) => {
      if (w.id !== id) return w;
      const { routeId: _, ...rest } = w;
      return routeId ? { ...rest, routeId } : rest;
    }),
  );
}

export function removeWidget(id: string, pageId?: string) {
  editWidgets(pageId, (l) => l.filter((w) => w.id !== id));
}

export function restoreWidget(widget: WidgetInstance, pageId?: string, index?: number) {
  editWidgets(pageId, (l) => {
    if (l.some((w) => w.id === widget.id)) return l;
    const next = [...l];
    const at = typeof index === 'number' && index >= 0 && index <= next.length ? index : next.length;
    next.splice(at, 0, widget);
    return next;
  });
}

export function resizeWidget(id: string, size: WidgetSize, pageId?: string) {
  editWidgets(pageId, (l) => l.map((w) => (w.id === id ? { ...w, size } : w)));
}

/** moves widget `id` to the position of `targetId` */
export function moveWidget(id: string, targetId: string, pageId?: string) {
  editWidgets(pageId, (l) => {
    const from = l.findIndex((w) => w.id === id);
    const to = l.findIndex((w) => w.id === targetId);
    if (from < 0 || to < 0 || from === to) return l;
    const next = [...l];
    const [w] = next.splice(from, 1);
    next.splice(to, 0, w);
    return next;
  });
}

/** A move in one matrix must not reorder the automatic layout in another. */
export function setPositions(cols: number | string, cells: Record<string, { x: number; y: number }>, pageId?: string) {
  editWidgets(pageId, (l) => {
    const key = String(cols);
    return l.map((w) => (cells[w.id] ? { ...w, pos: { ...w.pos, [key]: cells[w.id] } } : w));
  });
}

/** Templates replace only the first page, preserving other user-created grids. */
export function applyDashboardTemplate(layout: readonly (readonly [WidgetType, WidgetSize])[]) {
  editWidgets(undefined, () => layout.map(([type, size]) => ({ id: uid(), type, size })));
}

export function resetLayout(pageId?: string) {
  editWidgets(pageId, defaults);
}
