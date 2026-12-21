export const WEATHER_DETAILS = ['wind', 'precip', 'air', 'sun', 'uv', 'quality'] as const;
export type WeatherDetail = (typeof WEATHER_DETAILS)[number];

export function weatherDetail(value: unknown) {
  return WEATHER_DETAILS.find((detail) => detail === value);
}

// Voice and dashboard requests can arrive before the lazy weather module is mounted.
let pending: WeatherDetail | undefined;
let handler: ((view: WeatherDetail) => void) | undefined;

export function requestWeatherDetail(view: WeatherDetail) {
  if (handler) handler(view);
  else pending = view;
}

export function onWeatherDetailRequest(open: (view: WeatherDetail) => void) {
  handler = open;
  if (pending) {
    open(pending);
    pending = undefined;
  }
  return () => {
    if (handler === open) handler = undefined;
  };
}
