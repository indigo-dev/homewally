import { useMemo } from 'react';
import { updateGamesSettings, useGamesSettings } from '../games/store';
import { configStore } from '../lib/config';
import { usePersisted } from '../lib/persisted';
import { setBuiltInMiniAppEnabled, uninstallBundledWapp, useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled, isMiniAppModuleId, miniAppIdOf } from '../modules/registry';
import { capabilities } from '../native/platform';
import { catalogModules, type CatalogModule } from './builtInCatalog';
import type { WappModuleId } from './entries';

export function useInstalledWapps() {
  const schoolEnabled = usePersisted(configStore).settings.schoolEnabled;
  const gamesEnabled = useGamesSettings().enabled;
  const miniApps = useMiniApps();
  const installed = useMemo(() => {
    const ids = new Set<WappModuleId>();
    for (const id of catalogModules) {
      if (isWappRequired(id) || isAnyModuleEnabled(id, schoolEnabled, gamesEnabled, miniApps)) ids.add(id);
    }
    for (const item of miniApps.installed) {
      if (item.enabled) ids.add(`miniapp:${item.manifest.id}`);
    }
    return ids;
  }, [schoolEnabled, gamesEnabled, miniApps]);
  return { installed, packages: miniApps.installed };
}

/** Built-in Wapps that are mandatory on the current platform and cannot be uninstalled. */
export function isWappRequired(id: WappModuleId): boolean {
  return id === 'dashboard' || id === 'calendar' || id === 'myday' || (id === 'apps' && capabilities.appLauncher);
}

// Keep the existing per-module settings as the backing state, including in older backups.
export function setBuiltInWappInstalled(id: CatalogModule, installed: boolean): void {
  if (id === 'dashboard' || id === 'calendar' || id === 'myday' || id === 'apps') return;
  if (id === 'timetable') {
    configStore.set((current) => ({ ...current, settings: { ...current.settings, schoolEnabled: installed } }));
  } else if (id === 'games') {
    updateGamesSettings({ enabled: installed });
  } else {
    setBuiltInMiniAppEnabled(id, installed);
  }
}

export function uninstallWapp(id: WappModuleId): void {
  if (isWappRequired(id) || id === 'apps') return;
  if (isMiniAppModuleId(id)) uninstallBundledWapp(miniAppIdOf(id));
  else setBuiltInWappInstalled(id, false);
}
