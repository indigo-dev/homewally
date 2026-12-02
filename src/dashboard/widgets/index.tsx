import { memo, type ComponentType } from 'react';
import type { WidgetType } from '../../lib/dashboard';
import type { WidgetProps } from './shared';
import { ClockWidget } from './ClockWidget';
import { WeatherWidget } from './WeatherWidget';
import { PollenWidget } from './PollenWidget';
import { EventsWidget } from './EventsWidget';
import { TimetableWidget } from './TimetableWidget';
import { TodosWidget } from './TodosWidget';
import { ShoppingWidget } from './ShoppingWidget';
import { PhotosWidget } from './PhotosWidget';
import { HolidaysWidget } from './HolidaysWidget';
import { FamilyWidget } from './FamilyWidget';
import { GamesWidget } from './GamesWidget';
import { AppWidget } from './AppWidget';
import { BatteryWidget } from './BatteryWidget';
import { MiniAppWidget } from './MiniAppWidget';

export { DashCtx, type DashData } from './shared';

/** widget type -> memoized component (prevents unrelated dashboard state from re-rendering all widgets) */
export const WIDGET_COMPONENTS: Record<WidgetType, ComponentType<WidgetProps>> = {
  clock: memo(ClockWidget),
  weather: memo(WeatherWidget),
  events: memo(EventsWidget),
  timetable: memo(TimetableWidget),
  todos: memo(TodosWidget),
  shopping: memo(ShoppingWidget),
  photos: memo(PhotosWidget),
  holidays: memo(HolidaysWidget),
  pollen: memo(PollenWidget),
  family: memo(FamilyWidget),
  games: memo(GamesWidget),
  app: memo(AppWidget),
  battery: memo(BatteryWidget),
  miniapp: memo(MiniAppWidget),
};
