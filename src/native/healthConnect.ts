import { registerPlugin } from '@capacitor/core';
import { isRecord, persisted, usePersisted } from '../lib/persisted';
import { mergeHealthConnectData, trainingParticipants, trainingStore, type HealthConnectSyncPayload } from '../lib/training';
import { capabilities } from './platform';
import { configStore } from '../lib/config';
import { miniAppsStore } from '../modules/miniAppsStore';

interface HealthConnectBridgePlugin {
  syncTraining(opts?: { days?: number }): Promise<HealthConnectSyncPayload>;
}

const HealthConnectBridge = registerPlugin<HealthConnectBridgePlugin>('HealthConnectBridge');

/** Device-local Android Health Connect settings (never exported in backups or Family Sync). */
export interface HealthConnectSettings {
  enabled: boolean;
  memberId?: string;
  lastSyncedAt?: number;
}

function sanitizeHcSettings(raw: unknown): HealthConnectSettings {
  if (!isRecord(raw)) return { enabled: false };
  return {
    enabled: raw.enabled === true,
    ...(typeof raw.memberId === 'string' && raw.memberId ? { memberId: raw.memberId } : {}),
    ...(typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? { lastSyncedAt: raw.lastSyncedAt } : {}),
  };
}

export const healthConnectStore = persisted<HealthConnectSettings>('fc.training.healthConnect', sanitizeHcSettings);

export function pruneHealthConnectMember(memberId: string): void {
  healthConnectStore.set((cur) => (cur.memberId === memberId ? sanitizeHcSettings({ ...cur, memberId: undefined }) : cur));
}

export function useHealthConnectSettings() {
  const state = usePersisted(healthConnectStore);
  return {
    state,
    update: (patch: Partial<HealthConnectSettings>) => healthConnectStore.set((cur) => sanitizeHcSettings({ ...cur, ...patch })),
  };
}

export type HealthConnectSyncResult =
  { ok: true; workoutsAdded: number } | { ok: false; reason: 'unsupported' | 'requires_android_14' | 'denied' | 'error' };

const FRESH_MS = 30 * 60_000;

/** Opening Training brings in new workouts by itself, once the first sync was started by hand (it asks for permission). */
export function refreshHealthConnectTraining(): void {
  const { enabled, lastSyncedAt } = healthConnectStore.get();
  if (capabilities.healthConnect && enabled && lastSyncedAt && Date.now() - lastSyncedAt > FRESH_MS) void syncHealthConnectTraining();
}

/** Reads recent workouts from Android Health Connect and merges them into trainingStore. */
export async function syncHealthConnectTraining(days = 30): Promise<HealthConnectSyncResult> {
  if (!capabilities.healthConnect) return { ok: false, reason: 'unsupported' };
  const cfg = healthConnectStore.get();
  const valid = () =>
    healthConnectStore.get().enabled &&
    healthConnectStore.get().memberId === cfg.memberId &&
    trainingParticipants(configStore.get().members, miniAppsStore.get().builtInMembers?.training).some((m) => m.id === cfg.memberId);
  if (!valid()) return { ok: false, reason: 'error' };
  try {
    const payload = await HealthConnectBridge.syncTraining({ days });
    if (!valid()) return { ok: false, reason: 'error' };
    const before = trainingStore.get();
    const merged = mergeHealthConnectData(before, payload, cfg.memberId);
    if (merged.next !== before) trainingStore.set(merged.next);
    healthConnectStore.set((cur) => ({ ...cur, lastSyncedAt: Date.now() }));
    return { ok: true, workoutsAdded: merged.workoutsAdded };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('requires_android_14')) return { ok: false, reason: 'requires_android_14' };
    if (msg.includes('denied') || msg.includes('permission')) return { ok: false, reason: 'denied' };
    return { ok: false, reason: 'error' };
  }
}
