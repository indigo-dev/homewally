import { useMemo, type ReactNode } from 'react';
import { useBirthdays } from '../lib/birthdays';
import { parseYmd } from '../lib/dates';

/** What the birthdays offer to others: who has their birthday on a day. */
export default function BirthdaysSource({ date, children }: { date: string; children: (data: string[] | null) => ReactNode }) {
  const { birthdays } = useBirthdays();
  const names = useMemo(() => {
    const day = parseYmd(date);
    return birthdays.filter((b) => b.month === day.getMonth() + 1 && b.day === day.getDate()).map((b) => b.name);
  }, [birthdays, date]);
  return <>{children(names)}</>;
}
