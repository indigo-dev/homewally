import { monthlyQuota, checkAndroid } from '../services/weather/guard.mjs';
import { it, expect, vi } from 'vitest';
import { Readable } from 'node:stream';
import { weatherServer } from '../services/weather/server.mjs';
function start(request, key = 'test-only', authorized = async () => true, take = async () => true) {
  const server = weatherServer({ request, key, authorized, take });
  return (body, token) =>
    new Promise((resolve) => {
      const req = Object.assign(Readable.from([JSON.stringify(body)]), {
        url: '/weather',
        method: 'POST',
        headers: { 'x-firebase-appcheck': token, 'content-type': 'application/json' },
      });
      let init;
      server.emit('request', req, {
        writeHead(status, headers) {
          init = { status, headers };
        },
        end(value) {
          resolve(new Response(value, init));
        },
      });
    });
}
const loc = { action: 'forecast', lat: 51.12345, lon: 7.23456 };
it('pins the upstream, rounds coordinates and requests one three-day forecast without extras', async () => {
  const request = vi.fn(async () =>
    Response.json({ current: { temp_c: 5 }, forecast: { forecastday: [1, 2, 3, 4] }, location: { name: 'private' } }),
  );
  const post = start(request);
  for (const body of [{ ...loc, lat: 92 }, { ...loc, lon: null }, { action: 'query' }, { action: 'search', query: 'a' }])
    expect((await post(body)).status).toBe(400);
  const response = await post({ ...loc, url: 'https://example.com', days: 14 });
  expect(await response.json()).toEqual({ current: { temp_c: 5 }, days: [1, 2, 3] });
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(request).toHaveBeenCalledTimes(1);
  const [url] = request.mock.calls[0];
  expect(url.origin + url.pathname).toBe('https://api.weatherapi.com/v1/forecast.json');
  expect(Object.fromEntries(url.searchParams)).toEqual({ key: 'test-only', days: '3', q: '51.12,7.23', aqi: 'no', alerts: 'no' });
});
it('suppresses upstream errors and backs off after quota exhaustion', async () => {
  const request = vi.fn(async () => Response.json({ error: { code: 2007, message: 'test-only' } }, { status: 403 }));
  const post = start(request);
  const res = await post(loc);
  expect(res.status).toBe(429);
  expect(await res.text()).toBe('');
  expect((await post(loc)).status).toBe(429);
  expect(request).toHaveBeenCalledTimes(1);
});
it('fails closed without credentials', async () => {
  const post = start(vi.fn(), '');
  expect((await post(loc)).status).toBe(503);
});
it('limits search output to place fields', async () => {
  const post = start(async () => Response.json([{ name: 'Bern', country: 'CH', lat: 47, lon: 7, id: 45 }]));
  expect(await (await post({ action: 'search', query: 'Bern' })).json()).toEqual([{ name: 'Bern', region: 'CH', lat: 47, lon: 7 }]);
});

it('denies missing, forged and unrelated app tokens before consuming quota', async () => {
  const take = vi.fn(async () => true),
    request = vi.fn();
  const verifyToken = vi.fn(async (token) => {
    if (token === 'forged') throw Error('invalid');
    return { appId: token };
  });
  const post = start(request, 'test-only', checkAndroid({ verifyToken }, 'homewally'), take);
  for (const value of [undefined, 'forged', 'other-app']) expect((await post(loc, value)).status).toBe(403);
  expect(take).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  take.mockResolvedValueOnce(false);
  expect((await post(loc, 'homewally')).status).toBe(429);
  take.mockRejectedValueOnce(Error('quota store unavailable'));
  expect((await post(loc, 'homewally')).status).toBe(503);
  expect(request).not.toHaveBeenCalled();
});
it('enforces a shared quota across concurrent calls and restarts, resets at UTC month boundary', async () => {
  const store = new Map();
  const bucket = {
    file: (key) => ({
      async getMetadata() {
        if (!store.has(key)) throw Object.assign(Error(), { code: 404 });
        return [store.get(key)];
      },
      async save(_, options) {
        const generation = store.get(key)?.generation ?? 0;
        if (options.preconditionOpts.ifGenerationMatch !== generation) throw Error('conflict');
        store.set(key, { generation: generation + 1, ...options.metadata });
      },
    }),
  };
  let now = Date.parse('2026-12-31T23:59:59Z');
  const create = () => monthlyQuota(bucket, () => now, 23);
  const first = create();
  expect((await Promise.all(Array.from({ length: 20 }, () => first()))).every(Boolean)).toBe(true);
  const restarted = create();
  expect(await restarted()).toBe(true);
  expect(await first()).toBe(false);
  expect(await restarted()).toBe(true);
  expect(await restarted()).toBe(true);
  expect(await restarted()).toBe(false);
  now += 1000;
  expect(await first()).toBe(true);
  expect(store.size).toBe(2);
});
