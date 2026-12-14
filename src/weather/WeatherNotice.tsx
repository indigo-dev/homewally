import { t } from '../i18n';
import { hourlyWeather } from '../lib/weatherApi';
import { useWeatherSettings } from '../lib/weather';
import './weather.css';
export function WeatherNotice() {
  const { places } = useWeatherSettings();
  return hourlyWeather && places.length ? <small className="wx-provider-note">{t('weather.providerNotice')}</small> : null;
}
