import { beforeEach, expect, it, vi } from 'vitest';
const request = vi.hoisted(() => vi.fn());
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ request }) }));
import { androidWeather } from './weatherAccess';
beforeEach(() => {
  request.mockReset();
});
it('passes only the weather payload to the native client', async () => {
  request.mockResolvedValue({ json: '[{"name":"Berlin"}]' });
  expect(await androidWeather({ action: 'search', query: 'Berlin' })).toEqual([{ name: 'Berlin' }]);
  expect(request).toHaveBeenCalledWith({ body: '{"action":"search","query":"Berlin"}' });
});
it('propagates rejected attestation and invalid payloads', async () => {
  request.mockRejectedValueOnce(Error('denied')).mockResolvedValueOnce({ json: 'x' });
  await expect(androidWeather({})).rejects.toThrow('denied');
  await expect(androidWeather({})).rejects.toThrow();
});
it('skips cancelled queries and discards late answers', async () => {
  const controller = new AbortController();
  request.mockImplementationOnce(async () => {
    controller.abort();
    return { json: '[]' };
  });
  await expect(androidWeather({}, controller.signal)).rejects.toThrow();
  await expect(androidWeather({}, controller.signal)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
