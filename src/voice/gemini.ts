import { buildPrompt, COMMAND_SCHEMA, parseCommand, type Command, type VoiceContext } from './command';
import { PROVIDER_LABEL, safeFetch, VoiceError, type ModelInfo, type ProviderConfig, type VoiceInput } from './transport';
import { t } from '../i18n';

/*
 * Gemini adapter: one request with the recording (or text), the app context
 * and a response schema – the answer is the structured command. Called straight from the browser
 * with the family's own API key.
 */

const BASE = 'https://generativelanguage.googleapis.com/v1beta/';
const PROVIDER = PROVIDER_LABEL.gemini;

export { VoiceError, type ModelInfo, type VoiceInput };

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

/** Thinking costs time and output tokens and does not help with these short requests. */
export function thinkingConfig(model: string): Record<string, unknown> | undefined {
  if (/2\.5-flash/.test(model)) return { thinkingBudget: 0 };
  // "minimal" = near-off; Flash-Lite, 3.6 Flash and 3 Flash know it, 3.8 Flash and Gemini 4 start at "low"
  if (/flash-lite|gemini-3\.6-flash|gemini-3-flash/.test(model)) return { thinkingLevel: 'minimal' };
  if (/gemini-[3-9]/.test(model)) return { thinkingLevel: 'low' };
  return undefined;
}

async function errorOf(res: Response): Promise<VoiceError> {
  let message = '';
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } };
    message = body.error?.message ?? '';
  } catch {
    /* no JSON body */
  }
  if (res.status === 400 && /api key/i.test(message)) return new VoiceError(t('voice.errors.badKey'), true);
  if (res.status === 403) return new VoiceError(t('voice.errors.noAccess', { provider: PROVIDER }), true);
  if (res.status === 404) return new VoiceError(t('voice.errors.noModel', { provider: PROVIDER }), true);
  if (res.status === 429) return new VoiceError(t('voice.errors.limit'));
  if (res.status >= 500) return new VoiceError(t('voice.errors.down', { provider: PROVIDER }));
  return new VoiceError(message || t('voice.errors.error', { provider: PROVIDER, status: res.status }));
}

/**
 * Understands one request via Google Gemini. If the chosen model is gone (404), it tries
 * `fallbackModel` once; `model` in the result says which one answered, so the caller can remember it.
 */
export async function understandGemini(
  input: VoiceInput | VoiceInput[],
  ctx: VoiceContext,
  cfg: Pick<ProviderConfig, 'apiKey' | 'model' | 'fallbackModel'>,
  signal?: AbortSignal,
): Promise<{ cmd: Command; model: string }> {
  if (!cfg.apiKey) throw new VoiceError(t('voice.errors.noKey'), true);
  // several parts: a follow-up ("für wen?") is sent together with the first request
  const parts = (Array.isArray(input) ? input : [input]).map((p) =>
    p.kind === 'audio' ? { inlineData: { mimeType: p.mime, data: p.base64 } } : { text: p.text },
  );
  const request = (model: string, thinking: boolean) => ({
    systemInstruction: { parts: [{ text: buildPrompt(ctx) }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: COMMAND_SCHEMA,
      ...(thinking && thinkingConfig(model) ? { thinkingConfig: thinkingConfig(model) } : {}),
    },
  });
  const send = (model: string, thinking: boolean) =>
    safeFetch(
      `${BASE}models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify(request(model, thinking)),
        signal,
      },
      'gemini',
    );
  const attempt = async (model: string) => {
    let res = await send(model, true);
    // a model that does not know the thinking setting: try once without
    if (res.status === 400 && thinkingConfig(model)) {
      const err = await errorOf(res.clone());
      if (/think/i.test(err.message)) res = await send(model, false);
    }
    return res;
  };

  let model = cfg.model;
  let res = await attempt(model);
  if (res.status === 404 && cfg.fallbackModel && cfg.fallbackModel !== model) {
    model = cfg.fallbackModel;
    res = await attempt(model);
  }
  if (!res.ok) throw await errorOf(res);

  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) {
    throw new VoiceError(
      body.promptFeedback?.blockReason
        ? t('voice.errors.refused', { provider: PROVIDER })
        : t('voice.errors.noAnswer', { provider: PROVIDER }),
    );
  }
  try {
    return { cmd: parseCommand(JSON.parse(text)), model };
  } catch {
    throw new VoiceError(t('voice.errors.garbled', { provider: PROVIDER }));
  }
}

/** Models of this Gemini key that can generate content – also checks the key. */
export async function listGeminiModels(apiKey: string): Promise<ModelInfo[]> {
  const res = await safeFetch(`${BASE}models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } }, 'gemini');
  if (!res.ok) throw await errorOf(res);
  const body = (await res.json()) as {
    models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[];
  };
  return (body.models ?? [])
    .filter(
      (m) =>
        m.supportedGenerationMethods?.includes('generateContent') &&
        /gemini/i.test(m.name) &&
        !/tts|image|embedding|live|translate|native-audio|computer-use|robotics/i.test(m.name),
    )
    .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName ?? m.name }));
}

export const understand = understandGemini;
export const listModels = listGeminiModels;
