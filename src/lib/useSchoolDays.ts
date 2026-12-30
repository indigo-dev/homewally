import { useMemo } from 'react';
import type { DayMarks, Member } from '../types';
import { useStore } from '../store';
import { useMinute, useToday } from './clock';
import { addDays } from './dates';
import { schoolFreeMap, useLocalEvents } from './localEvents';
import { subjectMap } from './school';
import { SCHOOL_LOOKAHEAD, schoolDay } from './schoolDay';
import { isSchoolFeatureEnabled, useSchoolExtras, useSchoolSettings } from './schoolExtras';

export function useSchoolDays(kids: Member[], marks: Map<string, DayMarks>, previewTomorrow = false) {
  const today = useToday();
  const now = useMinute();
  const { school, paint, settings } = useStore();
  const { events } = useLocalEvents();
  const { packHints, dayOverrides } = useSchoolExtras();
  const { settings: features } = useSchoolSettings();
  const freeByDay = useMemo(
    () => schoolFreeMap(events, { start: today, end: addDays(today, SCHOOL_LOOKAHEAD) }, settings.localCalendarEnabled),
    [events, today, settings.localCalendarEnabled],
  );
  const hints = isSchoolFeatureEnabled(features, 'pack') ? packHints : undefined;
  const rows = (tomorrow: boolean) => kids.map((kid) => schoolDay(kid, now, tomorrow, marks, freeByDay, hints, dayOverrides));
  const current = rows(false);
  const tomorrow = previewTomorrow && !current.some((day) => day.current || day.next);
  /** The next day after today with lessons for this child: skips weekends, holidays and days off. */
  const nextSchoolDate = (kid: Member) => {
    const day = schoolDay(kid, now, true, marks, freeByDay, undefined, dayOverrides);
    return day.next ? addDays(now, 1) : day.following;
  };
  return { nextSchoolDate, days: tomorrow ? rows(true) : current, tomorrow, current, subjects: subjectMap(school, paint) };
}
