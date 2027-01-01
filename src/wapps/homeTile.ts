import { addMiniAppWidget, addWidget, pagesOf, WIDGETS, type WidgetInstance } from '../lib/dashboard';
import type { StoreEntry } from './entries';

const belongs = (entry: StoreEntry, widget: WidgetInstance) =>
  entry.pack ? widget.miniAppId === entry.id : WIDGETS.some((def) => def.type === widget.type && def.module === entry.module);

/** The tile the store offers for the overview; nothing if the Wapp has none. */
function tileOf(entry: StoreEntry) {
  return entry.pack || entry.module === 'dashboard' ? undefined : WIDGETS.find((def) => def.module === entry.module);
}

export const hasTile = (entry: StoreEntry) => (entry.pack ? !!entry.pack.manifest.widget : !!tileOf(entry));

export const isOnOverview = (entry: StoreEntry, pages = pagesOf()) =>
  pages.some((page) => page.widgets.some((widget) => belongs(entry, widget)));

/** Adds one tile to the first page and returns its id, so that it can be taken back. */
export function putOnOverview(entry: StoreEntry): string | undefined {
  if (!hasTile(entry) || isOnOverview(entry)) return;
  if (entry.pack) addMiniAppWidget(entry.id, entry.pack.manifest.widget?.sizes?.[0] ?? 's');
  else {
    const tile = tileOf(entry)!;
    addWidget(tile.type, tile.sizes.includes('m') ? 'm' : tile.sizes[0]);
  }
  return pagesOf()[0].widgets.at(-1)?.id;
}
