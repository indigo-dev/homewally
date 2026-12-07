import { expect, it } from 'vitest';
import './registerCalendarProviders';
import { getCalendarProviders } from './calendarProviders';

it.each(getCalendarProviders())('$moduleId returns a stable snapshot between store changes', (provider) => {
  const snapshot = provider.getSnapshot();
  expect(provider.getSnapshot()).toBe(snapshot);
});
