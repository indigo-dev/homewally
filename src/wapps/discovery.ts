import type { CatalogModule } from './builtInCatalog';
import type { StoreEntry, WappModuleId } from './entries';
import type { WappCategory } from './catalog';

export const shelves: readonly WappCategory[] = ['family', 'home', 'focus', 'utilities'];

// A short editorial selection. Never use household, calendar or health data to rank suggestions.
const everyday: readonly CatalogModule[] = [
  'shopping',
  'pinboard',
  'meals',
  'weather',
  'waste',
  'timer',
  'birthdays',
  'cleaning',
  'departures',
  'reminders',
  'flatshare',
  'games',
];

/** What is still missing here, everyday Wapps first. Another one starts every day; the order is never based on data. */
export function windowDisplay(entries: readonly StoreEntry[], installed: ReadonlySet<WappModuleId>, day: number) {
  const missing = entries.filter((entry) => !installed.has(entry.module));
  const picks = everyday.flatMap((module) => missing.find((entry) => entry.module === module) ?? []);
  const start = picks.length ? day % picks.length : 0;
  return [...picks.slice(start), ...picks.slice(0, start), ...missing.filter((entry) => !picks.includes(entry))];
}

/** Does it work without a connection? 'some' = it works, only new content needs one. */
export type Connection = 'none' | 'some' | 'always';
const connections: Partial<Record<WappModuleId, Connection>> = {
  weather: 'always',
  departures: 'always',
  dashboard: 'some',
  calendar: 'some',
  waste: 'some',
  meals: 'some',
  frame: 'some',
};
/** Bundled packages never get network access. */
export const connectionOf = (entry: StoreEntry): Connection => connections[entry.module] ?? 'none';

export function storeCatalog(entries: readonly StoreEntry[], publicPage: boolean, launcher: boolean) {
  return entries.filter((item) => publicPage || launcher || !item.androidOnly);
}

const calendarModules = new Set<WappModuleId>([
  'myday',
  'timetable',
  'pinboard',
  'birthdays',
  'meds',
  'waste',
  'cycle',
  'meals',
  'training',
  'study',
  'finance',
  'prepping',
  'cleaning',
  'reminders',
  'pets',
  'health',
]);
const localOnly = new Set<WappModuleId>(['apps', 'frame', 'cycle']);

export function integrations(entry: StoreEntry): ('widget' | 'calendar' | 'sync' | 'voice')[] {
  if (entry.pack) return entry.pack.manifest.widget ? ['widget'] : [];
  const labels: ('widget' | 'calendar' | 'sync' | 'voice')[] = entry.module === 'dashboard' ? [] : ['widget'];
  if (calendarModules.has(entry.module)) labels.push('calendar');
  if (!localOnly.has(entry.module) && entry.module !== 'dashboard') labels.push('sync');
  labels.push('voice');
  return labels;
}
