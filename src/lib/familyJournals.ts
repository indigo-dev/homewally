import { publicDemo } from './publicDemo';

import { SHARED_CALENDARS_DB } from './sharedCalendarStore';

/** IndexedDB databases with the family's data and this device's open edits. */
const SHOPPING = 'fc.family.pilot';
const DOMAINS = 'fc.family.domains';
const BINDING = 'fc.family.pilot.binding';

/** Deletes a database. Other tabs close their connection on request, so none of them can write it back. */
function drop(name: string) {
  return new Promise<void>((resolve) => {
    // A frozen tab may keep the database open. The browser then deletes it as soon as that tab lets go.
    const limit = setTimeout(resolve, 3000);
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = req.onerror = () => {
      clearTimeout(limit);
      resolve();
    };
  });
}

/** After a confirmed revocation. The shopping journal empties itself and stays open for the status display. */
export const dropDomainJournals = () => drop(DOMAINS);

/**
 * Deletes everything family sync has stored unless this device is connected. Also runs at every start and thereby
 * catches interrupted disconnects and leftovers of older versions. The visible content of the Wapps is not touched.
 */
export async function dropUnboundJournals(): Promise<void> {
  // The demo shares its origin with the real app but sees a storage of its own.
  if (publicDemo || typeof indexedDB === 'undefined' || localStorage.getItem(BINDING) !== null) return;
  await Promise.all([drop(SHOPPING), drop(DOMAINS), drop(SHARED_CALENDARS_DB)]);
}
