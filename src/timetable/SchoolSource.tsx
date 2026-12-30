import { useMemo, type ReactNode } from 'react';
import { addDays } from '../lib/dates';
import { useHolidayMarks } from '../lib/holidays';
import { subjectMap } from '../lib/school';
import { schoolHoursByDay } from '../lib/schoolDay';
import { useSchoolExtras } from '../lib/schoolExtras';
import { useSourceData, type SchoolHours } from '../modules/dataSources';
import { useStore } from '../store';

/** What the timetable offers to others: when which child has school. */
export default function SchoolSource({
  from,
  days,
  children,
}: {
  from: Date;
  days: number;
  children: (data: ReadonlyMap<string, SchoolHours[]> | null) => ReactNode;
}) {
  const { members, school, paint, settings } = useStore();
  const { dayOverrides } = useSchoolExtras();
  const range = useMemo(() => ({ start: from, end: addDays(from, days) }), [from, days]);
  const { marks } = useHolidayMarks(range, settings.holidays);
  const { data: daysOff, feed } = useSourceData('daysOff', { from, days });
  const hours = useMemo(
    () => schoolHoursByDay(members, from, days, marks, daysOff ?? undefined, dayOverrides, subjectMap(school, paint)),
    [members, from, days, marks, daysOff, dayOverrides, school, paint],
  );
  return (
    <>
      {feed}
      {children(hours)}
    </>
  );
}
