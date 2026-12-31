import { SourceIcon } from '../components/SourceIcon';
import { t } from '../i18n';
import type { WeatherDay } from '../modules/dataSources';

/** Forecast of the home place in a day column header: icon + max / min. */
export function DayWeather({ day }: { day?: WeatherDay }) {
  if (!day) return null;
  const deg = (n: number) => `${Math.round(n)}°`;
  return (
    <span className="tg-wx" title={t('calendar.rainTitle', { text: day.text, max: deg(day.max), min: deg(day.min), rain: day.rain })}>
      <SourceIcon icon={day.icon} /> <b>{deg(day.max)}</b> <span className="tg-wx-min">{deg(day.min)}</span>
    </span>
  );
}
