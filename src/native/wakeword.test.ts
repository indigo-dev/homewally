import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';

const SAMPLE_OPTS = {
  wakeWord: true,
  soundMonitor: false,
  soundThreshold: 0.045,
  keepCpuAwake: false,
  wakeOnSound: false,
};

describe('native wakeword bridge', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('acts as safe no-op in Web/PWA mode', async () => {
    const pluginMock = {
      start: vi.fn(),
      stop: vi.fn(),
      setPaused: vi.fn(),
      setScreenDim: vi.fn(),
      wakeScreen: vi.fn(),
      addListener: vi.fn(),
    };
    vi.doMock('@capacitor/core', () => ({
      registerPlugin: () => pluginMock,
    }));
    vi.doMock('./platform', () => ({ capabilities: { wakeWord: false } }));

    const mod = await import('./wakeword');

    expect(await mod.startWakeWord(SAMPLE_OPTS)).toEqual({ ok: false, code: 'UNSUPPORTED' });
    expect(await mod.consumePendingAssist()).toBe(false);
    await expect(mod.onWakeWordTest('test-1', vi.fn())).rejects.toThrow('Android');
    await mod.stopWakeWord();
    mod.setWakeWordPaused(true);
    mod.setScreenDim(true);
    mod.wakeScreen();
    const unsubWake = mod.onWakeWord(() => {});
    const unsubSound = mod.onSoundActivity(() => {});
    unsubWake();
    unsubSound();

    expect(pluginMock.start).not.toHaveBeenCalled();
    expect(pluginMock.stop).not.toHaveBeenCalled();
    expect(pluginMock.setPaused).not.toHaveBeenCalled();
    expect(pluginMock.setScreenDim).not.toHaveBeenCalled();
    expect(pluginMock.wakeScreen).not.toHaveBeenCalled();
    expect(pluginMock.addListener).not.toHaveBeenCalled();
  });

  it('routes local test events only to the matching session and removes the listener', async () => {
    const listeners = new Map<string, (data: Record<string, unknown>) => void>();
    const remove = vi.fn().mockResolvedValue(undefined);
    const start = vi.fn().mockResolvedValue(undefined);
    vi.doMock('@capacitor/core', () => ({
      registerPlugin: () => ({
        start,
        addListener: vi.fn().mockImplementation(async (event: string, fn: (data: Record<string, unknown>) => void) => {
          listeners.set(event, fn);
          return { remove };
        }),
      }),
    }));
    vi.doMock('./platform', () => ({ capabilities: { wakeWord: true } }));
    const mod = await import('./wakeword');
    const onStatus = vi.fn();
    const unsubscribe = await mod.onWakeWordTest('test-1', onStatus);
    const options = { ...SAMPLE_OPTS, testSessionId: 'test-1' };
    await expect(mod.startWakeWord(options)).resolves.toEqual({ ok: true });
    expect(start).toHaveBeenCalledWith(options);

    const emit = listeners.get('wakewordTest');
    emit?.({ sessionId: 'previous-test', status: 'detected' });
    emit?.({ sessionId: 'test-1', status: 'invalid' });
    emit?.({ status: 'ready' });
    emit?.({ sessionId: 'test-1', status: 'ready' });
    emit?.({ sessionId: 'test-1', status: 'detected' });
    emit?.({ sessionId: 'test-1', status: 'failed' });
    expect(onStatus.mock.calls).toEqual([['ready'], ['detected'], ['failed']]);
    unsubscribe();
    expect(remove).toHaveBeenCalledOnce();
  });

  it('forwards commands, maps permission/start errors, and manages listeners on Android', async () => {
    const listeners = new Map<string, (data: Record<string, unknown>) => void>();
    const removeSpy = vi.fn();
    const pluginMock = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
      setPaused: vi.fn().mockRejectedValue(new Error('transient')),
      setScreenDim: vi.fn().mockResolvedValue(undefined),
      wakeScreen: vi.fn().mockResolvedValue(undefined),
      consumePendingAssist: vi.fn().mockResolvedValueOnce({ assist: true }).mockResolvedValueOnce({ assist: false }),
      addListener: vi.fn().mockImplementation(async (event: string, fn: (data: Record<string, unknown>) => void) => {
        listeners.set(event, fn);
        return { remove: removeSpy };
      }),
    };
    vi.doMock('@capacitor/core', () => ({
      registerPlugin: () => pluginMock,
    }));
    vi.doMock('./platform', () => ({ capabilities: { wakeWord: true } }));

    const mod = await import('./wakeword');

    expect(await mod.startWakeWord(SAMPLE_OPTS)).toEqual({ ok: true });
    expect(pluginMock.start).toHaveBeenCalledWith(SAMPLE_OPTS);

    pluginMock.start.mockRejectedValueOnce({ code: 'PERMISSION_DENIED', message: 'denied' });
    expect(await mod.startWakeWord(SAMPLE_OPTS)).toEqual({ ok: false, code: 'PERMISSION_DENIED', message: 'denied' });

    pluginMock.start.mockRejectedValueOnce({ code: 'OTHER', message: 'boom' });
    expect(await mod.startWakeWord(SAMPLE_OPTS)).toEqual({ ok: false, code: 'START_FAILED', message: 'boom' });

    // fire-and-forget calls swallow native rejections cleanly
    expect(() => mod.setWakeWordPaused(true)).not.toThrow();
    mod.setScreenDim(true);
    mod.wakeScreen();
    await mod.stopWakeWord();
    expect(pluginMock.setScreenDim).toHaveBeenCalledWith({ dim: true });
    expect(pluginMock.wakeScreen).toHaveBeenCalled();
    expect(pluginMock.stop).toHaveBeenCalled();

    const onWake = vi.fn();
    const onSound = vi.fn();
    const offWake = mod.onWakeWord(onWake);
    const offSound = mod.onSoundActivity(onSound);

    listeners.get('wakeword')?.({ keyword: 'hey wally' });
    listeners.get('soundActivity')?.({ level: 0.12 });
    expect(onWake).toHaveBeenCalledWith('hey wally');
    expect(onSound).toHaveBeenCalledWith(0.12);

    expect(await mod.consumePendingAssist()).toBe(true);
    expect(await mod.consumePendingAssist()).toBe(false);
    const fakeWin = new EventTarget();
    vi.stubGlobal('window', fakeWin);
    try {
      const onAssist = vi.fn();
      const offAssist = mod.onAndroidAssist(onAssist);
      fakeWin.dispatchEvent(new Event('homewallyassist'));
      expect(onAssist).toHaveBeenCalledTimes(1);
      offAssist();
      fakeWin.dispatchEvent(new Event('homewallyassist'));
      expect(onAssist).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }

    offWake();
    offSound();
    await Promise.resolve();
    expect(removeSpy).toHaveBeenCalledTimes(2);
  });

  it('defaults voice.wakeWord to false and sanitizes corrupted storage values', async () => {
    const storage = fakeStorage();
    storage.setItem('fc.voice', JSON.stringify({ apiKey: '  KEY  ', wakeWord: 'yes' }));
    vi.stubGlobal('localStorage', storage);

    const { getVoiceSettings, updateVoiceSettings } = await import('../voice/settings');
    expect(getVoiceSettings()).toMatchObject({ apiKey: 'KEY', wakeWord: false });

    updateVoiceSettings({ wakeWord: true });
    expect(getVoiceSettings()).toMatchObject({ apiKey: 'KEY', wakeWord: true });
  });
});
