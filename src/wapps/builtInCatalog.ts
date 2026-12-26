import type { BuiltInModuleId } from '../lib/moduleIds';

export const WAPP_CATEGORIES = ['focus', 'family', 'home', 'utilities'] as const;
export type WappCategory = (typeof WAPP_CATEGORIES)[number];

export type CatalogModule = BuiltInModuleId;

export const CORE_CATALOG_MODULES: readonly CatalogModule[] = ['dashboard', 'calendar', 'myday', 'apps'];

export function isCoreCatalogModule(id: string): boolean {
  return id === 'dashboard' || id === 'calendar' || id === 'myday' || id === 'apps';
}

export const builtInCategories = {
  dashboard: 'home',
  calendar: 'family',
  myday: 'focus',
  timetable: 'focus',
  pinboard: 'family',
  shopping: 'home',
  birthdays: 'family',
  meds: 'home',
  waste: 'home',
  cycle: 'home',
  meals: 'home',
  training: 'focus',
  study: 'focus',
  timer: 'focus',
  departures: 'utilities',
  finance: 'family',
  prepping: 'home',
  cleaning: 'home',
  reminders: 'home',
  pets: 'home',
  health: 'family',
  flatshare: 'home',
  weather: 'utilities',
  frame: 'home',
  games: 'family',
  apps: 'utilities',
} as const satisfies Record<CatalogModule, WappCategory>;

export const catalogModules = Object.keys(builtInCategories) as CatalogModule[];

/** Only built-in optional Wapps that run in the temporary web demo can be deep-linked. */
export function demoTarget(id: string | null) {
  return catalogModules.find((module) => !isCoreCatalogModule(module) && module === id);
}
