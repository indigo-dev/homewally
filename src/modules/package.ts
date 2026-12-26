import { parseManifest, sanitizeArchivePath, type MiniAppManifest } from './manifest';
import { buildSdkClientScript, buildThemeCss, type MiniAppThemeSnapshot } from './sdk';
import { readZip } from './zip';

export interface ParsedWappPackage {
  manifest: MiniAppManifest;
  files: Map<string, Uint8Array>;
  totalBytes: number;
}

const MIME_BY_EXT: Record<string, string> = {
  html: 'text/html',
  htm: 'text/html',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
};

function mimeFor(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function resolveRelativePath(baseDir: string, ref: string): string | null {
  if (/^(https?:|data:|blob:|mailto:|#)/i.test(ref)) return null;
  const cleanRef = ref.split('?')[0].split('#')[0];
  const combined = baseDir ? `${baseDir}/${cleanRef}` : cleanRef;
  const stack: string[] = [];
  for (const part of combined.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return sanitizeArchivePath(stack.join('/'));
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

/** Parses and validates a `.wapp` binary archive, ensuring `manifest.json` and entry HTML exist. */
export async function parseWappPackage(bytes: Uint8Array): Promise<ParsedWappPackage> {
  const files = await readZip(bytes);
  const manifestBytes = files.get('manifest.json');
  if (!manifestBytes) throw new Error('Missing "manifest.json" in .wapp archive.');

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(new TextDecoder().decode(manifestBytes));
  } catch {
    throw new Error('Invalid JSON in "manifest.json".');
  }
  const manifest = parseManifest(rawJson);

  if (!files.has(manifest.entry)) {
    throw new Error(`Missing entry file "${manifest.entry}" declared in manifest.json.`);
  }
  let totalBytes = 0;
  for (const buf of files.values()) totalBytes += buf.byteLength;
  return { manifest, files, totalBytes };
}

/**
 * Builds an isolated HTML document string for `<iframe sandbox="allow-scripts allow-forms" srcdoc=...>`.
 * Local relative `<link>`, `<script>`, and `<img>` assets inside the archive are bundled inline / as `data:` URIs,
 * while a strict CSP (`connect-src 'none'`) enforces that network traffic goes through `HomeWally.fetch()`.
 */
export function buildSrcDocHtml(
  manifest: MiniAppManifest,
  files: Map<string, Uint8Array>,
  channelId: string,
  theme: MiniAppThemeSnapshot,
): string {
  const entryBytes = files.get(manifest.entry);
  if (!entryBytes) return '<!doctype html><html><body>Missing entry</body></html>';

  const decoder = new TextDecoder();
  const baseDir = manifest.entry.includes('/') ? manifest.entry.slice(0, manifest.entry.lastIndexOf('/')) : '';
  let html = decoder.decode(entryBytes);

  // Inline local <link rel="stylesheet" href="...">
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi, (full, href: string) => {
    const resolved = resolveRelativePath(baseDir, href);
    const data = resolved ? files.get(resolved) : undefined;
    if (!data) return full;
    return `<style>\n${decoder.decode(data).replace(/<\/style/gi, '<\\/style')}\n</style>`;
  });

  // Inline local <script src="..."></script>
  html = html.replace(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (full, src: string) => {
    const resolved = resolveRelativePath(baseDir, src);
    const data = resolved ? files.get(resolved) : undefined;
    if (!data) return full;
    return `<script>\n${decoder.decode(data).replace(/<\/script/gi, '<\\/script')}\n</script>`;
  });

  // Convert local <img src="..."> attributes to data: URIs so opaque-origin sandbox works on WebKit & Android WebView
  html = html.replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'][^>]*>)/gi, (full, pre: string, src: string, post: string) => {
    const resolved = resolveRelativePath(baseDir, src);
    const data = resolved ? files.get(resolved) : undefined;
    if (!data) return full;
    return `${pre}data:${mimeFor(resolved!)};base64,${toBase64(data)}${post}`;
  });

  const sdkCode = buildSdkClientScript({
    channelId,
    manifest: {
      id: manifest.id,
      version: manifest.version,
      name: manifest.name,
      permissions: manifest.permissions,
      allowedHosts: manifest.allowedHosts,
    },
    theme,
  }).replace(/<\/script/gi, '<\\/script');

  const headInject = [
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none';">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1.0">`,
    `<style id="hw-theme-style">\n${buildThemeCss(theme)}\n</style>`,
    `<script>\n${sdkCode}\n</script>`,
  ].join('\n');

  // Strip HTML comments before locating <head> so a leading `<!-- <head> -->` cannot swallow the CSP meta tag.
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  if (/<head\b[^>]*>/i.test(withoutComments)) {
    html = withoutComments.replace(/<head\b[^>]*>/i, (m) => `${m}\n${headInject}`);
  } else {
    html = `<head>\n${headInject}\n</head>\n${withoutComments}`;
  }

  // Stamp root attributes matching HomeWally style & light/dark mode
  if (/<html\b/i.test(html)) {
    html = html.replace(/<html\b([^>]*)>/i, (_m, attrs: string) => {
      const cleaned = attrs
        .replace(/\bdata-style=["'][^"']*["']/gi, '')
        .replace(/\bdata-mode=["'][^"']*["']/gi, '')
        .replace(/\blang=["'][^"']*["']/gi, '')
        .trim();
      return `<html lang="${theme.language}" data-style="${theme.style}" data-mode="${theme.mode}"${cleaned ? ` ${cleaned}` : ''}>`;
    });
  }

  return html;
}
