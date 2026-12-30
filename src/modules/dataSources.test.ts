import { expect, it } from 'vitest';
import './registerDataSources';
import { getDataSources } from './dataSources';

it('gets each kind of data from the Wapp that owns it', () => {
  const sources = getDataSources();
  expect(Object.fromEntries(Object.entries(sources).map(([kind, s]) => [kind, s.moduleId]))).toEqual({
    weather: 'weather',
    homePlace: 'weather',
    events: 'calendar',
    daysOff: 'calendar',
    school: 'timetable',
    meals: 'meals',
    birthdays: 'birthdays',
    cleaning: 'cleaning',
    finance: 'finance',
    presence: 'flatshare',
  });
});
