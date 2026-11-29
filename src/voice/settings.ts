import { isRecord, persisted, usePersisted } from '../lib/persisted';

export type VoiceProviderId = 'gemini' | 'openai';

/**
 * Voice control settings. Kept per device and outside the app configuration on purpose,
 * so API keys never end up in an exported backup file.
 */
export interface VoiceSettings {
  /** active AI provider ('gemini' or 'openai') */
  provider: VoiceProviderId;
  /** Gemini API key from Google AI Studio; empty = not configured */
  apiKey: string;
  /** OpenAI API key from platform.openai.com; empty = not configured */
  openaiApiKey: string;
  /** selected Gemini model */
  model: string;
  /** selected OpenAI chat model */
  openaiModel: string;
  /** read answers aloud */
  speak: boolean;
  /** preferred TTS voice name (empty = automatic best voice for the active language) */
  ttsVoice: string;
  /** Android-only: offline "OK Wally" wake-word listener (off by default) */
  wakeWord: boolean;
}

/** Google's recommendation for new projects (Nov 2026): fast, cheap, audio input, structured output. */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
/** Fast, affordable OpenAI chat model with strong German/English & JSON schema support. */
export const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';

/** older Gemini models that are retired or only open to existing users – replaced by the default */
const RETIRED_GEMINI = /^gemini-(1\.|2\.0-|2\.5-flash)/;

export const isVoiceProvider = (v: unknown): v is VoiceProviderId => v === 'gemini' || v === 'openai';

export const defaultModelFor = (provider: VoiceProviderId): string => (provider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_MODEL);

export const activeApiKey = (v: Pick<VoiceSettings, 'provider' | 'apiKey' | 'openaiApiKey'>): string =>
  v.provider === 'openai' ? v.openaiApiKey : v.apiKey;

export const activeModel = (v: Pick<VoiceSettings, 'provider' | 'model' | 'openaiModel'>): string =>
  v.provider === 'openai' ? v.openaiModel : v.model;

export const isVoiceConfigured = (v: Pick<VoiceSettings, 'provider' | 'apiKey' | 'openaiApiKey'>): boolean => Boolean(activeApiKey(v));

const voiceStore = persisted<VoiceSettings>('fc.voice', (raw) => {
  const v = isRecord(raw) ? raw : {};
  const geminiModel =
    typeof v.model === 'string' && v.model.trim() && !RETIRED_GEMINI.test(v.model.trim()) ? v.model.trim() : DEFAULT_MODEL;
  const openaiModel = typeof v.openaiModel === 'string' && v.openaiModel.trim() ? v.openaiModel.trim() : DEFAULT_OPENAI_MODEL;
  return {
    provider: isVoiceProvider(v.provider) ? v.provider : 'gemini',
    apiKey: typeof v.apiKey === 'string' ? v.apiKey.trim() : '',
    openaiApiKey: typeof v.openaiApiKey === 'string' ? v.openaiApiKey.trim() : '',
    model: geminiModel,
    openaiModel,
    speak: typeof v.speak === 'boolean' ? v.speak : true,
    ttsVoice: typeof v.ttsVoice === 'string' ? v.ttsVoice.trim() : '',
    wakeWord: typeof v.wakeWord === 'boolean' ? v.wakeWord : false,
  };
});

export const getVoiceSettings = () => voiceStore.get();
export const updateVoiceSettings = (patch: Partial<VoiceSettings>) => voiceStore.set((s) => ({ ...s, ...patch }));
export const useVoiceSettings = () => usePersisted(voiceStore);
