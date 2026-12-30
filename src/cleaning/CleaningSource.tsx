import { useMemo, type ReactNode } from 'react';
import { cleaningStore, daysUntilDue } from '../lib/cleaning';
import { useToday } from '../lib/clock';
import { usePersisted } from '../lib/persisted';
import type { CleaningDue } from '../modules/dataSources';

/** What the cleaning plan offers to others: what is due. */
export default function CleaningSource({ children }: { children: (data: CleaningDue | null) => ReactNode }) {
  const { tasks } = usePersisted(cleaningStore);
  const today = useToday();
  const offer = useMemo(() => {
    const active = tasks.filter((task) => task.active);
    const due = active.filter((task) => daysUntilDue(task.dueDate, today) <= 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return { due: due.length, total: active.length, next: due.slice(0, 2).map(({ id, title }) => ({ id, title })) };
  }, [tasks, today]);
  return <>{children(offer)}</>;
}
