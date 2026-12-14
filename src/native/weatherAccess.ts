import { registerPlugin } from '@capacitor/core';
const bridge = registerPlugin<{ request(input: { body: string }): Promise<{ json: string }> }>('WeatherAccess');
export async function androidWeather(input: object, signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const { json } = await bridge.request({ body: JSON.stringify(input) });
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return JSON.parse(json);
}
