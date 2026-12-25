import type { BuiltInModuleId } from '../components/ModuleNav';
import type { WappCategory } from './catalog';

export type CatalogModule = Exclude<BuiltInModuleId, 'dashboard' | 'calendar'>;

export const builtInCategories = {
  myday: 'family',
  timetable: 'focus',
  todos: 'family',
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

/** Only built-in Wapps that run in the temporary web demo can be deep-linked. */
export function demoTarget(id: string | null) {
  return catalogModules.find((module) => module !== 'apps' && module === id);
}
