import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import { pickBestBrowserVoice } from './speech';

describe('speech voice selection & native bridge', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('ranks natural voices above robotic voices and honors preferred voice name', () => {
    const voices = [
      { name: 'eSpeak German', lang: 'de-DE', localService: true },
      { name: 'Microsoft Katja Online (Natural) - German', lang: 'de-DE', localService: false },
      { name: 'Anna', lang: 'de-AT', localService: true },
      { name: 'Google US English', lang: 'en-US', localService: false },
    ];

    // automatic prefers natural exact-locale voice over eSpeak / other region
    expect(pickBestBrowserVoice(voices, 'de-DE')?.name).toBe('Microsoft Katja Online (Natural) - German');
    // explicit preferred voice wins when present
    expect(pickBestBrowserVoice(voices, 'de-DE', 'Anna')?.name).toBe('Anna');
    // missing preferred voice falls back gracefully to best matching voice
    expect(pickBestBrowserVoice(voices, 'de-DE', 'nonexistent-voice')?.name).toBe('Microsoft Katja Online (Natural) - German');
    // English locale picks English voice
    expect(pickBestBrowserVoice(voices, 'en-US')?.name).toBe('Google US English');
  });

  it('forwards ttsVoice preference to Android SpeechPlugin and lists native voices', async () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const pluginMock = {
      speak: vi.fn().mockResolvedValue(undefined),
      getVoices: vi.fn().mockResolvedValue({
        voices: [{ name: 'de-de-x-deb-local', label: 'Deutsch · DEB (HD)', lang: 'de-DE', quality: 400, network: false }],
      }),
      stop: vi.fn().mockResolvedValue(undefined),
    };
    vi.doMock('@capacitor/core', () => ({
      registerPlugin: () => pluginMock,
    }));
    vi.doMock('./platform', () => ({ capabilities: { nativeSpeech: true } }));

    const { updateVoiceSettings } = await import('../voice/settings');
    updateVoiceSettings({ ttsVoice: 'de-de-x-deb-local' });

    const { listVoices, speak } = await import('./speech');
    const listed = await listVoices('de-DE');
    expect(listed).toHaveLength(1);
    expect(listed[0].name).toBe('de-de-x-deb-local');

    await speak('Hallo Welt');
    expect(pluginMock.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'Hallo Welt', voice: 'de-de-x-deb-local' }));
  });
});
