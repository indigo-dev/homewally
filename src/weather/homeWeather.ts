import { absoluteUrl } from '../lib/absoluteUrl';
import { dayKey } from '../lib/dates';
import { canShowWeather, describe, type WeatherData } from '../lib/weather';
import { WEATHER_ICON_SETS, weatherIconSrc, weatherKey, type WeatherIconSet } from '../lib/weatherIcons';
import type { HomeWeather, SourceIcon } from '../modules/dataSources';

/** Refreshing runs every five minutes from an age of 20 on, so a little more must still count as current. */
const NOW_MS = 30 * 60_000;

/** Turns the Wapp's own data into what it offers to others; `null` when it has nothing good to offer. */
export function toHomeWeather(data: WeatherData | null, iconSet: WeatherIconSet, at: Date): HomeWeather | null {
  const today = dayKey(at);
  if (!data || !canShowWeather(data, today)) return null;
  const set = WEATHER_ICON_SETS.find((s) => s.id === iconSet) ?? WEATHER_ICON_SETS[0];
  const icon = (code: number, isDay = true): SourceIcon => ({
    src: absoluteUrl(weatherIconSrc(set, weatherKey(code, isDay))),
    mask: set.mode === 'mask',
    padded: Boolean(set.padded),
  });
  const { code, isDay, temp } = data.current;
  const fresh = at.getTime() - data.fetchedAt < NOW_MS && dayKey(new Date(data.fetchedAt)) === today;
  return {
    now: fresh ? { temp, text: describe(code, isDay).text, icon: icon(code, isDay) } : null,
    days: data.days.map((d) => ({
      date: d.date,
      max: d.max,
      min: d.min,
      rain: d.rainProb,
      text: describe(d.code).text,
      icon: icon(d.code),
    })),
  };
}
