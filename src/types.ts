import type { SymbolSet } from './lib/symbols';
import type { WeatherIconSet } from './lib/weatherIcons';
import type { LanguageSetting } from './i18n';

export type ViewMode = 'day' | 'days' | 'week' | 'month' | 'year' | 'agenda';

export type Avatar =
  | { type: 'initials' }
  | { type: 'emoji'; value: string }
  | { type: 'svg'; pack: 'illustrated' | 'geometric'; id: string }
  | { type: 'image'; dataUrl: string };

export interface Member {
  id: string;
  name: string;
  color: string;
  avatar: Avatar;
  /** shows generated sample events for this person */
  demo?: boolean;
  /** school timetable; present = this person is a school child */
  timetable?: Timetable;
}

export type SchoolType = 'grundschule' | 'gymnasium';

/** One lesson slot, times as 'HH:MM' */
export interface Period {
  start: string;
  end: string;
}

export interface Timetable {
  schoolType: SchoolType;
  /** bell times; the number of entries is the number of lessons per day */
  periods: Period[];
  /** Mo..Fr (index 0..4) → subject id per lesson, null = free (Week A / every week) */
  cells: (string | null)[][];
  /** Optional alternating B-week grid (used in even ISO calendar weeks when present) */
  cellsB?: (string | null)[][];
  /** Additional or managed subjects for this child; empty string means no room. */
  subjectRooms?: Record<string, string>;
}

export interface Subject {
  id: string;
  name: string;
  short: string;
  color: string;
}

/** Family-wide subject settings: changed colours of predefined subjects plus own subjects. */
export interface SchoolConfig {
  colors: Record<string, string>;
  custom: Subject[];
}

/** A calendar subscribed via its ICS link. It survives deleting a person. */
export interface CalendarSource {
  id: string;
  name: string;
  /** secret ICS subscription link (https:// or webcal://) */
  url: string;
  /** family members this calendar belongs to; empty = not shown */
  memberIds: string[];
  enabled: boolean;
  /** when true, hides titles/locations/notes and shows events only as "Busy" */
  busyOnly?: boolean;
}

/** German federal state code like 'DE-NW', '' = off */
export interface HolidaySettings {
  region: string;
  showPublic: boolean;
  showSchool: boolean;
}

export interface Settings {
  /** UI language; 'auto' = the device language */
  language: LanguageSetting;
  /** Cloudflare worker that fetches ICS links (CORS) */
  proxyUrl: string;
  /** access key of the worker (its ACCESS_KEY secret); empty = none */
  proxyKey: string;
  holidays: HolidaySettings;
  weekStartsOn: 0 | 1;
  dayStartHour: number;
  dayEndHour: number;
  defaultView: ViewMode;
  /** number of days in the 'days' view (2–6) */
  multiDays: number;
  refreshMinutes: number;
  idleResetMinutes: number;
  /** also return to the overview on phones (off: a personal phone stays where it was) */
  idleResetPhone: boolean;
  keepAwake: boolean;
  /** hide Android system status bar (top bar) in wall/kiosk mode */
  hideStatusBar: boolean;
  theme: 'auto' | 'light' | 'dark';
  /** visual style, independent of light/dark */
  style: UiStyle;
  /** installed designs available in Settings → Design (always includes 'wally') */
  installedStyles: UiStyle[];
  /** configurable accent colour for the Robot style (#rrggbb) */
  robotAccent: string;
  /** configurable accent colour for the Concept style (#rrggbb) */
  conceptAccent: string;
  /** configurable accent colour for the Minimum style (#rrggbb) */
  minimumAccent: string;
  /** how emoji symbols are drawn (shopping list, ...) */
  symbols: SymbolSet;
  /** own order of the departments in the pantry (category ids); empty = the usual way through the store */
  pantryOrder: string[];
  /** how weather conditions are drawn */
  weatherIcons: WeatherIconSet;
  /** school area: timetables, bell times, subjects (off = hidden everywhere) */
  schoolEnabled: boolean;
  /** show children's school hours as subtle background bands in calendar time grids */
  showSchoolInCalendar: boolean;
  /** local family calendar (stored only on this device, not synced) */
  localCalendarEnabled: boolean;
  /** hide sensitive medication names and finance amounts on shared wall dashboard tiles */
  wallDiscreet: boolean;
  /** small, rare surprises on the main object of a view (`useLifeSign`) */
  surprises: boolean;
}

export type UiStyle = 'wally' | 'classic' | 'clear' | 'flow' | 'aurora' | 'minimal' | 'robot' | 'minimum';

export interface AppConfig {
  schemaVersion: 3;
  settings: Settings;
  members: Member[];
  calendars: CalendarSource[];
  school: SchoolConfig;
}

/** Where an event of an external calendar comes from. Lets copies of one appointment be recognized. */
export interface EventOrigin {
  /** the calendar: `ics:<id>`, `android:<id>`, `caldav:<id>` or the id of a calendar shared by the family */
  calendar: string;
  /** original id of the appointment, the same in every calendar it was sent to. Never leaves this device. */
  uid?: string;
  /** hashed id of a shared copy */
  id?: string;
  /** original day of one occurrence of a series (YYYY-MM-DD) */
  occurrence?: string;
  /** version counter of the calendar file */
  sequence?: number;
  /** when the sharing device noticed the last change */
  changedAt?: number;
  /** when the sharing device last loaded the calendar */
  loadedAt?: number;
  /** only the busy time is known */
  busy?: boolean;
  /** copy from the family connection */
  shared?: boolean;
}

export interface CalEvent {
  key: string;
  /** keys of all copies shown as this one event, so nobody is reminded twice */
  aliasKeys?: string[];
  /** set for events of external calendars only */
  origin?: EventOrigin;
  title: string;
  start: Date;
  /** exclusive end */
  end: Date;
  allDay: boolean;
  location?: string;
  notes?: string;
  calendarName?: string;
  /** subscribed calendars (CalendarSource ids) the event comes from; missing for demo/local events */
  calendarIds?: string[];
  /** id of the LocalEvent when this event comes from the local family calendar */
  localId?: string;
  /** original occurrence date (YYYY-MM-DD) for repeating local events */
  occurrenceDate?: string;
  /** optional IANA timezone identifier for timed local events (e.g. 'Europe/Berlin') */
  timeZone?: string;
  /** local all-day event marking a school-free day (e.g. movable holiday, teacher outing) for its members */
  schoolFree?: boolean;
  /** id of the Birthday when this event comes from the Birthdays Mini-App */
  birthdayId?: string;
  birthdayCelebration?: boolean;
  mealSlot?: import('./lib/meals').MealSlot;
  cleaningTaskId?: string;
  reminderItemId?: string;
  petTaskId?: string;
  /** turning age in the occurrence's year, when the birth year is stored */
  birthdayAge?: number;
  /** built-in Mini-App ID that provided this event via the standardized calendar provider */
  sourceModuleId?: string;
  /** its Wapp says: an agreed date that binds somebody, not a thing to do or something that falls due */
  appointment?: boolean;
  /** Wapp events that always need a known person: hidden when unassigned, and shown with that person's avatar. */
  calendarMemberScoped?: boolean;
  memberIds: string[];
}

export interface DateRange {
  start: Date;
  end: Date;
}

/** Public and school holidays of one day */
export interface DayMarks {
  publicNames: string[];
  schoolNames: string[];
}
