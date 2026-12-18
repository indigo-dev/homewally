/**
 * Native bridge contract for the packaged Windows WebView2 host (`windows/HomeWally.Windows`).
 * A regular desktop browser on Windows stays `platform === 'web'` and never exposes this bridge.
 */

export interface WindowsHostHttpRequest {
  method: 'GET' | 'POST';
  url: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface WindowsHostHttpResponse {
  status: number;
  text: string;
}

export interface WindowsHostBridge {
  readonly version: number;
  httpRequest(requestJson: string): Promise<string>;
  saveTextFile(fileName: string, content: string, mimeType: string): Promise<boolean>;
}

declare global {
  interface Window {
    HomeWallyWindows?: WindowsHostBridge;
  }
}

export function getWindowsBridge(): WindowsHostBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.HomeWallyWindows;
  if (
    !bridge ||
    typeof bridge !== 'object' ||
    bridge.version !== 1 ||
    typeof bridge.httpRequest !== 'function' ||
    typeof bridge.saveTextFile !== 'function'
  ) {
    return null;
  }
  return bridge;
}

export function hasWindowsBridge(): boolean {
  return getWindowsBridge() !== null;
}

/** Validates HTTPS-only targets before passing requests across the WebView2 bridge. */
export function assertHttpsUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') throw new Error('Windows native HTTP allows HTTPS URLs only');
  return parsed;
}

export async function windowsNativeRequest(
  method: 'get' | 'post',
  options: { url: string; headers: Record<string, string>; responseType: 'json' | 'text'; data?: Record<string, unknown> },
): Promise<{ status: number; data: unknown }> {
  const bridge = getWindowsBridge();
  if (!bridge) throw new Error('Windows native HTTP unavailable');
  assertHttpsUrl(options.url);
  const payload: WindowsHostHttpRequest = {
    method: method === 'post' ? 'POST' : 'GET',
    url: options.url,
    headers: options.headers,
    ...(options.data !== undefined ? { body: JSON.stringify(options.data) } : {}),
    timeoutMs: 20000,
  };
  const raw = await bridge.httpRequest(JSON.stringify(payload));
  const parsed = JSON.parse(raw) as WindowsHostHttpResponse;
  if (typeof parsed?.status !== 'number' || typeof parsed.text !== 'string') {
    throw new Error('Invalid Windows native HTTP response');
  }
  const data = options.responseType === 'json' ? JSON.parse(parsed.text) : parsed.text;
  return { status: parsed.status, data };
}

export async function windowsSaveTextFile(fileName: string, content: string, mimeType: string): Promise<boolean> {
  const bridge = getWindowsBridge();
  if (!bridge) return false;
  return Boolean(await bridge.saveTextFile(fileName, content, mimeType));
}
