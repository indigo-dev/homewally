import type { ReactNode } from 'react';
import { useWeatherSettings } from '../lib/weather';
import type { HomePlace } from '../modules/dataSources';

/** What the weather Wapp offers to others: the place it was set up for. */
export default function HomePlaceSource({ children }: { children: (data: HomePlace | null) => ReactNode }) {
  return <>{children(useWeatherSettings().places[0] ?? null)}</>;
}
