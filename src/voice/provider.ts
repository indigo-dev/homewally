import type { Command, VoiceContext } from './command';
import { listGeminiModels, understandGemini } from './gemini';
import { listOpenAIModels, understandOpenAI } from './openai';
import type { VoiceProviderId } from './settings';
import { toStandardJsonSchema, VoiceError, type ModelInfo, type ProviderConfig, type VoiceInput } from './transport';

export { toStandardJsonSchema, VoiceError, type ModelInfo, type ProviderConfig, type VoiceInput };

/**
 * Unified entry point for all voice AI providers.
 * Both Gemini and OpenAI share `buildPrompt()`, `COMMAND_SCHEMA`, and `parseCommand()`.
 */
export async function understand(
  input: VoiceInput | VoiceInput[],
  ctx: VoiceContext,
  cfg: ProviderConfig,
  signal?: AbortSignal,
): Promise<{ cmd: Command; model: string }> {
  if (cfg.provider === 'openai') return understandOpenAI(input, ctx, cfg, signal);
  return understandGemini(input, ctx, cfg, signal);
}

/** Lists available models for the selected provider (and verifies the API key). */
export async function listModels(provider: VoiceProviderId, apiKey: string): Promise<ModelInfo[]> {
  if (provider === 'openai') return listOpenAIModels(apiKey);
  return listGeminiModels(apiKey);
}
