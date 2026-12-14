import { CapacitorHttp } from '@capacitor/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { transitRequest } from './transitous';

vi.mock('../native/platform', () => ({ capabilities: { nativeHttp: true } }));
vi.mock('@capacitor/core', () => ({ CapacitorHttp: { get: vi.fn() } }));

const get = vi.mocked(CapacitorHttp.get);
beforeEach(() => {
  get.mockReset();
});

describe('Transitous on Android', () => {
  it('identifies HomeWally and returns JSON for successful requests', async () => {
    const url = 'https://api.transitous.org/api/v1/geocode?text=Berlin&type=STOP';
    get.mockResolvedValue({ url, status: 200, data: [], headers: {} });
    await expect(transitRequest('v1/geocode', { text: 'Berlin', type: 'STOP' })).resolves.toEqual([]);
    expect(get).toHaveBeenCalledWith(
      expect.objectContaining({ url, headers: expect.objectContaining({ 'User-Agent': expect.stringContaining('HomeWally/') }) }),
    );
  });

  it('rejects API failures and skips cancelled searches', async () => {
    get.mockResolvedValue({ url: '', status: 503, data: {}, headers: {} });
    await expect(transitRequest('v1/geocode', { text: 'Berlin' })).rejects.toThrow('503');
    const controller = new AbortController();
    controller.abort();
    await expect(transitRequest('v1/geocode', { text: 'Berlin' }, controller.signal)).rejects.toThrow();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
