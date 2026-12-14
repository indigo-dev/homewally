import { expect, it, vi, afterEach } from 'vitest';
import { parseWeatherApi } from './weatherApi';
const fields = {
  temp_c: 6,
  feelslike_c: 4,
  condition: { code: 1183 },
  is_day: 1,
  wind_kph: 10,
  gust_kph: 16,
  wind_degree: 180,
  humidity: 77,
  pressure_mb: 1011,
  cloud: 70,
  vis_km: 8,
  uv: 1,
  precip_mm: 0.2,
};
const sample = {
  current: { ...fields, last_updated: '2026-12-14 9:15' },
  days: [
    {
      date: '2026-12-14',
      day: {
        condition: { code: 1003 },
        maxtemp_c: 9,
        mintemp_c: 2,
        daily_chance_of_rain: '75',
        daily_chance_of_snow: 0,
        totalprecip_mm: 3,
        totalsnow_cm: 0,
        maxwind_kph: 18,
      },
      astro: { sunrise: '08:15 AM', sunset: '04:15 PM' },
      hour: Array.from({ length: 24 }, (_, i) => ({
        ...fields,
        time: '2026-12-14 ' + i + ':00',
        chance_of_rain: 60,
        chance_of_snow: 0,
        dewpoint_c: 2,
        snow_cm: 0,
      })),
    },
  ],
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});
it('maps local forecast hours, WMO icons, units and solar times without inventing sunshine', () => {
  const result = parseWeatherApi(sample);
  expect(result.current).toMatchObject({ time: '2026-12-14T09:15', visibility: 8000, code: 61 });
  expect(result.days[0]).toMatchObject({ sunset: '2026-12-14T16:15', daylight: 28800, sunshine: null, rainProb: 75 });
  expect(result.hours).toHaveLength(24);
  expect(result.hours[0]).toMatchObject({ time: '2026-12-14T00:00', rainProb: 60 });
  expect(result.nowcast).toBeNull();
});
it('rejects incomplete data and handles absent solar events', () => {
  expect(() => parseWeatherApi({ ...sample, days: [] })).toThrow();
  expect(() => parseWeatherApi({ ...sample, current: { ...sample.current, temp_c: null } })).toThrow();
  expect(parseWeatherApi({ ...sample, days: [{ ...sample.days[0], astro: { sunrise: 'No sunrise' } }] }).days[0].sunrise).toBe('');
});
it('shares calls across widgets, refreshes warnings independently and never persists provider data', async () => {
  vi.useFakeTimers();
  vi.stubEnv('VITE_WEATHER_ENDPOINT', 'https://weather.example/weather');
  const request = vi.fn(async (url: URL | string) => Response.json(String(url).includes('brightsky') ? { alerts: [] } : sample));
  vi.stubGlobal('fetch', request);
  const { refresh } = await import('./weather');
  const place = { id: 'test-forecast', name: 'Private place', lat: 51.98765, lon: 7.01 };
  await Promise.all([refresh(place), refresh(place)]);
  await refresh(place, true);
  expect(request).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem('fc.weather.v3.test-forecast')).toBeNull();
  vi.advanceTimersByTime(1200000);
  await refresh(place);
  expect(request).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(2400000);
  await refresh(place);
  expect(request).toHaveBeenCalledTimes(5);
  expect(request.mock.calls.filter(([url]) => String(url).startsWith('https://weather.example'))).toHaveLength(2);
});
