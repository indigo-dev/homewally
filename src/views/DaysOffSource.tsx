import { useMemo, type ReactNode } from 'react';
import { addDays } from '../lib/dates';
import { schoolFreeMap, useLocalEvents } from '../lib/localEvents';
import { useStore } from '../store';
import type { DaysOff } from '../modules/dataSources';

/** What the calendar offers to others: days that somebody marked as free of school. */
export default function DaysOffSource({
  from,
  days,
  children,
}: {
  from: Date;
  days: number;
  children: (data: DaysOff | null) => ReactNode;
}) {
  const { localCalendarEnabled } = useStore().settings;
  const { events } = useLocalEvents();
  const free = useMemo(
    () => schoolFreeMap(events, { start: from, end: addDays(from, days) }, localCalendarEnabled),
    [events, from, days, localCalendarEnabled],
  );
  return <>{children(free)}</>;
}
