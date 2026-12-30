/** Registers what the built-in Wapps offer to others. Loaded only when somebody uses it. */
import { lazy } from 'react';
import { registerDataSource } from './dataSources';

registerDataSource('weather', { moduleId: 'weather', Source: lazy(() => import('../weather/WeatherSource')) });
registerDataSource('homePlace', { moduleId: 'weather', Source: lazy(() => import('../weather/HomePlaceSource')) });
registerDataSource('events', { moduleId: 'calendar', Source: lazy(() => import('../views/EventsSource')) });
registerDataSource('daysOff', { moduleId: 'calendar', Source: lazy(() => import('../views/DaysOffSource')) });
registerDataSource('school', { moduleId: 'timetable', Source: lazy(() => import('../timetable/SchoolSource')) });
registerDataSource('meals', { moduleId: 'meals', Source: lazy(() => import('../meals/MealsSource')) });
registerDataSource('birthdays', { moduleId: 'birthdays', Source: lazy(() => import('../birthdays/BirthdaysSource')) });
registerDataSource('cleaning', { moduleId: 'cleaning', Source: lazy(() => import('../cleaning/CleaningSource')) });
registerDataSource('finance', { moduleId: 'finance', Source: lazy(() => import('../finance/FinanceSource')) });
registerDataSource('presence', { moduleId: 'flatshare', Source: lazy(() => import('../flatshare/FlatsharePresenceSource')) });
