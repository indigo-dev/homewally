import type { VoiceProviderId } from './settings';
export const liveModels = { gemini: 'gemini-4-live', openai: 'gpt-realtime-2.1' } as const;
export interface LiveConfig {
  provider: VoiceProviderId;
  key: string;
  instructions: string;
  languageCode: string;
  voiceName: string;
  speak: boolean;
  signal: AbortSignal;
  ready: (microphone: boolean) => void;
  activity: () => void;
  speaking?: (active: boolean) => void;
  userInput: () => void;
  transcript: (text: string, newTurn: boolean) => void;
  error: (message: string) => void;
  run: (name: string, args: Record<string, unknown>) => unknown;
}
export interface LiveResources {
  stream?: MediaStream;
  onClose: (callback: () => void) => void;
  call: (id: string, name: string, args: Record<string, unknown>) => Promise<unknown>;
  fail: () => void;
}
