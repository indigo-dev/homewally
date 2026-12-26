import { getLanguage } from '../i18n';
import type { WidgetSize } from '../lib/dashboard';

export const MINIAPP_PERMISSIONS = ['storage', 'family:read', 'calendar:read', 'voice', 'network'] as const;
export type MiniAppPermission = (typeof MINIAPP_PERMISSIONS)[number];

export type LocalizedText = string | { de?: string; en?: string; [lang: string]: string | undefined };

export interface MiniAppWidgetSpec {
  title?: LocalizedText;
  sizes: WidgetSize[];
}

export interface MiniAppVoiceCommandSpec {
  id: string;
  description?: LocalizedText;
  examples?: { de?: string[]; en?: string[] };
}

export interface MiniAppManifest {
  schemaVersion: 1;
  id: string;
  version: string;
  name: LocalizedText;
  description?: LocalizedText;
  icon: string;
  author?: string;
  entry: string;
  hasSettings?: boolean;
  permissions: MiniAppPermission[];
  allowedHosts: string[];
  widget?: MiniAppWidgetSpec;
  voiceCommands?: MiniAppVoiceCommandSpec[];
}

const VALID_ID = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const VALID_WIDGET_SIZES: readonly WidgetSize[] = ['s', 'm', 't', 'l'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Resolves a string or `{ de, en }` map using the active app language. */
export function pickLocalized(text: LocalizedText | undefined, fallback = '', lang = getLanguage()): string {
  if (typeof text === 'string') return text.trim() || fallback;
  if (!isObj(text)) return fallback;
  const direct = text[lang];
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const en = text.en;
  if (typeof en === 'string' && en.trim()) return en.trim();
  const de = text.de;
  if (typeof de === 'string' && de.trim()) return de.trim();
  for (const val of Object.values(text)) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return fallback;
}

function parseLocalizedText(raw: unknown): LocalizedText | undefined {
  if (typeof raw === 'string') {
    const s = raw.trim();
    return s ? s : undefined;
  }
  if (!isObj(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return Object.keys(out).length ? out : undefined;
}

/** Validates a relative file path inside a `.wma` archive (rejects traversal and absolute paths). */
export function sanitizeArchivePath(raw: string): string | null {
  const clean = raw.replace(/^\.\//, '').trim();
  if (!clean || clean.startsWith('/') || clean.includes('\\') || clean.includes('\0') || clean.includes(':')) return null;
  const parts = clean.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..')) return null;
  return parts.join('/');
}

function cleanAllowedHost(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let host = raw.trim().toLowerCase();
  if (!host || host === '*' || host === '*.*') return null;
  // strip accidental protocol or path if someone wrote an origin
  host = host.replace(/^https?:\/\//, '').split('/')[0] ?? '';
  if (!host || (host.includes('*') && !host.startsWith('*.'))) return null;
  // Reject TLD-level wildcards such as `*.com` — wildcard rules must include at least two domain labels.
  if (host.startsWith('*.') && !host.slice(2).includes('.')) return null;
  return /^[a-z0-9*.-]+(?::\d{1,5})?$/.test(host) ? host : null;
}

/** Parses and strictly validates a Mini-App `manifest.json`. Throws descriptive Errors when invalid. */
export function parseManifest(raw: unknown): MiniAppManifest {
  if (!isObj(raw)) throw new Error('manifest.json must be a JSON object.');
  if (raw.schemaVersion !== 1) throw new Error('Unsupported or missing manifest schemaVersion (expected 1).');

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!VALID_ID.test(id)) {
    throw new Error('Invalid manifest "id": must be 3-40 lowercase characters (a-z, 0-9, hyphen).');
  }

  const version = typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.0.0';
  const name = parseLocalizedText(raw.name);
  if (!name) throw new Error('Missing manifest "name".');

  const description = parseLocalizedText(raw.description);
  const icon = typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : '🧩';
  const author = typeof raw.author === 'string' && raw.author.trim() ? raw.author.trim() : undefined;

  const entryRaw = typeof raw.entry === 'string' ? raw.entry : 'app.html';
  const entry = sanitizeArchivePath(entryRaw);
  if (!entry || !entry.toLowerCase().endsWith('.html')) {
    throw new Error('Invalid manifest "entry": must be a relative .html file.');
  }
  const hasSettings = raw.hasSettings === true;

  const permsRaw = Array.isArray(raw.permissions) ? raw.permissions : [];
  const perms = new Set<MiniAppPermission>(['storage']);
  for (const p of permsRaw) {
    if (typeof p === 'string' && (MINIAPP_PERMISSIONS as readonly string[]).includes(p)) {
      perms.add(p as MiniAppPermission);
    }
  }

  const hostsRaw = Array.isArray(raw.allowedHosts) ? raw.allowedHosts : [];
  const allowedHosts = perms.has('network') ? [...new Set(hostsRaw.map(cleanAllowedHost).filter((h): h is string => h !== null))] : [];

  let widget: MiniAppWidgetSpec | undefined;
  if (isObj(raw.widget)) {
    const rawSizes = Array.isArray(raw.widget.sizes) ? raw.widget.sizes : [];
    const sizes = [...new Set(rawSizes.filter((s): s is WidgetSize => VALID_WIDGET_SIZES.includes(s as WidgetSize)))];
    if (sizes.length > 0) {
      widget = {
        title: parseLocalizedText(raw.widget.title),
        sizes,
      };
    }
  }

  let voiceCommands: MiniAppVoiceCommandSpec[] | undefined;
  if (Array.isArray(raw.voiceCommands)) {
    const cmds: MiniAppVoiceCommandSpec[] = [];
    for (const item of raw.voiceCommands) {
      if (!isObj(item) || typeof item.id !== 'string' || !item.id.trim()) continue;
      const exObj = isObj(item.examples) ? item.examples : undefined;
      const deEx = Array.isArray(exObj?.de) ? exObj.de.filter((s): s is string => typeof s === 'string' && !!s.trim()) : undefined;
      const enEx = Array.isArray(exObj?.en) ? exObj.en.filter((s): s is string => typeof s === 'string' && !!s.trim()) : undefined;
      cmds.push({
        id: item.id.trim(),
        description: parseLocalizedText(item.description),
        examples:
          deEx?.length || enEx?.length ? { ...(deEx?.length ? { de: deEx } : {}), ...(enEx?.length ? { en: enEx } : {}) } : undefined,
      });
    }
    if (cmds.length > 0) voiceCommands = cmds;
  }

  return {
    schemaVersion: 1,
    id,
    version,
    name,
    ...(description ? { description } : {}),
    icon,
    ...(author ? { author } : {}),
    entry,
    ...(hasSettings ? { hasSettings: true } : {}),
    permissions: [...perms],
    allowedHosts,
    ...(widget ? { widget } : {}),
    ...(voiceCommands ? { voiceCommands } : {}),
  };
}

/** Checks whether a network URL is permitted by the Mini-App's declared `allowedHosts`. */
export function isAllowedMiniAppUrl(rawUrl: string, allowedHosts: readonly string[]): boolean {
  if (!allowedHosts.length) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  const hostPort = parsed.port ? `${host}:${parsed.port}` : host;

  return allowedHosts.some((rule) => {
    const r = rule.toLowerCase();
    if (r.startsWith('*.')) {
      const base = r.slice(2);
      return host === base || host.endsWith(`.${base}`);
    }
    return r.includes(':') ? hostPort === r : host === r;
  });
}
