import { skyOf, weatherKey } from './weatherIcons';
import type { Current, Day, Hour } from './weatherTypes';

/** What the window of the weather wapp shows. Every value comes from the forecast; nothing here is decoration. */
export interface Scene {
  /** 0 night … 1 day */
  light: number;
  /** way of the sun across the day, 0 sunrise … 1 sunset */
  sun: number;
  /** way of the moon across the night, 0 sunset … 1 sunrise */
  moon: number;
  cloud: number;
  rain: number;
  snow: number;
  fog: number;
  /** how far the pane is misted up */
  mist: number;
  frost: number;
  storm: number;
  /** km/h, positive blows to the right */
  drift: number;
}

type Reading = Pick<Current | Hour, 'temp' | 'code' | 'wind' | 'windDir' | 'cloud' | 'dewPoint' | 'visibility'> & {
  rain?: number;
  precipitation?: number;
};

const clamp = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const HALF_HOUR = 30 * 60_000;
const TWILIGHT = 50 * 60_000;

const snowCode = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;
const sleetCode = (code: number) => [56, 57, 66, 67].includes(code);
const rainCode = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;

export function sceneOf(r: Reading, day: Pick<Day, 'sunrise' | 'sunset'>, at: number): Scene {
  const rise = Date.parse(day.sunrise);
  const set = Date.parse(day.sunset);
  const length = Math.max(1, set - rise);
  const night = Math.max(1, 24 * 60 * 60_000 - length);
  const mm = Math.max(0, r.rain ?? r.precipitation ?? 0);
  const strength = Math.min(1, 0.25 + Math.sqrt(mm) / 2.2);
  const snowing = snowCode(r.code);
  const sleet = sleetCode(r.code);
  const wet = !snowing && (rainCode(r.code) || mm >= 0.1);
  const rain = wet ? strength * (sleet ? 0.6 : 1) : 0;
  const fog = r.code === 45 || r.code === 48 ? 1 : clamp((1000 - r.visibility) / 1000) * 0.8;
  const damp = r.temp < 10 && r.temp - r.dewPoint < 1.5 ? 0.5 : 0;
  return {
    light: clamp(Math.min(at - rise, set - at) / (2 * HALF_HOUR) + 0.5),
    sun: (at - rise) / length,
    moon: at < rise + length / 2 ? 1 - (rise - at) / night : (at - set) / night,
    cloud: Math.max(clamp(r.cloud / 100), wet || snowing ? 0.6 : 0),
    rain,
    snow: snowing ? strength : sleet ? strength * 0.6 : 0,
    fog,
    mist: Math.max(fog, damp, rain * 0.25),
    frost: r.temp < 0 ? clamp(0.3 - r.temp / 12) : 0,
    storm: r.code >= 95 ? 1 : 0,
    drift: -Math.sin((r.windDir * Math.PI) / 180) * r.wind,
  };
}

export function mixScene(a: Scene, b: Scene, t: number): Scene {
  const out = { ...a };
  for (const key of Object.keys(a) as (keyof Scene)[]) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

/** The scene between two hours; `pos` counts in hours from the first one. */
export function sceneAt(scenes: Scene[], pos: number): Scene | null {
  if (!scenes.length) return null;
  const p = Math.max(0, Math.min(scenes.length - 1, pos));
  const i = Math.floor(p);
  return i + 1 < scenes.length ? mixScene(scenes[i], scenes[i + 1], p - i) : scenes[i];
}

/** Colour mood of the card. Around sunrise and sunset a sky that is not overcast glows. */
export function moodOf(r: Pick<Reading, 'code' | 'cloud'>, isDay: boolean, day: Pick<Day, 'sunrise' | 'sunset'>, at: number) {
  const sky = skyOf(weatherKey(r.code, isDay));
  const near = Math.min(Math.abs(at - Date.parse(day.sunrise)), Math.abs(at - Date.parse(day.sunset))) <= TWILIGHT;
  const open = r.code <= 2 && r.cloud < 85;
  if (near && open) return 'dusk';
  // Rain, snow and fog look dark at night, whatever the symbol says.
  return isDay || sky === 'storm' ? sky : 'night';
}
