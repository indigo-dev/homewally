import { isLanguageSetting, type LanguageSetting } from '../i18n';
import { isRecord, persisted, usePersisted } from '../lib/persisted';

export type VoiceProviderId = 'gemini' | 'openai';

export const liveVoices: Record<VoiceProviderId, readonly string[]> = {
  gemini: ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede'],
  openai: ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'],
};
export const isLiveVoice = (provider: VoiceProviderId, name: unknown): name is string =>
  typeof name === 'string' && (name === '' || liveVoices[provider].includes(name));

/**
 * Voice control settings. Kept per device and outside the app configuration on purpose,
 * so API keys never end up in an exported backup file.
 */
export interface VoiceSettings {
  /** master toggle: enables voice control UI, wake word and assistant triggers (per device) */
  enabled: boolean;
  /** active AI provider ('gemini' or 'openai') */
  provider: VoiceProviderId;
  /** Gemini API key from Google AI Studio; empty = not configured */
  apiKey: string;
  /** OpenAI API key from platform.openai.com; empty = not configured */
  openaiApiKey: string;
  /** read answers aloud */
  speak: boolean;
  conversationLanguage: LanguageSetting;
  geminiVoice: string;
  openaiVoice: string;
  /** preferred TTS voice name (empty = automatic best voice for the active language) */
  ttsVoice: string;
  /** Android-only: offline "OK Wally" wake-word listener (off by default) */
  wakeWord: boolean;
}

export const isVoiceProvider = (v: unknown): v is VoiceProviderId => v === 'gemini' || v === 'openai';

export const activeApiKey = (v: Pick<VoiceSettings, 'provider' | 'apiKey' | 'openaiApiKey'>): string =>
  v.provider === 'openai' ? v.openaiApiKey : v.apiKey;

export const isVoiceConfigured = (v: Pick<VoiceSettings, 'provider' | 'apiKey' | 'openaiApiKey'> & { enabled?: boolean }): boolean =>
  v.enabled !== false && Boolean(activeApiKey(v));

const voiceStore = persisted<VoiceSettings>('fc.voice', (raw) => {
  const v = isRecord(raw) ? raw : {};
  const apiKey = typeof v.apiKey === 'string' ? v.apiKey.trim() : '';
  const openaiApiKey = typeof v.openaiApiKey === 'string' ? v.openaiApiKey.trim() : '';
  return {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : Boolean(apiKey || openaiApiKey),
    provider: isVoiceProvider(v.provider) ? v.provider : 'gemini',
    apiKey,
    openaiApiKey,
    conversationLanguage: isLanguageSetting(v.conversationLanguage) ? v.conversationLanguage : 'auto',
    geminiVoice: isLiveVoice('gemini', v.geminiVoice) ? v.geminiVoice : '',
    openaiVoice: isLiveVoice('openai', v.openaiVoice) ? v.openaiVoice : '',
    speak: typeof v.speak === 'boolean' ? v.speak : true,
    ttsVoice: typeof v.ttsVoice === 'string' ? v.ttsVoice.trim() : '',
    wakeWord: typeof v.wakeWord === 'boolean' ? v.wakeWord : false,
  };
});

export const getVoiceSettings = () => voiceStore.get();
export const updateVoiceSettings = (patch: Partial<VoiceSettings>) => voiceStore.set((s) => ({ ...s, ...patch }));
export const useVoiceSettings = () => usePersisted(voiceStore);
