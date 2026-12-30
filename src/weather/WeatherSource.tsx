import { useMemo, type ReactNode } from 'react';
import { useMinute } from '../lib/clock';
import { useHomeWeather } from '../lib/weather';
import { useStore } from '../store';
import type { HomeWeather } from '../modules/dataSources';
import { toHomeWeather } from './homeWeather';

/** What the weather Wapp offers to others: the weather at home. */
export default function WeatherSource({ children }: { children: (data: HomeWeather | null) => ReactNode }) {
  const { weatherIcons } = useStore().settings;
  const { data } = useHomeWeather();
  const now = useMinute();
  const offer = useMemo(() => toHomeWeather(data, weatherIcons, now), [data, weatherIcons, now]);
  return <>{children(offer)}</>;
}
