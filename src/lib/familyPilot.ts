import { familyHost } from './familyHost';
import { platform } from '../native/platform';
import { useSyncExternalStore } from 'react';
import { publicDemo } from './publicDemo';
import { dropDomainJournals, dropUnboundJournals } from './familyJournals';
import { connectShopping, shopping } from './shopping';
import { clearSyncedDomainStores, createActiveDomainsSource, createDomainStoreAdapters } from './familyDomainBridge';
import type { ExtendedSyncDomain } from './familyDomains';
import type { ShoppingRole } from './familyShopping';
type Row = { label?: string; itemId: string; qty: number };
type Status =
  | 'idle'
  | 'waiting'
  | 'loading'
  | 'synced'
  | 'reader'
  | 'offline'
  | 'retry'
  | 'quota'
  | 'blocked'
  | 'revoked'
  | 'conflict'
  | 'binding-changed'
  | 'sequence-conflict'
  | 'epoch-changed';
export interface DomainVersion {
  removed: boolean;
  /** Missing where the area is confidential or the record has no title. */
  label?: string;
}
export interface DomainSyncStatus {
  pending: number;
  issues: { domain: ExtendedSyncDomain; code: 'retry' | 'quota' | 'blocked' }[];
  conflicts: { domain: ExtendedSyncDomain; id: string; local: DomainVersion; remote: DomainVersion }[];
}
interface State {
  domainSync?: DomainSyncStatus | null;
  /** `calendars`: how many calendars the device shares */
  devices?: { uid: string; role: ShoppingRole; active: boolean; calendars?: number }[];
  /** Disconnecting stopped because shared calendars could not be removed from the family yet. */
  calendarsLeft?: boolean;
  diagnostics?: { epoch: number; active: number; tombstones: number; totalRows: number } | null;
  enabledDomains?: string[] | null;
  ownerSetup?: boolean;
  scanned?: boolean;
  project?: string;
  uid?: string;
  role?: ShoppingRole;
  status: Status;
  active?: boolean;
  joined?: boolean;
  blocked?: boolean;
  busy?: boolean;
  error?: boolean;
  saving?: boolean;
  pending?: number;
  conflicts?: { label?: string; id: string; local: number; remote: number }[];
  preview?: { lines: { label?: string; itemId: string; personal: number; family: number }[]; privateOnly: number; canWrite: boolean };
  exit?: { pending: number; remote: string };
  remote?: string;
  code?: string;
  qr?: string;
  approval?: string;
  restore?: Row[];
  copy?: Row[];
}
const host = familyHost(import.meta.env.MODE, import.meta.env.DEV, platform, globalThis.location?.origin ?? '', publicDemo);
export const cloudPilot = host === 'admin';
export const regularFamily = host === 'regular';
export const guestPilot = host === 'guest' || regularFamily;
export const pilotEnabled = host !== 'off';
let state: State = { status: 'idle' };
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
export const pilotState = () => state;
export function usePilot() {
  return useSyncExternalStore(subscribe, pilotState);
}
type Action =
  | 'devices'
  | 'hideDevices'
  | 'changeRole'
  | 'revoke'
  | 'configure'
  | 'clearProject'
  | 'reset'
  | 'scan'
  | 'join'
  | 'dropScan'
  | 'validate'
  | 'enroll'
  | 'request'
  | 'check'
  | 'invite'
  | 'inspect'
  | 'approve'
  | 'cancelInvite'
  | 'preview'
  | 'confirm'
  | 'family'
  | 'private'
  | 'discard'
  | 'resolveDomain'
  | 'backup'
  | 'restore'
  | 'acceptCopy'
  | 'exit'
  | 'disconnect'
  | 'reconnectEpoch'
  | 'cancel'
  | 'boot';
let run: ((action: Action, arg?: unknown) => Promise<void>) | undefined;
export async function pilotRuntime() {
  if (!pilotEnabled) throw Error('Pilot disabled');
  if (regularFamily || import.meta.env.MODE === 'family-pwa' || import.meta.env.MODE === 'family-android')
    return import('virtual:family-runtime');
  const path = '/backends/firebase/browser.mjs';
  return import(/* @vite-ignore */ path);
}
export async function pilot(action: Action, arg?: unknown) {
  if (!pilotEnabled || (!run && state.busy)) return;
  try {
    if (!run) {
      update({ busy: true });
      const { createPilot } = await pilotRuntime();
      run = createPilot({
        regularFamily,
        guestPilot,
        cloudPilot,
        connect: connectShopping,
        readPrivate: shopping.get,
        domains: createDomainStoreAdapters(),
        activeDomains: createActiveDomainsSource(),
        clearLocalSynced: clearSyncedDomainStores,
        dropDomainJournals,
        dropUnboundJournals,
        update,
      });
    }
    await run?.(action, arg);
  } catch {
    update({ error: true, busy: false });
  }
}
