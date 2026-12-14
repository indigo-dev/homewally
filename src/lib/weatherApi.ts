import { platform } from '../native/platform';
import { androidWeather } from '../native/weatherAccess';
import type { Place, Hour, Day, Current, SearchHit } from './weather';
import { isRecord } from './persisted';

export const weatherEndpoint = import.meta.env.VITE_WEATHER_ENDPOINT?.trim();
export const hourlyWeather = Boolean(weatherEndpoint);
export const WEATHER_TTL = 3600000;

async function request(input: object, signal?: AbortSignal): Promise<unknown> {
  if (platform === 'android') {
    if (weatherEndpoint !== 'https://homewally-weather-nmutelcwaq-ey.a.run.app/weather') throw Error('Unexpected weather endpoint');
    return androidWeather(input, signal);
  }
  const url = new URL(weatherEndpoint);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
    throw Error('Weather endpoint');
  if (url.search || url.hash || url.username || url.password) throw Error('Weather endpoint');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, 12000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'error',
    });
    if (!response.ok) throw Error('Weather HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export async function searchWeatherApi(query: string, signal?: AbortSignal): Promise<SearchHit[]> {
  if (query.trim().length < 2) return [];
  const hits = await request({ action: 'search', query }, signal);
  if (!Array.isArray(hits)) throw Error('Invalid search');
  return hits.filter(
    (p): p is SearchHit =>
      isRecord(p) &&
      typeof p.name === 'string' &&
      (!p.region || typeof p.region === 'string') &&
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lon),
  );
}

export async function weatherApiForecast({ lat, lon }: Place) {
  return parseWeatherApi(await request({ action: 'forecast', lat: Number(lat.toFixed(2)), lon: Number(lon.toFixed(2)) }));
}

const codes: Record<number, number> = {
  1000: 0,
  1003: 2,
  1006: 3,
  1009: 3,
  1030: 45,
  1063: 80,
  1066: 85,
  1069: 77,
  1072: 56,
  1087: 95,
  1114: 73,
  1117: 75,
  1135: 45,
  1147: 48,
  1150: 51,
  1153: 53,
  1168: 56,
  1171: 57,
  1180: 80,
  1183: 61,
  1186: 80,
  1189: 63,
  1192: 81,
  1195: 65,
  1198: 66,
  1201: 67,
  1204: 77,
  1207: 77,
  1210: 85,
  1213: 71,
  1216: 85,
  1219: 73,
  1222: 86,
  1225: 75,
  1237: 77,
  1240: 80,
  1243: 81,
  1246: 82,
  1249: 77,
  1252: 77,
  1255: 85,
  1258: 86,
  1261: 77,
  1264: 77,
  1273: 95,
  1276: 95,
  1279: 95,
  1282: 95,
};
function object(v: unknown) {
  if (!isRecord(v)) throw Error('Invalid weather object');
  return v;
}
function number(v: unknown) {
  if (typeof v === 'string' && v.trim()) v = Number(v);
  if (typeof v !== 'number' || !Number.isFinite(v)) throw Error('Missing weather value');
  return v;
}
function time(v: unknown) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d [012]?\d:\d\d$/.test(v)) throw Error('Missing weather time');
  const [date, clock] = v.split(' ');
  const iso = date + 'T' + clock.padStart(5, '0');
  if (!Number.isFinite(Date.parse(iso))) throw Error('Invalid weather time');
  return iso;
}
function solar(date: string, v: unknown) {
  const m = typeof v === 'string' && /^(\d{1,2}):(\d\d) (AM|PM)$/i.exec(v);
  if (!m) return '';
  return date + 'T' + String((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)).padStart(2, '0') + ':' + m[2];
}
function code(r: Record<string, unknown>) {
  return codes[number(object(r.condition).code)] ?? -1;
}
function common(r: Record<string, unknown>) {
  return {
    temp: number(r.temp_c),
    feels: number(r.feelslike_c),
    code: code(r),
    isDay: number(r.is_day) === 1,
    wind: number(r.wind_kph),
    gusts: number(r.gust_kph),
    windDir: number(r.wind_degree),
    humidity: number(r.humidity),
    pressure: number(r.pressure_mb),
    cloud: number(r.cloud),
    visibility: number(r.vis_km) * 1000,
    uv: number(r.uv),
  };
}
export function parseWeatherApi(payload: unknown) {
  const result = object(payload),
    cur = object(result.current);
  if (!Array.isArray(result.days) || !result.days.length) throw Error('Missing forecast');
  const hours: Hour[] = [];
  const days: Day[] = result.days.slice(0, 3).map((value: unknown) => {
    const row = object(value),
      d = object(row.day),
      astro = object(row.astro),
      date = row.date;
    if (typeof date !== 'string' || !Array.isArray(row.hour) || !row.hour.length) throw Error('Missing forecast hours');
    const list: Hour[] = row.hour.map((v: unknown) => {
      const h = object(v),
        stamp = time(h.time);
      if (stamp.slice(0, 10) !== date) throw Error('Wrong forecast date');
      return {
        ...common(h),
        time: stamp,
        dewPoint: number(h.dewpoint_c),
        rainProb: Math.max(number(h.chance_of_rain), number(h.chance_of_snow)),
        rain: number(h.precip_mm),
        snow: number(h.snow_cm),
      };
    });
    hours.push(...list);
    const sunrise = solar(date, astro.sunrise),
      sunset = solar(date, astro.sunset);
    const strongest = list.reduce((a, b) => (a.wind > b.wind ? a : b));
    const feels = list.map((h) => h.feels);
    return {
      date,
      code: code(d),
      max: number(d.maxtemp_c),
      min: number(d.mintemp_c),
      rainProb: Math.max(number(d.daily_chance_of_rain), number(d.daily_chance_of_snow)),
      rainSum: number(d.totalprecip_mm),
      uvMax: Math.max(...list.map((h) => h.uv)),
      sunrise,
      sunset,
      feelsMax: Math.max(...feels),
      feelsMin: Math.min(...feels),
      sunshine: null,
      daylight: sunrise && sunset ? Math.max(0, (Date.parse(sunset + 'Z') - Date.parse(sunrise + 'Z')) / 1000) : 0,
      rainHours: list.filter((h) => h.rain > 0).length,
      snowSum: number(d.totalsnow_cm),
      windMax: number(d.maxwind_kph),
      gustsMax: Math.max(...list.map((h) => h.gusts)),
      windDir: strongest.windDir,
    };
  });
  const updated = time(cur.last_updated);
  const current: Current = {
    ...common(cur),
    time: updated,
    precipitation: number(cur.precip_mm),
    dewPoint:
      cur.dewpoint_c == null
        ? (hours.find((h) => h.time.slice(0, 13) === updated.slice(0, 13)) ?? hours[0]).dewPoint
        : number(cur.dewpoint_c),
  };
  return { current, days, hours, nowcast: null };
}
