import { deg, describe, useHomeWeather } from '../lib/weather';
import { WxIcon } from './WxIcon';
import './weather.css';

/** Weather line under the screensaver clock. */
export function FrameWeather() {
  const { place, data } = useHomeWeather();
  if (!place || !data) return null;
  const w = describe(data.current.code, data.current.isDay);
  const today = data.days.find((d) => d.date === data.current.time.slice(0, 10));
  return (
    <div className="pf-weather">
      <WxIcon code={data.current.code} isDay={data.current.isDay} className="pf-weather-i" title="" />
      <span>{deg(data.current.temp)}</span>
      <small>
        {w.text}
        {today ? ` · ${deg(today.max)} / ${deg(today.min)}` : ''}
      </small>
    </div>
  );
}
