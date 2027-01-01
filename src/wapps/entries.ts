import type { ModuleId } from '../components/ModuleNav';
import { getLanguage, locale, t } from '../i18n';
import { pickLocalized } from '../modules/manifest';
import { BUILTIN_MODULE_DEFS, toMiniAppModuleId } from '../modules/registry';
import { builtInCategories, catalogModules, isCoreCatalogModule, type CatalogModule } from './builtInCatalog';
import { bundledCatalog, type CatalogWapp, type WappCategory } from './catalog';

export type WappModuleId = CatalogModule | `miniapp:${string}`;

const CORE_ICONS: Partial<Record<CatalogModule, string>> = {
  dashboard: '🏠',
  calendar: '📅',
  myday: '⭕',
};

export interface StoreEntry {
  id: string;
  module: WappModuleId;
  name: string;
  description: string;
  tagline?: string;
  icon: string;
  preview: string;
  category: WappCategory;
  author: string;
  official: boolean;
  core?: boolean;
  androidOnly?: boolean;
  pack?: CatalogWapp;
}

export function readWappEntries(lang = getLanguage()): StoreEntry[] {
  return [
    ...bundledCatalog.map((pack) => ({
      id: pack.manifest.id,
      module: toMiniAppModuleId(pack.manifest.id),
      name: pickLocalized(pack.manifest.name, pack.manifest.id, lang),
      description: pickLocalized(pack.manifest.description, '', lang),
      icon: pack.manifest.icon,
      preview: pack.preview,
      category: pack.category,
      author: pack.manifest.author ?? 'HomeWally',
      official: pack.official,
      pack,
    })),
    ...catalogModules.map((module) => ({
      id: module,
      module,
      name: t(`nav.${module}`),
      tagline: t(`wappsStore.taglines.${module}`),
      description: t(`settings.miniApps.descriptions.${module}`),
      icon: CORE_ICONS[module] ?? BUILTIN_MODULE_DEFS.find(({ id }) => id === module)?.icon ?? '📱',
      preview: `previews/built-in/${module}.jpg`,
      category: builtInCategories[module],
      author: 'HomeWally',
      official: true,
      core: isCoreCatalogModule(module),
      androidOnly: module === 'apps',
    })),
  ];
}

/** One sentence from everyday life, and what the Wapp takes off your hands. Packages only bring their description. */
export const pitchOf = (entry: StoreEntry) =>
  entry.pack ? entry.description : t(`wappsStore.stories.${entry.module as CatalogModule}.pitch`);
export const benefitsOf = (entry: StoreEntry) =>
  entry.pack ? [] : t(`wappsStore.stories.${entry.module as CatalogModule}.benefits`).split('\n');

export const INSTALL_STATES = ['all', 'installed', 'notInstalled'] as const;
export type InstallFilter = (typeof INSTALL_STATES)[number];

export function filterWappEntries(
  entries: readonly StoreEntry[],
  query: string,
  category: WappCategory | '',
  installed?: ReadonlySet<ModuleId>,
  status: InstallFilter = installed ? 'installed' : 'all',
) {
  const language = locale();
  const needle = query.trim().toLocaleLowerCase(language);
  return entries.filter(
    (entry) =>
      (!installed || status === 'all' || installed.has(entry.module) === (status === 'installed')) &&
      (!category || category === entry.category) &&
      (!needle ||
        [entry.name, entry.tagline, entry.description, entry.author].some((value) => value?.toLocaleLowerCase(language).includes(needle))),
  );
}

export function installedWappsInOrder(entries: readonly StoreEntry[], installed: ReadonlySet<ModuleId>, order: readonly ModuleId[]) {
  const byModule = new Map<ModuleId, StoreEntry>(
    entries.filter(({ module }) => installed.has(module)).map((entry) => [entry.module, entry]),
  );
  return [...new Set([...order, ...byModule.keys()])].flatMap((module) => byModule.get(module) ?? []);
}
