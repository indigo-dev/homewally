import { useEffect, useState } from 'react';
import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import { isRecord } from './persisted';

export type NinaSeverity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';

export interface NinaAlert {
  id: string;
  title: string;
  provider: string;
  severity: NinaSeverity;
  startDate?: string;
  expiresDate?: string;
}

export interface NinaRegionPreset {
  ars: string;
  name: string;
}

/** Frequently used German 12-digit ARS region codes (Amtlicher Regionalschlüssel) for quick selection. */
export const NINA_REGION_PRESETS: readonly NinaRegionPreset[] = [
  { ars: '110000000000', name: 'Berlin' },
  { ars: '020000000000', name: 'Hamburg' },
  { ars: '091620000000', name: 'München' },
  { ars: '053150000000', name: 'Köln' },
  { ars: '064120000000', name: 'Frankfurt am Main' },
  { ars: '081110000000', name: 'Stuttgart' },
  { ars: '051110000000', name: 'Düsseldorf' },
  { ars: '147130000000', name: 'Leipzig' },
  { ars: '059130000000', name: 'Dortmund' },
  { ars: '040110000000', name: 'Bremen' },
  { ars: '146120000000', name: 'Dresden' },
  { ars: '032410000000', name: 'Region Hannover' },
  { ars: '095640000000', name: 'Nürnberg' },
];

const SEVERITIES = new Set<NinaSeverity>(['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown']);

/**
 * Normalizes a 5- to 12-digit German AGS/ARS code into the 12-digit ARS format required by
 * `https://warnung.bund.de/api31/dashboard/<ars>.json` (right-padded with trailing zeros).
 */
export function normalizeNinaArs(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 5 || digits.length > 12) return undefined;
  return digits.padEnd(12, '0');
}

export function parseNinaDashboardPayload(raw: unknown, lang: 'de' | 'en' = 'de'): NinaAlert[] {
  if (!Array.isArray(raw)) return [];
  const out: NinaAlert[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : '';
    if (!id || seen.has(id)) continue;
    const i18n = isRecord(item.i18nTitle) ? item.i18nTitle : {};
    const title =
      (typeof i18n[lang] === 'string' && (i18n[lang] as string).trim()) ||
      (typeof i18n.de === 'string' && i18n.de.trim()) ||
      (typeof i18n.en === 'string' && i18n.en.trim()) ||
      (typeof item.title === 'string' && item.title.trim()) ||
      '';
    if (!title) continue;
    const payload = isRecord(item.payload) ? item.payload : {};
    const data = isRecord(payload.data) ? payload.data : {};
    const rawSev = typeof data.severity === 'string' ? data.severity : typeof item.severity === 'string' ? item.severity : 'Unknown';
    const severity: NinaSeverity = SEVERITIES.has(rawSev as NinaSeverity) ? (rawSev as NinaSeverity) : 'Unknown';
    const provider =
      (typeof data.provider === 'string' && data.provider.trim()) || (typeof item.type === 'string' && item.type.trim()) || 'BBK';
    const startDate = typeof item.startDate === 'string' ? item.startDate : undefined;
    const expiresDate = typeof item.expiresDate === 'string' ? item.expiresDate : undefined;
    seen.add(id);
    out.push({ id, title, provider, severity, startDate, expiresDate });
  }
  const rank: Record<NinaSeverity, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

const CACHE_TTL_MS = 10 * 60_000;
const alertCache = new Map<string, { at: number; alerts: NinaAlert[] }>();
const pending = new Map<string, Promise<NinaAlert[]>>();
const failedRequests = new Set<string>();

/** Fetches live regional civil-protection alerts (NINA, KATWARN, BIWAPP, MOWAS) from the official German BBK API. */
export async function fetchNinaAlerts(ars: string, lang: 'de' | 'en' = 'de', force = false): Promise<NinaAlert[]> {
  const normalized = normalizeNinaArs(ars);
  if (!normalized) return [];
  const cacheKey = `${normalized}:${lang}`;
  const hit = alertCache.get(cacheKey);
  const request = pending.get(cacheKey);
  if (request) return request;
  if (!force && !failedRequests.has(cacheKey) && hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.alerts;
  const update = loadAlerts(normalized, lang);
  pending.set(cacheKey, update);
  try {
    const alerts = await update;
    alertCache.set(cacheKey, { at: Date.now(), alerts });
    failedRequests.delete(cacheKey);
    return alerts;
  } catch (error) {
    failedRequests.add(cacheKey);
    throw error;
  } finally {
    pending.delete(cacheKey);
  }
}

async function loadAlerts(normalized: string, lang: 'de' | 'en'): Promise<NinaAlert[]> {
  const url = `https://warnung.bund.de/api31/dashboard/${normalized}.json`;
  let data: unknown;
  if (capabilities.nativeHttp) {
    const res = await nativeRequest('get', {
      url,
      responseType: 'json',
      headers: { Accept: 'application/json' },
      connectTimeout: 10_000,
      readTimeout: 10_000,
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    data = res.data;
  } else {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000), cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  }

  if (!Array.isArray(data)) throw new Error('Invalid NINA dashboard response');
  const alerts = parseNinaDashboardPayload(data, lang);
  if (data.length > 0 && alerts.length === 0) throw new Error('Invalid NINA dashboard response');
  return alerts;
}

export function useNinaAlerts(enabled: boolean, ars: string | undefined, lang: 'de' | 'en') {
  const normalized = enabled ? normalizeNinaArs(ars) : undefined;
  const activeKey = normalized ? `${normalized}:${lang}` : '';
  const [state, setState] = useState<{ key: string; alerts: NinaAlert[]; failed: boolean; at?: number }>({
    key: '',
    alerts: [],
    failed: false,
  });

  useEffect(() => {
    if (!normalized) return;
    let cancelled = false;
    let timer: number;
    let busy = false;
    async function refresh(force: boolean) {
      if (!normalized || busy) return;
      busy = true;
      window.clearTimeout(timer);
      const cached = alertCache.get(activeKey);
      if (cached && Date.now() - cached.at >= CACHE_TTL_MS) setState({ key: activeKey, ...cached, failed: true });
      try {
        const alerts = await fetchNinaAlerts(normalized, lang, force);
        if (!cancelled) setState({ key: activeKey, alerts, at: alertCache.get(activeKey)?.at, failed: false });
      } catch {
        if (!cancelled) setState({ key: activeKey, alerts: cached?.alerts ?? [], at: cached?.at, failed: true });
      } finally {
        busy = false;
        if (!cancelled) {
          const age = Date.now() - (alertCache.get(activeKey)?.at ?? 0);
          timer = window.setTimeout(() => void refresh(true), Math.max(60000, CACHE_TTL_MS - age));
        }
      }
    }
    const resume = () => {
      if (!document.hidden) void refresh(true);
    };
    void refresh(false);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [activeKey, lang, normalized]);

  if (!activeKey || state.key !== activeKey)
    return { alerts: [] as NinaAlert[], loading: Boolean(activeKey), failed: enabled && !activeKey, at: undefined };
  return { alerts: state.alerts, loading: false, failed: state.failed, at: state.at };
}
