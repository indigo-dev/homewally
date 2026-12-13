import '../../weather/weather.css';
import { dayKey } from '../../lib/dates';
import { useHomeWeather, type WeatherData } from '../../lib/weather';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';
import { AirTile, PrecipTile, QualityTile, SunTile, Timeline, UvTile, Week, WindTile } from '../../weather/WeatherTiles';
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
  if (!hasPlace) {
    return (
      <Empty action={t('dashboard.setPlace')} onAction={openWeather}>
        {t('dashboard.noWeatherPlace')}
      </Empty>
    );
  }
  if (!data) return <Empty>{error ?? t('dashboard.weatherLoading')}</Empty>;

  const today = dayKey(now);
  const days = data.days.filter((d) => d.date >= today).slice(0, 7);
  const day = days[0] ?? data.days[0];
  const hourKey = `${today}T${String(now.getHours()).padStart(2, '0')}`;
  const startIdx = Math.max(
    0,
    data.hours.findIndex((h) => h.time.startsWith(hourKey)),
  );
  const hour = data.hours[startIdx] ?? data.hours[0];
  if (!day || !hour) return <Empty>{t('dashboard.weatherLoading')}</Empty>;

  if (kind === 'hourly') {
    const count = size === 'm' ? 8 : size === 'l' ? 12 : 16;
    const hours = data.hours.slice(startIdx, startIdx + count);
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
        <Head icon="⛅" iconName="weather" title={t('weather.sevenDays')} />
        <Week days={visible} today={today} interactive={false} showHead={false} />
      </div>
    );
  }

  const dayHours = data.hours.filter((h) => h.time.startsWith(day.date));

  return (
    <div className={`dw-wxc dw-wxc-tile dw-wxc-${kind}`}>
      {kind === 'wind' && <WindTile hour={hour} day={day} hours={dayHours} />}
      {kind === 'precip' && <PrecipTile hour={hour} day={day} hours={dayHours} />}
      {kind === 'air' && <AirTile hour={hour} data={data} />}
      {kind === 'sun' && <SunTile day={day} at={now} />}
      {kind === 'uv' && <UvTile hour={hour} day={day} data={data} />}
      {kind === 'quality' && <QualityTile data={data} hour={hour} day={day} today={today} />}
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
