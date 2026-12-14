import { cloudGuard } from './guard.mjs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

function query(input) {
  if (!input || typeof input !== 'object') return;
  if (input.action === 'search' && typeof input.query === 'string') {
    const q = input.query.trim();
    if (q.length < 2 || q.length > 100 || /\p{Cc}/u.test(q) || /^(auto:|ip:|bulk$)/i.test(q)) return;
    return ['search', { q }];
  }
  const { lat, lon } = input;
  if (input.action === 'forecast' && Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180) {
    return ['forecast', { q: lat.toFixed(2) + ',' + lon.toFixed(2), days: '3', aqi: 'no', alerts: 'no' }];
  }
}

export function weatherServer({ key = process.env.WEATHERAPI_KEY, request = fetch, now = Date.now, authorized, take } = {}) {
  let reset = 0,
    count = 0,
    blockedUntil = 0;
  return createServer(async (req, res) => {
    const send = (status, body = '') => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': 'https://localhost',
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type, X-Firebase-AppCheck',
      });
      res.end(body);
    };
    if (req.url !== '/weather') return send(404);
    if (req.method === 'OPTIONS') return send(204);
    if (req.method !== 'POST') return send(405);
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415);
    if (!key || !authorized || !take) return send(503);
    if (!(await authorized(req.headers['x-firebase-appcheck']))) return send(403);
    let params;
    try {
      let body = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        body += part;
        if (body.length > 1024) return send(413);
      }
      params = query(JSON.parse(body));
    } catch {
      return send(400);
    }
    if (!params) return send(400);
    const time = now();
    if (time >= reset) {
      count = 0;
      reset = time + 60000;
    }
    if (time < blockedUntil || ++count > 60) return send(429);
    try {
      if (!(await take())) return send(429);
    } catch {
      return send(503);
    }
    const [action, values] = params;
    try {
      const url = new URL('https://api.weatherapi.com/v1/' + action + '.json');
      url.search = new URLSearchParams({ ...values, key }).toString();
      const response = await request(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
      const data = await response.json();
      if (data?.error?.code === 2007 || response.status === 429) {
        blockedUntil = time + 3600000;
        return send(429);
      }
      if (!response.ok || data?.error) return send(502);
      if (action === 'search') {
        if (!Array.isArray(data)) return send(502);
        return send(
          200,
          JSON.stringify(data.slice(0, 8).map(({ name, region, country, lat, lon }) => ({ name, region: region || country, lat, lon }))),
        );
      }
      if (!data.current || !data.forecast?.forecastday?.length) return send(502);
      return send(200, JSON.stringify({ current: data.current, days: data.forecast.forecastday.slice(0, 3) }));
    } catch {
      return send(502);
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  weatherServer(await cloudGuard()).listen(Number(process.env.PORT || 8080), '0.0.0.0');
