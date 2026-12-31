import '../../weather/weather.css';
import { useMemo } from 'react';
import { detailTitle, WeatherSummary } from '../../weather/WeatherSummary';
import { forecastWindow, localIso, weatherIsStale, useHomeWeather, type WeatherData } from '../../lib/weather';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';
import { Timeline, Week } from '../../weather/WeatherTiles';
import { Empty, Head, useDash, type WidgetProps } from './shared';

type CockpitKind = 'wind' | 'precip' | 'air' | 'sun' | 'uv' | 'quality' | 'hourly' | 'week';

function CockpitWidget({ kind, size }: { kind: CockpitKind; size: WidgetProps['size'] }) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <CockpitView
        kind={kind}
        size={size}
        now={preview.now}
        hasPlace
        data={preview.weather.data}
        error={null}
        openWeather={() => openModule('weather')}
      />
    );
  }
  return <CockpitLive kind={kind} size={size} />;
}

function CockpitLive({ kind, size }: { kind: CockpitKind; size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const now = useMinute();
  const { place, data, error } = useHomeWeather();
  return (
    <CockpitView
      kind={kind}
      size={size}
      now={now}
      hasPlace={Boolean(place)}
      data={data}
      error={error ?? null}
      openWeather={() => openModule('weather')}
    />
  );
}

/** What the figure of a tile stands for: this hour or the whole day. */
const OVER = {
  wind: () => t('dashboard.now'),
  precip: () => t('common.today'),
  air: () => t('dashboard.now'),
  sun: () => t('common.today'),
  uv: () => t('dashboard.now'),
  quality: () => t('weather.aqi.indexShort'),
};

function CockpitView({
  kind,
  size,
  now,
  hasPlace,
  data,
  error,
  openWeather,
}: {
  kind: CockpitKind;
  size: WidgetProps['size'];
  now: Date;
  hasPlace: boolean;
  data: WeatherData | null;
  error: string | null;
  openWeather: () => void;
}) {
  const hourKey = localIso(now).slice(0, 13);
  const window = useMemo(() => data && forecastWindow(data, hourKey), [data, hourKey]);
  if (!hasPlace) {
    return (
      <Empty action={t('dashboard.setPlace')} onAction={openWeather}>
        {t('dashboard.noWeatherPlace')}
      </Empty>
    );
  }
  if (!data) return <Empty>{error ?? t('dashboard.weatherLoading')}</Empty>;

  if (!window) return <Empty>{t('weather.expired')}</Empty>;
  if (error || weatherIsStale(data, now)) return <Empty>{t('weather.stale')}</Empty>;
  const { days, day, hour, dayHours } = window;
  const today = day.date;
  if (kind === 'hourly') {
    const count = size === 'm' ? 8 : size === 'l' ? 12 : 16;
    const hours = window.hours.slice(0, count);
    return (
      <div className={`dw-wxc dw-wxc-hourly ${size}`}>
        <Head icon="⛅" iconName="weather" title={t('weather.hourly')} />
        <Timeline
          hours={hours}
          selected={hours[0]?.time ?? null}
          isToday
          today={today}
          day={day}
          interactive={false}
          showHint={false}
          showHead={false}
          autoScroll={false}
        />
      </div>
    );
  }

  if (kind === 'week') {
    const visible = size === 'm' ? days.slice(0, 3) : days;
    return (
      <div className={`dw-wxc dw-wxc-week ${size}`}>
        <Head icon="⛅" iconName="weather" title={t(visible.length === 7 ? 'weather.sevenDays' : 'weather.outlook')} />
        <Week days={visible} today={today} interactive={false} showHead={false} />
      </div>
    );
  }

  return (
    <div className={`dw-wxc dw-wxc-tile dw-wxc-${kind}`}>
      <Head icon="⛅" iconName="weather" title={detailTitle(kind)} />
      <WeatherSummary kind={kind} data={data} hour={hour} day={day} hours={dayHours} at={now} showHead={false} over={OVER[kind]()} />
    </div>
  );
}

export function WxWindWidget(props: WidgetProps) {
  return <CockpitWidget kind="wind" size={props.size} />;
}
export function WxPrecipWidget(props: WidgetProps) {
  return <CockpitWidget kind="precip" size={props.size} />;
}
export function WxAirWidget(props: WidgetProps) {
  return <CockpitWidget kind="air" size={props.size} />;
}
export function WxSunWidget(props: WidgetProps) {
  return <CockpitWidget kind="sun" size={props.size} />;
}
export function WxUvWidget(props: WidgetProps) {
  return <CockpitWidget kind="uv" size={props.size} />;
}
export function WxQualityWidget(props: WidgetProps) {
  return <CockpitWidget kind="quality" size={props.size} />;
}
export function WxHourlyWidget(props: WidgetProps) {
  return <CockpitWidget kind="hourly" size={props.size} />;
}
export function WxWeekWidget(props: WidgetProps) {
  return <CockpitWidget kind="week" size={props.size} />;
}
