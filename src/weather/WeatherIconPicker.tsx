import { t } from '../i18n';
import { WEATHER_ICON_SETS, type WeatherIconSet, type WeatherKey } from '../lib/weatherIcons';
import { WxIcon } from './WxIcon';

const WEATHER_PREVIEW: WeatherKey[] = [
  'clear-day',
  'partly-cloudy-day',
  'partly-cloudy-day-rain',
  'thunderstorms-day-rain',
  'snow',
  'clear-night',
];

export function WeatherIconPicker({ value, onChange }: { value: WeatherIconSet; onChange: (v: WeatherIconSet) => void }) {
  return (
    <div className="field">
      <div className="wx-picker" role="radiogroup" aria-label={t('settings.design.weatherIcons')}>
        {WEATHER_ICON_SETS.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={value === s.id}
            className={`sym-card wx-pick ${value === s.id ? 'on' : ''}`}
            onClick={() => onChange(s.id)}
          >
            <span className="wx-pick-row">
              {WEATHER_PREVIEW.map((k) => (
                <WxIcon key={k} icon={k} set={s.id} title="" />
              ))}
            </span>
            <span className="sym-card-label">{s.label}</span>
            <span className="sym-card-note">{s.note}</span>
          </button>
        ))}
      </div>
      <span className="sym-credits">
        Meteocons © Bas Milius (MIT) · Material Symbols © Google (Apache 2.0) · Fluent Emoji © Microsoft (MIT)
      </span>
    </div>
  );
}
