import { buildPrompt, COMMAND_SCHEMA, parseCommand, type Command, type VoiceContext } from './command';
import {
  PROVIDER_LABEL,
  safeFetch,
  toStandardJsonSchema,
  VoiceError,
  type ModelInfo,
  type ProviderConfig,
  type VoiceInput,
} from './transport';
import { getLanguage, t } from '../i18n';

/*
 * OpenAI adapter:
 *   1. Audio inputs are transcribed via /v1/audio/transcriptions (gpt-4o-mini-transcribe, fallback whisper-1).
 *   2. The text + shared HomeWally prompt + converted COMMAND_SCHEMA go to /v1/chat/completions.
 * Called straight from the browser / Android WebView with the family's own OpenAI API key.
 */

const BASE = 'https://api.openai.com/v1/';
const PROVIDER = PROVIDER_LABEL.openai;
const TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe';
const TRANSCRIBE_FALLBACK = 'whisper-1';

/** Reasoning / GPT-5 series models reject custom temperature=0 on Chat Completions. */
const NO_TEMPERATURE = /^(o[1-9]|gpt-5)/i;

const OPENAI_SCHEMA = toStandardJsonSchema(COMMAND_SCHEMA);

async function errorOf(res: Response): Promise<VoiceError> {
  let message = '';
  let code = '';
  try {
    const body = (await res.json()) as { error?: { message?: string; code?: string } };
    message = body.error?.message ?? '';
    code = body.error?.code ?? '';
  } catch {
    /* no JSON body */
  }
  if (res.status === 401 || code === 'invalid_api_key') return new VoiceError(t('voice.errors.badKey'), true);
  if (res.status === 403) return new VoiceError(t('voice.errors.noAccess', { provider: PROVIDER }), true);
  if (res.status === 404 || code === 'model_not_found') return new VoiceError(t('voice.errors.noModel', { provider: PROVIDER }), true);
  if (res.status === 429) return new VoiceError(t('voice.errors.limit'));
  if (res.status >= 500) return new VoiceError(t('voice.errors.down', { provider: PROVIDER }));
  return new VoiceError(message || t('voice.errors.error', { provider: PROVIDER, status: res.status }));
}

function base64ToBlob(base64: string, mime: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'audio/wav' });
}

function extForMime(mime: string): string {
  if (/wav/i.test(mime)) return 'wav';
  if (/mp4|m4a/i.test(mime)) return 'm4a';
  if (/ogg/i.test(mime)) return 'ogg';
  if (/mpeg|mp3/i.test(mime)) return 'mp3';
  return 'webm';
}

async function transcribeAudio(
  audio: Extract<VoiceInput, { kind: 'audio' }>,
  ctx: VoiceContext,
  apiKey: string,
  signal?: AbortSignal,
): Promise<string> {
  const blob = base64ToBlob(audio.base64, audio.mime);
  const fileName = `command.${extForMime(audio.mime)}`;
  const hint = ctx.members.length ? ctx.members.join(', ') : '';

  const send = (model: string) => {
    const form = new FormData();
    form.append('file', blob, fileName);
    form.append('model', model);
    form.append('language', getLanguage());
    if (hint) form.append('prompt', hint);
    return safeFetch(
      `${BASE}audio/transcriptions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal,
      },
      'openai',
    );
  };

  let res = await send(TRANSCRIBE_MODEL);
  if ((res.status === 404 || res.status === 400) && TRANSCRIBE_FALLBACK) {
    res = await send(TRANSCRIBE_FALLBACK);
  }
  if (!res.ok) throw await errorOf(res);
  const body = (await res.json()) as { text?: string };
  return (body.text ?? '').trim();
}

/** Understands one request via OpenAI (transcription if audio + Chat Completions structured JSON). */
export async function understandOpenAI(
  input: VoiceInput | VoiceInput[],
  ctx: VoiceContext,
  cfg: Pick<ProviderConfig, 'apiKey' | 'model' | 'fallbackModel'>,
  signal?: AbortSignal,
): Promise<{ cmd: Command; model: string }> {
  if (!cfg.apiKey) throw new VoiceError(t('voice.errors.noKey'), true);

  const items = Array.isArray(input) ? input : [input];
  const texts: string[] = [];
  const spokenParts: string[] = [];
  for (const part of items) {
    if (part.kind === 'audio') {
      const tr = await transcribeAudio(part, ctx, cfg.apiKey, signal);
      if (tr) {
        texts.push(tr);
        spokenParts.push(tr);
      }
    } else if (part.text.trim()) {
      texts.push(part.text.trim());
    }
  }
  if (!texts.length) {
    return { cmd: parseCommand({}), model: cfg.model };
  }

  const systemPrompt = `${buildPrompt(ctx)}\n\nRespond with a single JSON object matching the schema.`;
  const userMessage = texts.join('\n');

  const send = (model: string, useSchema: boolean, useTemp: boolean) => {
    const payload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      response_format: useSchema
        ? { type: 'json_schema', json_schema: { name: 'homewally_command', strict: false, schema: OPENAI_SCHEMA } }
        : { type: 'json_object' },
    };
    if (useTemp && !NO_TEMPERATURE.test(model)) payload.temperature = 0;
    return safeFetch(
      `${BASE}chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal,
      },
      'openai',
    );
  };

  const attempt = async (model: string) => {
    let useSchema = true;
    let useTemp = true;
    let res = await send(model, useSchema, useTemp);
    if (res.status === 400) {
      const err = await errorOf(res.clone());
      if (/temperature/i.test(err.message)) {
        useTemp = false;
        res = await send(model, useSchema, useTemp);
      }
      if (res.status === 400) {
        const err2 = await errorOf(res.clone());
        if (/json_schema|response_format/i.test(err2.message)) {
          useSchema = false;
          res = await send(model, useSchema, useTemp);
        }
      }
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
    choices?: { message?: { content?: string | null; refusal?: string | null } }[];
  };
  const msg = body.choices?.[0]?.message;
  if (msg?.refusal) throw new VoiceError(t('voice.errors.refused', { provider: PROVIDER }));
  const text = (msg?.content ?? '').trim();
  if (!text) throw new VoiceError(t('voice.errors.noAnswer', { provider: PROVIDER }));
  try {
    const cmd = parseCommand(JSON.parse(text));
    if (!cmd.transcript && spokenParts.length) {
      return { cmd: { ...cmd, transcript: spokenParts.join(' ') }, model };
    }
    return { cmd, model };
  } catch {
    throw new VoiceError(t('voice.errors.garbled', { provider: PROVIDER }));
  }
}

const CHAT_MODEL = /^(gpt-(4o|4\.1|5)|o[34]-mini)/i;
const EXCLUDE_MODEL = /(audio|realtime|transcribe|tts|image|search|codex|instruct|diarize|embedding|moderation|whisper|dall-e|sora)/i;

const MODEL_PRIORITY = ['gpt-4.1-mini', 'gpt-4o-mini', 'gpt-5-mini', 'gpt-5-nano', 'gpt-4.1-nano', 'gpt-4.1', 'gpt-4o', 'gpt-5'];

/** Chat-capable OpenAI models for this key – also validates the key. */
export async function listOpenAIModels(apiKey: string): Promise<ModelInfo[]> {
  const res = await safeFetch(`${BASE}models`, { headers: { Authorization: `Bearer ${apiKey}` } }, 'openai');
  if (!res.ok) throw await errorOf(res);
  const body = (await res.json()) as { data?: { id: string }[] };
  const ids = (body.data ?? [])
    .map((m) => m.id)
    .filter((id) => CHAT_MODEL.test(id) && !EXCLUDE_MODEL.test(id))
    .sort((a, b) => {
      const ia = MODEL_PRIORITY.indexOf(a);
      const ib = MODEL_PRIORITY.indexOf(b);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      return a.localeCompare(b);
    });
  return ids.map((id) => ({ id, label: id }));
}
