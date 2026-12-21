import { describe, expect, it, vi } from 'vitest';
import { bucketDayHours } from '../weather/WeatherTiles';
import {
  activeAlerts,
  forecastWindow,
  canShowWeather,
  weatherIsStale,
  airAt,
  aqiLevel,
  beaufort,
  describe as describeCode,
  extractPlaceFromReverseGeocode,
  localIso,
  nowcast,
  pressureTrend,
  pollenLevel,
  protectionWindow,
  uvLevel,
  type Alert,
  type AirHour,
  type Hour,
  type Quarter,
  type WeatherData,
} from './weather';

describe('weather timeline and cache', () => {
  const today = '2026-06-10',
    tomorrow = '2026-06-11',
    key = today + 'T11';
  const now = new Date(key + ':30');
  const cached = {
    fetchedAt: now.getTime(),
    current: { time: key + ':00' },
    days: [
      { date: today, rainSum: 2.5 },
      { date: tomorrow, rainSum: 0 },
    ],
    hours: [today, tomorrow].flatMap((date) =>
      Array.from({ length: 24 }, (_, i) => ({ time: date + 'T' + String(i).padStart(2, '0') + ':00' })),
    ),
  } as WeatherData;

  it('uses the same day for an hour reached from the rolling forecast or the following day', () => {
    const time = tomorrow + 'T01:00';
    const rolling = forecastWindow(cached, key, null, time)!;
    const picked = forecastWindow(cached, key, tomorrow, time)!;
    expect(rolling.rolling).toBe(true);
    expect(rolling.hours).toHaveLength(24);
    expect(rolling.timelineDay.date).toBe(today);
    expect(rolling.day).toEqual({ date: tomorrow, rainSum: 0 });
    expect(rolling.hour).toEqual(picked.hour);
    expect(rolling.day).toEqual(picked.day);
    expect(rolling.dayHours).toEqual(picked.hours);
    expect(rolling.isNow).toBe(false);
    expect(picked.rolling).toBe(false);
  });

  it('defaults to now or noon, including after a selected day expired', () => {
    expect(forecastWindow(cached, key)?.isNow).toBe(true);
    expect(forecastWindow(cached, key, tomorrow)?.hour.time).toBe(tomorrow + 'T12:00');
    expect(forecastWindow(cached, tomorrow + 'T02', today, key + ':00')?.hour.time).toBe(tomorrow + 'T02:00');
    expect(forecastWindow(cached, tomorrow + 'T23')?.hours).toHaveLength(1);
  });
  it('handles old forecasts and missing days or hours without dereferencing an absent day', () => {
    for (const data of [
      { ...cached, days: [] },
      { ...cached, hours: [] },
      { ...cached, days: cached.days.slice(1) },
    ]) {
      expect(canShowWeather(data, today)).toBe(false);
      expect(forecastWindow(data, key)).toBeNull();
    }
    expect(forecastWindow(cached, '2026-06-20T01')).toBeNull();
    expect(canShowWeather(cached, today)).toBe(true);
  });
  it('never treats an old observation or a missing timestamp as a fresh warning check', () => {
    expect(weatherIsStale(cached, now)).toBe(false);
    expect(weatherIsStale(cached, new Date(+now + 20 * 60_000))).toBe(true);
    expect(weatherIsStale({ ...cached, fetchedAt: NaN }, now)).toBe(true);
    const shortlyAfterMidnight = new Date(tomorrow + 'T00:01');
    expect(weatherIsStale({ ...cached, fetchedAt: new Date(today + 'T23:59').getTime() }, shortlyAfterMidnight)).toBe(true);
    expect(weatherIsStale({ ...cached, fetchedAt: shortlyAfterMidnight.getTime() }, shortlyAfterMidnight)).toBe(false);
  });
});

describe('weather helpers', () => {
  it('describe gives a night symbol for clear skies at night', () => {
    expect(describeCode(0, true)).toEqual({ text: 'Klar', icon: '☀️' });
    expect(describeCode(0, false).icon).toBe('🌙');
    expect(describeCode(1234).text).toBe('–');
  });

  it('uvLevel follows the WHO steps', () => {
    expect([0, 2.9, 3, 5.9, 6, 8, 11].map((v) => uvLevel(v).label)).toEqual([
      'keine',
      'niedrig',
      'mittel',
      'mittel',
      'hoch',
      'sehr hoch',
      'extrem',
    ]);
  });

  it('pollenLevel uses the thresholds per pollen type', () => {
    expect([0, 1, 10, 50].map((v) => pollenLevel('grass', v))).toEqual([0, 1, 2, 3]);
    expect(pollenLevel('ragweed', 6)).toBe(2);
  });

  it('protectionWindow spans the hours with UV ≥ 3 of that day', () => {
    const hour = (time: string, uv: number) => ({ time, uv }) as Hour;
    const hours = [hour('2026-06-21T10:00', 2), hour('2026-06-21T11:00', 3), hour('2026-06-21T15:00', 4), hour('2026-06-22T12:00', 7)];
    expect(protectionWindow(hours, '2026-06-21')).toBe('11–16 Uhr');
    expect(protectionWindow(hours, '2026-06-23')).toBeNull();
  });

  it('activeAlerts drops expired warnings', () => {
    const alert = (id: number, expires: string | null) => ({ id, expires }) as Alert;
    const data = { alerts: [alert(1, '2026-11-22T10:00:00+01:00'), alert(2, '2026-11-22T20:00:00+01:00'), alert(3, null)] } as WeatherData;
    expect(activeAlerts(data, new Date('2026-11-22T12:00:00+01:00')).map((a) => a.id)).toEqual([2, 3]);
    expect(activeAlerts(null, new Date())).toEqual([]);
  });
});

describe('weather cockpit values', () => {
  it('aqiLevel uses the bands of the European index', () => {
    expect([5, 20, 21, 55, 79, 100, 140].map((v) => aqiLevel(v).level)).toEqual([1, 1, 2, 3, 4, 5, 6]);
    expect(aqiLevel(10).label).toBe('gut');
  });

  it('beaufort maps km/h to the scale', () => {
    expect([0, 5, 16, 40, 120].map((v) => beaufort(v).bft)).toEqual([0, 1, 3, 6, 12]);
    expect(beaufort(16).label).toBe('schwache Brise');
  });

  it('pressureTrend compares with three hours earlier', () => {
    const h = (i: number, pressure: number) => ({ time: `2026-11-23T${String(i).padStart(2, '0')}:00`, pressure }) as Hour;
    const hours = [h(0, 1010), h(1, 1010.5), h(2, 1011), h(3, 1012), h(4, 1011), h(5, 1009.8)];
    expect(pressureTrend(hours, '2026-11-23T03:00')).toBe('rising');
    expect(pressureTrend(hours, '2026-11-23T05:00')).toBe('falling');
    expect(pressureTrend(hours, '2026-11-23T04:00')).toBe('steady');
    expect(pressureTrend(hours, '2026-11-23T01:00')).toBeNull();
  });

  it('nowcast tells when precipitation starts, stops or stays away', () => {
    const now = new Date(2026, 10, 23, 15, 7);
    const q = (rain: number[]) =>
      rain.map((r, i) => {
        const d = new Date(2026, 10, 23, 15, i * 15);
        return { time: localIso(d), rain: r, snow: 0 } as Quarter;
      });
    expect(nowcast(q([0, 0, 0, 0, 0, 0, 0, 0]), now)?.kind).toBe('dry');
    expect(nowcast(q([0, 0, 0.3, 0.5, 0, 0, 0, 0]), now)).toMatchObject({ kind: 'starts', at: '2026-11-23T15:30', total: 0.8 });
    expect(nowcast(q([0.2, 0.1, 0, 0, 0, 0, 0, 0]), now)).toMatchObject({ kind: 'stops', at: '2026-11-23T15:30' });
    expect(nowcast(q([0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]), now)?.kind).toBe('continues');
    expect(nowcast(null, now)).toBeNull();
  });

  it('airAt only answers for hours the air quality forecast covers', () => {
    const air = [{ time: '2026-11-23T15:00', aqi: 18 }] as AirHour[];
    expect(airAt(air, '2026-11-23T15:00')?.aqi).toBe(18);
    expect(airAt(air, '2026-11-27T12:00')).toBeNull();
    expect(airAt(null, '2026-11-23T15:00')).toBeNull();
  });

  it('extracts city name from reverse geocoding', () => {
    expect(
      extractPlaceFromReverseGeocode({
        city: 'München',
        locality: 'Maxvorstadt',
        principalSubdivision: 'Bayern',
        countryName: 'Deutschland',
      }),
    ).toEqual({ name: 'München', region: 'Bayern, Deutschland' });
    expect(extractPlaceFromReverseGeocode({ city: '', locality: 'Garmisch', principalSubdivision: 'Bayern' })).toEqual({
      name: 'Garmisch',
      region: 'Bayern',
    });
    expect(extractPlaceFromReverseGeocode({})).toBeNull();
  });

  it('buckets hourly day data into fixed slots with max wind/gusts, summed rain and active slot marker', () => {
    const mk = (hh: number, wind: number, gusts: number, rain: number, rainProb: number, uv: number) =>
      ({
        time: `2026-12-13T${String(hh).padStart(2, '0')}:00`,
        wind,
        gusts,
        rain,
        snow: 0,
        rainProb,
        uv,
      }) as Hour;
    const hours = [mk(9, 10, 20, 0.4, 40, 2), mk(10, 18, 34, 1.2, 80, 5), mk(11, 12, 24, 0.0, 20, 4), mk(12, 8, 16, 0, 10, 6)];
    const buckets = bucketDayHours(hours, '2026-12-13T10:00', [9, 12], 3);
    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toMatchObject({
      startHour: 9,
      label: '09',
      windMax: 18,
      gustsMax: 34,
      rainProbMax: 80,
      uvMax: 5,
      active: true,
    });
    expect(buckets[0].rainSum).toBeCloseTo(1.6, 5);
    expect(buckets[1]).toMatchObject({ startHour: 12, label: '12', windMax: 8, uvMax: 6, active: false });
  });
});

it('keeps the local GPS label when the direct lookup fails without sharing coordinates again', async () => {
  try {
    const request = vi.fn().mockResolvedValue(new Response(null, { status: 402 }));
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('window', { isSecureContext: true });
    const getCurrentPosition = vi.fn((success) => success({ coords: { latitude: 51, longitude: 7 } }));
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
    const { locateWeatherPlace } = await import('./weather');
    await expect(locateWeatherPlace()).resolves.toEqual({ pos: { lat: 51, lon: 7 }, resolved: null });
    expect(getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), expect.objectContaining({ maximumAge: 0 }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(new URL(request.mock.calls[0][0]).hostname).toBe('api.bigdatacloud.net');
  } finally {
    vi.unstubAllGlobals();
  }
});
