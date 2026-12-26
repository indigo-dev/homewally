export interface Place {
  id: string;
  name: string;
  /** "Bayern" / "Landkreis …" – only to tell places with the same name apart */
  region?: string;
  lat: number;
  lon: number;
}

export interface WeatherSettings {
  /** the first place is "home": calendar header, day columns and screensaver use it */
  places: Place[];
  /** place shown in the weather module */
  activeId?: string;
}

export interface Current {
  time: string;
  temp: number;
  feels: number;
  code: number;
  isDay: boolean;
  wind: number;
  gusts: number;
  /** degrees, where the wind comes from */
  windDir: number;
  humidity: number;
  precipitation: number;
  /** hPa, reduced to sea level */
  pressure: number;
  /** % */
  cloud: number;
  dewPoint: number;
  /** metres */
  visibility: number;
  uv: number;
}

export interface Hour {
  time: string;
  temp: number;
  code: number;
  isDay: boolean;
  rainProb: number;
  /** mm in this hour */
  rain: number;
  uv: number;
  feels: number;
  wind: number;
  gusts: number;
  windDir: number;
  humidity: number;
  cloud: number;
  dewPoint: number;
  /** hPa, reduced to sea level */
  pressure: number;
  /** metres */
  visibility: number;
  /** cm in this hour */
  snow: number;
}

export interface Day {
  /** yyyy-mm-dd */
  date: string;
  code: number;
  max: number;
  min: number;
  rainProb: number;
  rainSum: number;
  uvMax: number;
  sunrise: string;
  sunset: string;
  feelsMax: number;
  feelsMin: number;
  /** seconds of sunshine */
  sunshine: number;
  /** seconds between sunrise and sunset */
  daylight: number;
  /** hours with precipitation */
  rainHours: number;
  /** cm */
  snowSum: number;
  windMax: number;
  gustsMax: number;
  /** degrees, dominant direction the wind comes from */
  windDir: number;
}

/** precipitation in 15-minute steps for the next hours (DWD ICON-D2 in Central Europe) */
export interface Quarter {
  time: string;
  /** mm in these 15 minutes */
  rain: number;
  /** cm in these 15 minutes */
  snow: number;
}

/** air quality of one hour (CAMS Europe) */
export interface AirHour {
  time: string;
  /** European Air Quality Index */
  aqi: number;
  /** µg/m³ */
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
}

export type PollenType = 'alder' | 'birch' | 'grass' | 'mugwort' | 'ragweed';

export interface PollenDay {
  date: string;
  /** daily maximum in grains/m³ */
  values: Record<PollenType, number>;
}

export interface Alert {
  id: number;
  severity: 'minor' | 'moderate' | 'severe' | 'extreme';
  event: string;
  headline: string;
  description: string;
  instruction: string;
  /** English texts of the warning (if the DWD published them) */
  en?: { event: string; headline: string; description: string; instruction: string };
  onset: string;
  expires: string | null;
}

export interface WeatherData {
  fetchedAt: number;
  current: Current;
  hours: Hour[];
  days: Day[];
  /** null outside the nowcast area */
  nowcast: Quarter[] | null;
  /** null when the pollen service failed – the rest still works */
  pollen: PollenDay[] | null;
  /** null when the air quality service failed */
  air: AirHour[] | null;
  /** null when the warning service failed */
  alerts: Alert[] | null;
  /** DWD warn cell, e.g. "Berl. - Mitte" */
  warnCell?: string;
}
