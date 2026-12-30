import { isBuiltInMiniAppEnabled, miniAppsStore } from '../modules/miniAppsStore';
import { onMinute } from './clock';
import { configStore } from './config';
import { fetchIcs, proxyOf } from './icsFetch';
import { WASTE_ICS_SYNC_INTERVAL_MS, sanitizeWasteSettings, syncWasteFromIcs, wasteSettingsStore, wasteStore } from './waste';

/** Pause after a failed attempt, so an offline device neither hammers the server nor waits 12 hours. */
export const WASTE_ICS_RETRY_MS = 30 * 60_000;

let busy = false;
let failed: { url: string; at: number } | null = null;

const within = (at: number | undefined, span: number, now: number) => at !== undefined && now >= at && now - at < span;

/** Loads the municipal ICS subscription if it is due. Errors stay silent; existing dates are kept. */
export async function refreshWasteIcsIfDue(): Promise<void> {
  const { icsUrl: url, icsLastSyncedAt } = wasteSettingsStore.get();
  if (!url || busy) return;
  const now = Date.now();
  if (within(icsLastSyncedAt, WASTE_ICS_SYNC_INTERVAL_MS, now)) return;
  if (failed?.url === url && within(failed.at, WASTE_ICS_RETRY_MS, now)) return;
  const { settings } = configStore.get();
  if (!isBuiltInMiniAppEnabled('waste', miniAppsStore.get(), settings.schoolEnabled, true)) return;

  busy = true;
  try {
    const text = await fetchIcs(proxyOf(settings), url);
    // The subscription was changed or removed while loading: its dates must not arrive any more.
    if (wasteSettingsStore.get().icsUrl !== url) return;
    syncWasteFromIcs(text, wasteStore.get(), new Date());
    wasteSettingsStore.set((cur) => sanitizeWasteSettings({ ...cur, icsLastSyncedAt: Date.now() }));
    failed = null;
  } catch {
    failed = { url, at: Date.now() };
  } finally {
    busy = false;
  }
}

/** Keeps the subscription current while the app runs, whichever view is open. */
export function startWasteIcsRefresh(): () => void {
  const check = () => void refreshWasteIcsIfDue();
  const online = () => {
    failed = null;
    check();
  };
  check();
  const stopClock = onMinute(check);
  window.addEventListener('online', online);
  return () => {
    stopClock();
    window.removeEventListener('online', online);
  };
}
