import { CapacitorHttp } from '@capacitor/core';
import { capabilities } from './platform';
import { hasWindowsBridge, windowsNativeRequest } from './windowsBridge';

interface RequestOptions {
  url: string;
  headers: Record<string, string>;
  responseType: 'json' | 'text';
  connectTimeout?: number;
  readTimeout?: number;
  data?: Record<string, unknown>;
}

interface CustomRequestOptions extends Omit<RequestOptions, 'data'> {
  data?: Record<string, unknown> | string;
}

/** Host transport only. Browser relay selection and service-specific errors stay with callers. */
export async function nativeRequest(method: 'get' | 'post', options: RequestOptions): Promise<{ status: number; data: unknown }> {
  if (capabilities.nativeHttp) {
    const { status, data } = await CapacitorHttp[method](options);
    return { status, data };
  }
  if (hasWindowsBridge()) {
    return windowsNativeRequest(method, options);
  }
  throw new Error('Native HTTP unavailable');
}

/** Arbitrary HTTP/WebDAV methods (PROPFIND, REPORT, PUT, DELETE) directly via CapacitorHttp on native hosts. */
export async function nativeCustomRequest(method: string, options: CustomRequestOptions): Promise<{ status: number; data: unknown }> {
  if (capabilities.nativeHttp) {
    const { status, data } = await CapacitorHttp.request({
      method: method.toUpperCase(),
      url: options.url,
      headers: options.headers,
      data: options.data,
      responseType: options.responseType,
      connectTimeout: options.connectTimeout ?? 12_000,
      readTimeout: options.readTimeout ?? 12_000,
    });
    return { status, data };
  }
  throw new Error('Native HTTP unavailable');
}

/**
 * Loads a URL as text directly from the device, past the browser's CORS rules.
 * Only in the app: on the website calendar links still need the Cloudflare worker.
 */
export async function nativeGetText(url: string): Promise<{ status: number; text: string }> {
  const res = await nativeRequest('get', { url, responseType: 'text', headers: { Accept: 'text/calendar, text/plain, */*' } });
  const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  return { status: res.status, text };
}
