import { registerPlugin } from '@capacitor/core';
import type { ScheduledLocalNotification } from '../lib/localNotifications';
import { capabilities } from './platform';

interface LocalNotificationsBridgePlugin {
  syncSchedule(opts: { items: ScheduledLocalNotification[] }): Promise<{ scheduled: number }>;
  clearAll(): Promise<{ cleared: boolean }>;
}

const LocalNotificationsBridge = registerPlugin<LocalNotificationsBridgePlugin>('LocalNotificationsBridge');

export type NotificationSyncResult = { ok: true; scheduled: number } | { ok: false; reason: 'unsupported' | 'denied' | 'error' };

export async function syncAndroidLocalNotifications(items: ScheduledLocalNotification[]): Promise<NotificationSyncResult> {
  if (!capabilities.nativeNotifications) return { ok: false, reason: 'unsupported' };
  try {
    const res = await LocalNotificationsBridge.syncSchedule({ items });
    return { ok: true, scheduled: res?.scheduled ?? 0 };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('denied') || msg.includes('permission')) return { ok: false, reason: 'denied' };
    return { ok: false, reason: 'error' };
  }
}

export async function clearAndroidLocalNotifications(): Promise<void> {
  if (!capabilities.nativeNotifications) return;
  await LocalNotificationsBridge.clearAll().catch(() => {});
}
