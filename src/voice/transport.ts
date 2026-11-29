import { t } from '../i18n';
import type { VoiceProviderId } from './settings';

export type VoiceInput = { kind: 'audio'; mime: string; base64: string } | { kind: 'text'; text: string };

export interface ModelInfo {
  id: string;
  label: string;
}

export interface ProviderConfig {
  provider?: VoiceProviderId;
  apiKey: string;
  model: string;
  fallbackModel?: string;
}

export const PROVIDER_LABEL: Record<VoiceProviderId, string> = {
  gemini: 'Gemini',
  openai: 'OpenAI',
};

/** `settings`: the fix is in the voice settings (key, model) */
export class VoiceError extends Error {
  constructor(
    message: string,
    readonly settings = false,
  ) {
    super(message);
  }
}

/** Shared fetch wrapper mapping network / offline errors into localized VoiceErrors. */
export async function safeFetch(url: string, init: RequestInit, provider: VoiceProviderId): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    const name = PROVIDER_LABEL[provider];
    throw new VoiceError(navigator.onLine ? t('voice.errors.unreachable', { provider: name }) : t('voice.errors.offline'));
  }
}

/**
 * Converts HomeWally's uppercase OpenAPI-subset schema (`COMMAND_SCHEMA`) into standard
 * lowercase JSON Schema (for OpenAI `json_schema` and other standard providers), keeping
 * `src/voice/command.ts` as the single source of truth.
 */
export function toStandardJsonSchema(node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return {};
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) {
    if (k === 'type' && typeof v === 'string') {
      out.type = v.toLowerCase();
    } else if (k === 'properties' && v && typeof v === 'object' && !Array.isArray(v)) {
      const props: Record<string, unknown> = {};
      for (const [pk, pv] of Object.entries(v as Record<string, unknown>)) {
        props[pk] = toStandardJsonSchema(pv);
      }
      out.properties = props;
    } else if (k === 'items' && v && typeof v === 'object') {
      out.items = toStandardJsonSchema(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
