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

export function everydayPicks(entries: readonly StoreEntry[], installed: ReadonlySet<WappModuleId>) {
  return everyday
    .flatMap((module) => {
      const entry = entries.find((item) => item.module === module);
      return entry && !installed.has(module) ? [entry] : [];
    })
    .slice(0, 6);
}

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
