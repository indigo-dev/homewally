export type SyncFlowView =
  | 'disconnect'
  | 'restore'
  | 'firstSync'
  | 'camera'
  | 'guestConsent'
  | 'ownerConfirm'
  | 'ownerWait'
  | 'guestWait'
  | 'legacyWait'
  | 'approvedReady'
  | 'connected'
  | 'blocked'
  | 'start';

export type StepperKind = 'guest' | 'owner' | 'invite' | null;

export interface SyncFlowInput {
  uid?: string;
  role?: string;
  joined?: boolean;
  blocked?: boolean;
  ownerSetup?: boolean;
  scanned?: boolean;
  code?: string;
  qr?: string;
  approval?: string;
  preview?: unknown;
  exit?: unknown;
  restore?: unknown;
}

export interface SyncFlowContext {
  camera: boolean;
  guestPilot: boolean;
  regularFamily: boolean;
}

export interface ResolvedSyncFlow {
  view: SyncFlowView;
  stepper: StepperKind;
  /** 1-based active step when `stepper` is set. */
  step: number;
}

/**
 * Maps the current family-sync runtime state into one unambiguous screen and optional stepper progress.
 * Guarantees that every state has a single clear user path with no competing controls.
 */
export function resolveSyncFlow(s: SyncFlowInput, ctx: SyncFlowContext): ResolvedSyncFlow {
  if (s.exit) return { view: 'disconnect', stepper: null, step: 0 };
  if (s.restore) return { view: 'restore', stepper: null, step: 0 };
  if (s.preview) {
    return { view: 'firstSync', stepper: s.ownerSetup || !ctx.guestPilot ? 'owner' : 'guest', step: 3 };
  }
  if (s.joined) {
    if (s.qr) return { view: 'connected', stepper: 'invite', step: s.approval ? 2 : 1 };
    return { view: 'connected', stepper: null, step: 0 };
  }
  if (s.role) {
    return { view: 'approvedReady', stepper: s.ownerSetup || !ctx.guestPilot ? 'owner' : 'guest', step: 3 };
  }
  if (s.blocked && s.uid) {
    return { view: 'blocked', stepper: null, step: 0 };
  }
  if (ctx.guestPilot) {
    if (ctx.regularFamily && s.ownerSetup && !s.uid) {
      return { view: 'ownerConfirm', stepper: 'owner', step: 1 };
    }
    if (ctx.camera) {
      return { view: 'camera', stepper: 'guest', step: 1 };
    }
    if (s.scanned) {
      return { view: 'guestConsent', stepper: 'guest', step: 2 };
    }
    if (ctx.regularFamily && s.ownerSetup && s.uid && !s.code) {
      return { view: 'ownerWait', stepper: 'owner', step: 2 };
    }
    if (s.uid && s.code) {
      return { view: 'guestWait', stepper: 'guest', step: 2 };
    }
    if (s.uid) {
      return { view: 'ownerWait', stepper: 'owner', step: 2 };
    }
    return { view: 'start', stepper: null, step: 0 };
  }
  if (s.uid) {
    return { view: 'legacyWait', stepper: 'owner', step: 2 };
  }
  return { view: 'start', stepper: null, step: 0 };
}

/** The shopping list may be fine while another area is stuck. The headline must not claim "in sync" then. */
/** A family whose project still has the previous rules: everything else works, only shared calendars wait for the upgrade. */
export const needsNewRules = (issue: { code: string; domain?: string }) => issue.domain === 'sharedCalendars' && issue.code === 'blocked';

export function overallSyncStatus<T extends string>(
  status: T,
  domainSync?: { issues: readonly { code: string; domain?: string }[]; conflicts: readonly unknown[] } | null,
): T | 'conflict' | 'quota' | 'retry' | 'areaIssue' {
  if (!domainSync || (status !== 'synced' && status !== 'reader')) return status;
  const codes = new Set(domainSync.issues.filter((issue) => !needsNewRules(issue)).map((issue) => issue.code));
  if (codes.has('blocked')) return 'areaIssue';
  if (domainSync.conflicts.length > 0) return 'conflict';
  if (codes.has('quota')) return 'quota';
  return codes.size > 0 ? 'retry' : status;
}

export type StatusTone = 'ok' | 'warn' | 'danger' | 'neutral';

export function syncStatusTone(status: string, pending = 0, saving = false): StatusTone {
  if (status === 'synced' && !pending && !saving) return 'ok';
  if (status === 'revoked' || status === 'blocked' || status === 'binding-changed' || status === 'sequence-conflict') return 'danger';
  if (
    status === 'offline' ||
    status === 'retry' ||
    status === 'quota' ||
    status === 'conflict' ||
    status === 'areaIssue' ||
    status === 'epoch-changed' ||
    status === 'waiting' ||
    pending > 0 ||
    saving
  ) {
    return 'warn';
  }
  return 'neutral';
}
