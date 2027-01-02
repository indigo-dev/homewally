import { describe, expect, it } from 'vitest';
import { overallSyncStatus, resolveSyncFlow, syncStatusTone } from './familyConnectionFlow';

const REGULAR = { camera: false, guestPilot: true, regularFamily: true };

describe('resolveSyncFlow', () => {
  it('shows the start screen when idle without uid or scan', () => {
    expect(resolveSyncFlow({}, REGULAR)).toEqual({ view: 'start', stepper: null, step: 0 });
  });

  it('guides a guest smoothly through steps 1 → 2 → 3 → connected', () => {
    expect(resolveSyncFlow({}, { ...REGULAR, camera: true })).toEqual({ view: 'camera', stepper: 'guest', step: 1 });
    expect(resolveSyncFlow({ scanned: true }, REGULAR)).toEqual({ view: 'guestConsent', stepper: 'guest', step: 2 });
    expect(resolveSyncFlow({ uid: 'u1', code: 'ABCDE-12345' }, REGULAR)).toEqual({ view: 'guestWait', stepper: 'guest', step: 2 });
    expect(resolveSyncFlow({ uid: 'u1', role: 'editor' }, REGULAR)).toEqual({ view: 'approvedReady', stepper: 'guest', step: 3 });
    expect(resolveSyncFlow({ uid: 'u1', role: 'editor', preview: { lines: [] } }, REGULAR)).toEqual({
      view: 'firstSync',
      stepper: 'guest',
      step: 3,
    });
    expect(resolveSyncFlow({ uid: 'u1', role: 'editor', joined: true }, REGULAR)).toEqual({
      view: 'connected',
      stepper: null,
      step: 0,
    });
  });

  it('guides the first admin device through owner steps 1 → 2 → 3', () => {
    expect(resolveSyncFlow({ ownerSetup: true }, REGULAR)).toEqual({ view: 'ownerConfirm', stepper: 'owner', step: 1 });
    expect(resolveSyncFlow({ ownerSetup: true, uid: 'admin-1' }, REGULAR)).toEqual({ view: 'ownerWait', stepper: 'owner', step: 2 });
    expect(resolveSyncFlow({ ownerSetup: true, uid: 'admin-1', role: 'admin' }, REGULAR)).toEqual({
      view: 'approvedReady',
      stepper: 'owner',
      step: 3,
    });
    expect(resolveSyncFlow({ ownerSetup: true, uid: 'admin-1', role: 'admin', preview: { lines: [] } }, REGULAR)).toEqual({
      view: 'firstSync',
      stepper: 'owner',
      step: 3,
    });
  });

  it('tracks the 2-step admin invite stepper inside the connected view', () => {
    expect(resolveSyncFlow({ uid: 'a1', role: 'admin', joined: true, qr: 'data:image/png;base64,...' }, REGULAR)).toEqual({
      view: 'connected',
      stepper: 'invite',
      step: 1,
    });
    expect(
      resolveSyncFlow({ uid: 'a1', role: 'admin', joined: true, qr: 'data:image/png;base64,...', approval: '12345-ABCDE' }, REGULAR),
    ).toEqual({
      view: 'connected',
      stepper: 'invite',
      step: 2,
    });
  });

  it('prioritizes focused confirmation screens (disconnect / restore) and handles blocked & emulator modes', () => {
    expect(resolveSyncFlow({ uid: 'u1', joined: true, exit: { pending: 0, remote: 'ok' } }, REGULAR)).toEqual({
      view: 'disconnect',
      stepper: null,
      step: 0,
    });
    expect(resolveSyncFlow({ uid: 'u1', joined: true, restore: [] }, REGULAR)).toEqual({
      view: 'restore',
      stepper: null,
      step: 0,
    });
    expect(resolveSyncFlow({ uid: 'u1', blocked: true }, REGULAR)).toEqual({
      view: 'blocked',
      stepper: null,
      step: 0,
    });
    expect(resolveSyncFlow({ uid: 'u1' }, { camera: false, guestPilot: false, regularFamily: false })).toEqual({
      view: 'legacyWait',
      stepper: 'owner',
      step: 2,
    });
  });
});

describe('overallSyncStatus', () => {
  const area = (codes: string[], conflicts = 0) => ({ issues: codes.map((code) => ({ code })), conflicts: Array(conflicts).fill({}) });
  it('never reports "in sync" while another area is stuck', () => {
    expect(overallSyncStatus('synced')).toBe('synced');
    expect(overallSyncStatus('synced', area([]))).toBe('synced');
    expect(overallSyncStatus('synced', area(['retry']))).toBe('retry');
    expect(overallSyncStatus('synced', area(['retry', 'quota']))).toBe('quota');
    expect(overallSyncStatus('synced', area(['quota'], 1))).toBe('conflict');
    expect(overallSyncStatus('synced', area(['blocked'], 1))).toBe('areaIssue');
    expect(syncStatusTone('areaIssue')).toBe('warn');
  });
  it('does not call the connection broken because only the rules for shared calendars are missing', () => {
    const domainSync = { issues: [{ code: 'blocked', domain: 'sharedCalendars' }], conflicts: [] };
    expect(overallSyncStatus('synced', domainSync)).toBe('synced');
    expect(overallSyncStatus('synced', { ...domainSync, issues: [{ code: 'blocked', domain: 'meals' }] })).toBe('areaIssue');
  });
  it('keeps more important connection states', () => {
    expect(overallSyncStatus('offline', area(['retry'], 1))).toBe('offline');
    expect(overallSyncStatus('revoked', area(['blocked']))).toBe('revoked');
  });
});

describe('syncStatusTone', () => {
  it('maps sync states to semantic status tones', () => {
    expect(syncStatusTone('synced', 0, false)).toBe('ok');
    expect(syncStatusTone('synced', 2, false)).toBe('warn');
    expect(syncStatusTone('offline')).toBe('warn');
    expect(syncStatusTone('epoch-changed')).toBe('warn');
    expect(syncStatusTone('revoked')).toBe('danger');
    expect(syncStatusTone('blocked')).toBe('danger');
    expect(syncStatusTone('idle')).toBe('neutral');
  });
});
