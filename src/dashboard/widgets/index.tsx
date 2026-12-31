import { memo, type ComponentType } from 'react';
import type { WidgetType } from '../../lib/dashboard';
import type { WidgetProps } from './shared';
import { ClockWidget } from './ClockWidget';
import { WeatherWidget } from './WeatherWidget';
import {
  WxAirWidget,
  WxHourlyWidget,
  WxPrecipWidget,
  WxQualityWidget,
  WxSunWidget,
  WxUvWidget,
  WxWeekWidget,
  WxWindWidget,
} from './WeatherCockpitWidgets';
import { EventsWidget } from './EventsWidget';
import { TimetableWidget } from './TimetableWidget';
import { MyDayWidget } from './MyDayWidget';
import { PresenceWidget } from './PresenceWidget';
import { PinboardWidget } from './PinboardWidget';
import { ShoppingWidget } from './ShoppingWidget';
import { BirthdayPersonWidget, BirthdaysWidget } from './BirthdaysWidget';
import { MedsWidget } from './MedsWidget';
import { WasteWidget } from './WasteWidget';
import { CycleWidget } from './CycleWidget';
import { MealsWidget } from './MealsWidget';
import { TrainingWidget } from './TrainingWidget';
import { StudyWidget } from './StudyWidget';
import { TimerWidget } from './TimerWidget';
import { DeparturesWidget, RouteMapWidget, RoutesWidget } from './DeparturesWidget';
import { FinanceWidget } from './FinanceWidget';
import { PreppingWidget } from './PreppingWidget';
import { CleaningWidget } from './CleaningWidget';
import { RemindersWidget } from './RemindersWidget';
import { PetsWidget } from './PetsWidget';
import { HealthWidget } from './HealthWidget';
import { FlatshareWidget } from './FlatshareWidget';
import { PhotosWidget } from './PhotosWidget';
import { HolidaysWidget } from './HolidaysWidget';
import { FamilyWidget } from './FamilyWidget';
import { GamesWidget } from './GamesWidget';
import { AppWidget } from './AppWidget';
import { BatteryWidget } from './BatteryWidget';
import { MiniAppWidget } from './MiniAppWidget';

export { DashCtx, type DashData, type DashPreview } from './shared';

/** widget type -> memoized component (prevents unrelated dashboard state from re-rendering all widgets) */
export const WIDGET_COMPONENTS: Record<WidgetType, ComponentType<WidgetProps>> = {
  clock: memo(ClockWidget),
  weather: memo(WeatherWidget),
  wxWind: memo(WxWindWidget),
  wxPrecip: memo(WxPrecipWidget),
  wxAir: memo(WxAirWidget),
  wxSun: memo(WxSunWidget),
  wxUv: memo(WxUvWidget),
  wxQuality: memo(WxQualityWidget),
  wxHourly: memo(WxHourlyWidget),
  wxWeek: memo(WxWeekWidget),
  events: memo(EventsWidget),
  timetable: memo(TimetableWidget),
  myday: memo(MyDayWidget),
  presence: memo(PresenceWidget),
  pinboard: memo(PinboardWidget),
  shopping: memo(ShoppingWidget),
  birthdays: memo(BirthdaysWidget),
  birthdayPerson: memo(BirthdayPersonWidget),
  meds: memo(MedsWidget),
  waste: memo(WasteWidget),
  cycle: memo(CycleWidget),
  meals: memo(MealsWidget),
  training: memo(TrainingWidget),
  study: memo(StudyWidget),
  timer: memo(TimerWidget),
  departures: memo(DeparturesWidget),
  routes: memo(RoutesWidget),
  routeMap: memo(RouteMapWidget),
  finance: memo(FinanceWidget),
  prepping: memo(PreppingWidget),
  cleaning: memo(CleaningWidget),
  reminders: memo(RemindersWidget),
  pets: memo(PetsWidget),
  health: memo(HealthWidget),
  flatshare: memo(FlatshareWidget),
  photos: memo(PhotosWidget),
  holidays: memo(HolidaysWidget),
  family: memo(FamilyWidget),
  games: memo(GamesWidget),
  app: memo(AppWidget),
  battery: memo(BatteryWidget),
  miniapp: memo(MiniAppWidget),
};
