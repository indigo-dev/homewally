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

export interface CoreModuleMeta {
  id: BuiltInModuleId;
  icon: string;
  core: boolean;
  widgets: readonly WidgetType[];
  nativeOnly?: boolean;
  settingsTab?: 'calendars';
}

/**
 * Architectural map of HomeWally's Core (`dashboard`, `calendar`) and pluggable built-in Mini-Apps.
 * Core modules stay always active; Mini-Apps keep their own local settings inside their view and can be toggled/reordered.
 */
export const BUILTIN_MODULE_DEFS: readonly CoreModuleMeta[] = [
  { id: 'dashboard', icon: '🏠', core: true, widgets: ['clock'] },
  { id: 'calendar', icon: '📅', core: true, widgets: ['events', 'family', 'holidays'], settingsTab: 'calendars' },
  { id: 'timetable', icon: '🎒', core: false, widgets: ['timetable'] },
  { id: 'todos', icon: '📌', core: false, widgets: ['todos'] },
  { id: 'shopping', icon: '🛒', core: false, widgets: ['shopping'] },
  { id: 'weather', icon: '⛅', core: false, widgets: ['weather', 'pollen'] },
  { id: 'frame', icon: '🖼️', core: false, widgets: ['photos'] },
  { id: 'games', icon: '🎲', core: false, widgets: ['games'] },
  ...(isNative ? [{ id: 'apps' as const, icon: '📱', core: false, widgets: ['app'] as const, nativeOnly: true }] : []),
];

export const BUILTIN_MINI_APP_DEFS: readonly CoreModuleMeta[] = BUILTIN_MODULE_DEFS.filter((m) => !m.core);
export const CORE_MODULES_INFO_IDS: readonly BuiltInModuleId[] = BUILTIN_MODULE_DEFS.filter((m) => m.core).map((m) => m.id);

/** Maps every built-in widget type to the Mini-App (or Core) that owns it. */
export const WIDGET_OWNER_MODULE: Partial<Record<WidgetType, BuiltInModuleId>> = {
  timetable: 'timetable',
  todos: 'todos',
  shopping: 'shopping',
  weather: 'weather',
  pollen: 'weather',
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
