import { capabilities } from '../native/platform';
import { nativeGetText } from '../native/http';
import { t } from '../i18n';

/** Loading ICS links, for every Wapp that reads one (calendar, waste, timetable, study). */

/** ICS files are kept in memory this long when only the visible range changes */
export const TEXT_TTL_MS = 5 * 60_000;

const textCache = new Map<string, { text: string; at: number }>();

const requests = new Map<string, { force: boolean; request: Promise<string> }>();

export function normalizeIcsUrl(url: string): string {
  return url.trim().replace(/^webcals?:\/\//i, 'https://');
}

/** The Cloudflare worker that fetches the calendars, with its optional access key. */
export interface Proxy {
  url: string;
  key: string;
}

export const proxyOf = (s: { proxyUrl: string; proxyKey: string }): Proxy => ({ url: s.proxyUrl, key: s.proxyKey });

const proxyBase = (proxy: Proxy) => proxy.url.trim().replace(/\/+$/, '');

/**
 * Loads an ICS link through the Cloudflare worker (calendar providers don't allow direct browser access).
 * The secret link goes in the request body, so it does not end up in the worker's URL logs.
 * `force` also makes the worker skip its edge cache.
 */
export async function fetchIcs(proxy: Proxy, url: string, force = false): Promise<string> {
  const target = normalizeIcsUrl(url);
  const source = JSON.stringify(capabilities.nativeHttp ? [target] : [proxyBase(proxy), proxy.key.trim(), target]);
  const hit = textCache.get(source);
  if (!force && hit && Date.now() - hit.at < TEXT_TTL_MS) return hit.text;
  const pending = requests.get(source);
  if (pending && (!force || pending.force)) return pending.request;
  const request = loadIcs(proxy, target, force)
    .then((text) => {
      if (requests.get(source)?.request === request) textCache.set(source, { text, at: Date.now() });
      return text;
    })
    .finally(() => {
      if (requests.get(source)?.request === request) requests.delete(source);
    });
  requests.set(source, { force, request });
  return request;
}

async function loadIcs(proxy: Proxy, target: string, force: boolean): Promise<string> {
  // the host may load the link itself: no worker needed, the secret link stays on the device
  if (capabilities.nativeHttp) {
    let res: { status: number; text: string };
    try {
      res = await nativeGetText(target);
    } catch {
      throw new Error(t('events.unreachable'));
    }
    if (res.status < 200 || res.status >= 300) throw new Error(t('events.serverError', { status: res.status }));
    if (!res.text.trimStart().startsWith('BEGIN:VCALENDAR')) throw new Error(t('events.notCalendar'));
    return res.text;
  }
  const base = proxyBase(proxy);
  if (!base) throw new Error(t('events.noProxy'));
  const key = proxy.key.trim();
  let res: Response;
  try {
    // text/plain and no extra header (without a key) = a "simple" request without CORS preflight
    res = await fetch(`${base}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8', ...(key ? { 'X-Access-Key': key } : {}) },
      body: JSON.stringify({ url: target, fresh: force }),
      cache: 'no-store',
    });
  } catch {
    throw new Error(t('events.proxyUnreachable'));
  }
  const text = await res.text();
  if (!res.ok) throw new Error(proxyError(text, res.status));
  if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) throw new Error(t('events.notCalendar'));
  return text;
}

/** the proxy's error codes (see worker/worker.js) in the app's language */
const PROXY_ERRORS = [
  'method_not_allowed',
  'bad_request',
  'key_invalid',
  'missing_url',
  'invalid_link',
  'https_only',
  'host_not_allowed',
  'redirect_not_allowed',
  'too_many_redirects',
  'unreachable',
  'upstream_error',
  'too_large',
  'not_calendar',
] as const;

export function proxyError(body: string, status: number): string {
  let err: { error?: string; detail?: string } | null = null;
  try {
    err = JSON.parse(body);
  } catch {
    /* not an answer of the proxy */
  }
  const code = PROXY_ERRORS.find((c) => c === err?.error);
  return code ? t(`events.proxyErrors.${code}`, { detail: err?.detail ?? '' }) : t('events.error', { status });
}

export type ProxyCheck = { ok: true; text: string } | { ok: false; text: string };

/** For the settings: is the worker reachable, is it up to date and does the access key fit? */
export async function checkProxy(proxy: Proxy): Promise<ProxyCheck> {
  const base = proxyBase(proxy);
  const key = proxy.key.trim();
  let res: Response;
  try {
    res = await fetch(`${base}/`, { cache: 'no-store', headers: key ? { 'X-Access-Key': key } : {} });
  } catch {
    return {
      ok: false,
      text: key ? t('events.unreachableKey') : t('events.unreachableNoKey'),
    };
  }
  const text = await res.text();
  let info: { service?: string; keyRequired?: boolean; keyOk?: boolean } | null = null;
  try {
    info = JSON.parse(text);
  } catch {
    /* not the proxy */
  }
  if (info?.service === 'homewally-ics-proxy') {
    if (info.keyRequired && !info.keyOk) return { ok: false, text: key ? t('events.wrongKey') : t('events.keyRequired') };
    return { ok: true, text: info.keyRequired ? t('events.proxyOkKey') : t('events.proxyOk') };
  }
  return { ok: false, text: t('events.unexpected', { status: res.status }) };
}
