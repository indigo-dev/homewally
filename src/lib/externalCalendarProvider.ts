import { registerCalendarProvider } from '../modules/calendarProviders';
import { expandNativeCalendarEvents, nativeCalendarStore } from '../native/calendarBridge';
import { davStore, expandDavCalendarEvents } from './davClient';

/**
 * Contributes cached Android CalendarContract and CalDAV events into the main Calendar views
 * and Events dashboard widget while keeping credentials strictly local on this device.
 */
registerCalendarProvider({
  moduleId: 'calendar',
  subscribe: (fn) => {
    const u1 = nativeCalendarStore.subscribe(fn);
    const u2 = davStore.subscribe(fn);
    return () => {
      u1();
      u2();
    };
  },
  getSnapshot: () => {
    const n = nativeCalendarStore.get();
    const d = davStore.get();
    return `${n.enabled}:${n.lastSyncedAt ?? 0}:${n.selectedIds.join(',')}:${JSON.stringify(n.options)}|${d.enabled}:${d.cachedEvents.length}:${d.accounts.map((a) => a.lastSyncedAt ?? 0).join(',')}`;
  },
  expand: (range) => [...expandNativeCalendarEvents(nativeCalendarStore.get(), range), ...expandDavCalendarEvents(davStore.get(), range)],
});
