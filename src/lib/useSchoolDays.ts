import { useCallback } from 'react';
import type { DayMarks, Member } from '../types';
import { useStore } from '../store';
import { useMinute, useToday } from './clock';
import { addDays, dayKey, startOfDay } from './dates';
import { useSourceData } from '../modules/dataSources';
import '../modules/registerDataSources';
import { minutes, subjectMap } from './school';
import { NO_DAYS_OFF, SCHOOL_LOOKAHEAD, schoolDay, schoolDayEnd, schoolOffReason } from './schoolDay';
import { isSchoolFeatureEnabled, useSchoolExtras, useSchoolSettings } from './schoolExtras';

/** Render `feed` once: it draws nothing and brings the days off from the calendar. */
export function useSchoolDays(kids: Member[], marks: Map<string, DayMarks>, previewTomorrow = false) {
  const today = useToday();
  const now = useMinute();
  const { school, paint } = useStore();
  const { packHints, dayOverrides } = useSchoolExtras();
  const { settings: features } = useSchoolSettings();
  const { data, feed } = useSourceData('daysOff', { from: today, days: SCHOOL_LOOKAHEAD });
  const freeByDay = data ?? NO_DAYS_OFF;
  const hints = isSchoolFeatureEnabled(features, 'pack') ? packHints : undefined;
  const rows = (tomorrow: boolean) => kids.map((kid) => schoolDay(kid, now, tomorrow, marks, freeByDay, hints, dayOverrides));
  const current = rows(false);
  /** A whole day from its first lesson on, whatever the time is now. */
  const dayAt = (kid: Member, date: Date) => schoolDay(kid, startOfDay(date), false, marks, freeByDay, hints, dayOverrides);
  const tomorrow = previewTomorrow && !current.some((day) => day.current || day.next);
  const endOn = (kid: Member, date: Date) => {
    if (schoolOffReason(kid, date, marks, freeByDay) !== undefined) return null;
    const key = dayKey(date);
    return schoolDayEnd(
      kid,
      date,
      dayOverrides?.find((o) => o.memberId === kid.id && o.date === key),
    );
  };
  /** Whether school (lessons or a trip) is still ahead or running today. */
  const schoolToday = (kid: Member) => {
    const end = endOn(kid, now);
    return end !== null && now.getHours() * 60 + now.getMinutes() < minutes(end);
  };
  /** The next school day after today for this child: skips weekends, holidays and days off, but not trips. */
  const nextSchoolDate = (kid: Member) => {
    for (let i = 1; i < SCHOOL_LOOKAHEAD; i++) {
      const date = addDays(now, i);
      if (endOn(kid, date) !== null) return date;
    }
    return undefined;
  };
  const offOn = useCallback((kid: Member, date: Date) => schoolOffReason(kid, date, marks, freeByDay), [marks, freeByDay]);
  return {
    feed,
    now,
    offOn,
    dayAt,
    schoolToday,
    nextSchoolDate,
    days: tomorrow ? rows(true) : current,
    tomorrow,
    current,
    subjects: subjectMap(school, paint),
  };
}
