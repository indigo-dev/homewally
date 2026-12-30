import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addDays } from '../lib/dates';
import { filterCalendarEvents, useEvents } from '../lib/events';
import { proxyOf } from '../lib/icsFetch';
import { useStore } from '../store';
import type { AgendaEntry } from '../modules/dataSources';

const EVERYONE: ReadonlySet<string> = new Set();

/** What the calendar offers to others: the entries of some days, as the calendar itself shows them for everyone. */
export default function EventsSource({
  from,
  days,
  children,
}: {
  from: Date;
  days: number;
  children: (data: AgendaEntry[] | null) => ReactNode;
}) {
  const { settings, members, memberById, calendars } = useStore();
  const range = useMemo(() => ({ start: from, end: addDays(from, days) }), [from, days]);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNonce((n) => n + 1), settings.refreshMinutes * 60_000);
    return () => clearInterval(timer);
  }, [settings.refreshMinutes]);
  const { events } = useEvents(range, members, calendars, proxyOf(settings), nonce);
  const entries = useMemo(
    () =>
      filterCalendarEvents(events, EVERYONE, memberById).map((event) => ({ ...event, color: memberById.get(event.memberIds[0])?.color })),
    [events, memberById],
  );
  return <>{children(entries)}</>;
}
