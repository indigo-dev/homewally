import type { BuiltInModuleId, ModuleId } from '../components/ModuleNav';
import { isNative } from '../native/launcher';
import type { WidgetType } from '../lib/dashboard';
import {
  isBuiltInMiniAppEnabled,
  miniAppsStore,
  setBuiltInMiniAppEnabled,
  setInstalledMiniAppEnabled,
  type MiniAppsState,
  type ToggleableBuiltInId,
} from './miniAppsStore';

export type BuiltInMiniAppSettingsId =
  'timetable' | 'todos' | 'shopping' | 'meds' | 'waste' | 'cycle' | 'meals' | 'training' | 'study' | 'weather' | 'frame' | 'games' | 'apps';
export type MiniAppSettingsPluginId = BuiltInMiniAppSettingsId | `ext:${string}`;
export type MiniAppSettingsTabId = `miniapp:${MiniAppSettingsPluginId}`;

export interface CoreModuleMeta {
  id: Exclude<BuiltInModuleId, 'wappStore'>;
  icon: string;
  core: boolean;
  widgets: readonly WidgetType[];
  nativeOnly?: boolean;
  settingsTab?: 'calendars';
  /** Built-in Mini-Apps with settings register themselves as a settings plugin in the main Settings sidebar. */
  hasSettingsPlugin?: boolean;
}

/**
 * Architectural map of HomeWally's Core (`dashboard`, `calendar`) and pluggable built-in Mini-Apps.
 * Core modules stay always active; Mini-Apps can be toggled/reordered and plug their settings into Settings -> Mini-Apps.
 */
export const BUILTIN_MODULE_DEFS: readonly CoreModuleMeta[] = [
  { id: 'dashboard', icon: '🏠', core: true, widgets: ['clock'] },
  { id: 'calendar', icon: '📅', core: true, widgets: ['events', 'family', 'holidays'], settingsTab: 'calendars' },
  { id: 'timetable', icon: '🎒', core: false, widgets: ['timetable'], hasSettingsPlugin: true },
  { id: 'todos', icon: '📌', core: false, widgets: ['todos'], hasSettingsPlugin: true },
  { id: 'shopping', icon: '🛒', core: false, widgets: ['shopping'], hasSettingsPlugin: true },
  { id: 'birthdays', icon: '🎂', core: false, widgets: ['birthdays', 'birthdayPerson'] },
  { id: 'meds', icon: '💊', core: false, widgets: ['meds'], hasSettingsPlugin: true },
  { id: 'waste', icon: '🗑️', core: false, widgets: ['waste'], hasSettingsPlugin: true },
  { id: 'cycle', icon: '🌸', core: false, widgets: ['cycle'], hasSettingsPlugin: true },
  { id: 'meals', icon: '🍽️', core: false, widgets: ['meals'], hasSettingsPlugin: true },
  { id: 'training', icon: '🏋️', core: false, widgets: ['training'], hasSettingsPlugin: true },
  { id: 'study', icon: '🎓', core: false, widgets: ['study'], hasSettingsPlugin: true },
  { id: 'departures', icon: '🚆', core: false, widgets: ['departures'] },
  { id: 'finance', icon: '💶', core: false, widgets: [] },
  {
    id: 'weather',
    icon: '⛅',
    core: false,
    widgets: ['weather', 'wxHourly', 'wxWeek', 'wxWind', 'wxPrecip', 'wxAir', 'wxSun', 'wxUv', 'wxQuality'],
    hasSettingsPlugin: true,
  },
  { id: 'frame', icon: '🖼️', core: false, widgets: ['photos'], hasSettingsPlugin: true },
  { id: 'games', icon: '🎲', core: false, widgets: ['games'], hasSettingsPlugin: true },
  ...(isNative
    ? [{ id: 'apps' as const, icon: '📱', core: false, widgets: ['app'] as const, nativeOnly: true, hasSettingsPlugin: true }]
    : []),
];

export const BUILTIN_MINI_APP_DEFS: readonly CoreModuleMeta[] = BUILTIN_MODULE_DEFS.filter((m) => !m.core);
export const CORE_MODULES_INFO_IDS: readonly BuiltInModuleId[] = BUILTIN_MODULE_DEFS.filter((m) => m.core).map((m) => m.id);

export const isMiniAppSettingsTab = (tab: string): tab is MiniAppSettingsTabId => tab.startsWith('miniapp:');
export const miniAppSettingsPluginOf = (tab: MiniAppSettingsTabId): MiniAppSettingsPluginId =>
  tab.slice('miniapp:'.length) as MiniAppSettingsPluginId;

/** Resolves the deep-link settings tab for any active module (built-in or external `.wma` Mini-App). */
export function settingsTabForModule(
  id: ModuleId,
  miniApps: MiniAppsState = miniAppsStore.get(),
): 'family' | 'calendars' | 'miniApps' | MiniAppSettingsTabId {
  if (id === 'calendar') return 'calendars';
  if (isMiniAppModuleId(id)) {
    const ext = miniApps.installed.find((m) => m.manifest.id === miniAppIdOf(id));
    return ext?.manifest.hasSettings ? `miniapp:ext:${ext.manifest.id}` : 'miniApps';
  }
  const meta = BUILTIN_MODULE_DEFS.find((m) => m.id === id);
  if (meta?.hasSettingsPlugin) return `miniapp:${meta.id as BuiltInMiniAppSettingsId}`;
  return 'family';
}

/** Maps every built-in widget type to the Mini-App (or Core) that owns it. */
export const WIDGET_OWNER_MODULE: Partial<Record<WidgetType, BuiltInModuleId>> = {
  timetable: 'timetable',
  todos: 'todos',
  shopping: 'shopping',
  birthdays: 'birthdays',
  birthdayPerson: 'birthdays',
  meds: 'meds',
  waste: 'waste',
  cycle: 'cycle',
  meals: 'meals',
  training: 'training',
  study: 'study',
  departures: 'departures',
  weather: 'weather',
  wxWind: 'weather',
  wxPrecip: 'weather',
  wxAir: 'weather',
  wxSun: 'weather',
  wxUv: 'weather',
  wxQuality: 'weather',
  wxHourly: 'weather',
  wxWeek: 'weather',
  photos: 'frame',
  games: 'games',
  app: 'apps',
};

export const isMiniAppModuleId = (id: string): id is `miniapp:${string}` => id.startsWith('miniapp:');
export const miniAppIdOf = (id: string): string => (isMiniAppModuleId(id) ? id.slice('miniapp:'.length) : id);
export const toMiniAppModuleId = (miniAppId: string): ModuleId => `miniapp:${miniAppId}`;

/** Checks whether any module (built-in or external `.wma`) is currently active on this device. */
export function isAnyModuleEnabled(
  id: string,
  schoolEnabled: boolean,
  gamesEnabled: boolean,
  miniApps: MiniAppsState = miniAppsStore.get(),
): boolean {
  if (isMiniAppModuleId(id)) {
    const ext = miniApps.installed.find((m) => m.manifest.id === miniAppIdOf(id));
    return Boolean(ext && ext.enabled);
  }
  if (id === 'apps' && !isNative) return false;
  return isBuiltInMiniAppEnabled(id, miniApps, schoolEnabled, gamesEnabled);
}

export function setModuleEnabled(
  id: string,
  enabled: boolean,
  deps: { setSchool: (on: boolean) => void; setGames: (on: boolean) => void },
): void {
  if (isMiniAppModuleId(id)) {
    setInstalledMiniAppEnabled(miniAppIdOf(id), enabled);
    return;
  }
  if (id === 'timetable') deps.setSchool(enabled);
  else if (id === 'games') deps.setGames(enabled);
  else setBuiltInMiniAppEnabled(id as ToggleableBuiltInId, enabled);
}
