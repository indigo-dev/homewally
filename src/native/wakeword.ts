import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { capabilities } from './platform';

export interface WakeWordOptions {
  /** run offline "Hey Wally" keyword spotting */
  wakeWord: boolean;
  /** monitor room audio RMS level for silence/sound auto-sleep */
  soundMonitor: boolean;
  /** normalized RMS threshold (0..1) above which room sound counts as activity */
  soundThreshold: number;
  /** hold a PARTIAL_WAKE_LOCK so wake-word / sound-wake keeps listening while display is off */
  keepCpuAwake: boolean;
  /** wake the Android screen when room sound crosses soundThreshold */
  wakeOnSound: boolean;
  /** Route detections to the local settings test instead of starting voice commands. */
  testSessionId?: string;
}

export type WakeWordStartResult =
  { ok: true } | { ok: false; code: 'PERMISSION_DENIED' | 'START_FAILED' | 'UNSUPPORTED'; message?: string };

interface WakeWordPlugin {
  start(opts: WakeWordOptions): Promise<void>;
  stop(): Promise<void>;
  setPaused(opts: { paused: boolean }): Promise<void>;
  setScreenDim(opts: { dim: boolean }): Promise<void>;
  wakeScreen(): Promise<void>;
  consumePendingAssist(): Promise<{ assist: boolean }>;
  addListener(event: 'wakeword', fn: (data: { keyword?: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'wakewordTest', fn: (data: { sessionId?: string; status?: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'soundActivity', fn: (data: { level?: number }) => void): Promise<PluginListenerHandle>;
}

/** native part: android/app/src/main/java/io/github/indigodev/homewally/WakeWordPlugin.java */
const WakeWord = registerPlugin<WakeWordPlugin>('WakeWord');

export async function startWakeWord(opts: WakeWordOptions): Promise<WakeWordStartResult> {
  if (!capabilities.wakeWord) return { ok: false, code: 'UNSUPPORTED' };
  try {
    await WakeWord.start(opts);
    return { ok: true };
  } catch (err) {
    const e = err as { code?: string; message?: string };
    const code = e?.code === 'PERMISSION_DENIED' ? 'PERMISSION_DENIED' : 'START_FAILED';
    return { ok: false, code, message: e?.message };
  }
}

export async function stopWakeWord(): Promise<void> {
  if (!capabilities.wakeWord) return;
  try {
    await WakeWord.stop();
  } catch {
    // ignore teardown errors
  }
}

export function setWakeWordPaused(paused: boolean): void {
  if (!capabilities.wakeWord) return;
  WakeWord.setPaused({ paused }).catch(() => {});
}

export function setScreenDim(dim: boolean): void {
  if (!capabilities.wakeWord) return;
  WakeWord.setScreenDim({ dim }).catch(() => {});
}

export function wakeScreen(): void {
  if (!capabilities.wakeWord) return;
  WakeWord.wakeScreen().catch(() => {});
}

export function onWakeWord(fn: (keyword: string) => void): () => void {
  if (!capabilities.wakeWord) return () => {};
  const handle = WakeWord.addListener('wakeword', (data) => fn(data?.keyword ?? ''));
  return () => void handle.then((h) => h.remove());
}

export type WakeWordTestStatus = 'ready' | 'detected' | 'failed';

export async function onWakeWordTest(sessionId: string, fn: (status: WakeWordTestStatus) => void): Promise<() => void> {
  if (!capabilities.wakeWord) throw new Error('Wake word test is only available on Android');
  const handle = await WakeWord.addListener('wakewordTest', (data) => {
    if (data?.sessionId !== sessionId) return;
    const status = data.status;
    if (status === 'ready' || status === 'detected' || status === 'failed') fn(status);
  });
  return () => void handle.remove().catch(() => {});
}

export function onSoundActivity(fn: (level: number) => void): () => void {
  if (!capabilities.wakeWord) return () => {};
  const handle = WakeWord.addListener('soundActivity', (data) => fn(data?.level ?? 0));
  return () => void handle.then((h) => h.remove());
}

/** Returns true once when HomeWally was cold-started via Android's Digital Assistant gesture (ACTION_ASSIST). */
export async function consumePendingAssist(): Promise<boolean> {
  if (!capabilities.wakeWord) return false;
  try {
    return (await WakeWord.consumePendingAssist()).assist === true;
  } catch {
    return false;
  }
}

/** Fired when Android's Digital Assistant trigger (power hold / corner swipe) invokes HomeWally while running. */
export function onAndroidAssist(fn: () => void): () => void {
  if (!capabilities.wakeWord || typeof window === 'undefined') return () => {};
  window.addEventListener('homewallyassist', fn);
  return () => window.removeEventListener('homewallyassist', fn);
}
