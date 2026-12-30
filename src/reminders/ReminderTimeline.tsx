import { useId, useMemo } from 'react';
import { t } from '../i18n';
import { addDays, dayKey, fmt } from '../lib/dates';
import { reminderOn, type ReminderItem } from '../lib/reminders';

const WEEKS = 104;

/** Pulls the view through the next two years. Looking ahead never changes anything. */
export function ReminderTimeline({
  items,
  today,
  weeks,
  onChange,
}: {
  items: readonly ReminderItem[];
  today: Date;
  weeks: number;
  onChange: (weeks: number) => void;
}) {
  const id = useId();
  const date = addDays(today, weeks * 7);
  const label = fmt(date, { day: 'numeric', month: 'short', year: 'numeric' });

  /** Weeks in which something wakes up, with the number of reminders. */
  const wakes = useMemo(() => {
    const out = new Map<number, number>();
    for (const item of items) {
      let last = '';
      for (let w = 0; w <= WEEKS; w++) {
        const at = reminderOn(item, addDays(today, w * 7), today);
        if (!at) break;
        if (at.awake && at.dueDate !== last) {
          last = at.dueDate;
          if (w) out.set(w, (out.get(w) ?? 0) + 1);
        }
      }
    }
    return [...out];
  }, [items, today]);

  const marks = useMemo(() => {
    const out: { at: number; text: string; year: boolean }[] = [];
    const end = dayKey(addDays(today, WEEKS * 7));
    for (let i = 1; i < 25; i++) {
      const month = new Date(today.getFullYear(), today.getMonth() + i, 1);
      if (month.getMonth() % 3 || dayKey(month) >= end) continue;
      const at = Math.round((month.getTime() - today.getTime()) / 86_400_000) / (WEEKS * 7);
      if (at < 0.05 || at > 0.95) continue;
      const year = month.getMonth() === 0;
      out.push({ at, year, text: year ? String(month.getFullYear()) : fmt(month, { month: 'short' }) });
    }
    return out;
  }, [today]);

  return (
    <div className="rm-time">
      <label htmlFor={id}>{t('reminders.lookAhead')}</label>
      <div className="rm-time-track">
        <span className="rm-time-dots" aria-hidden>
          {wakes.map(([w, n]) => (
            <i key={w} className={w <= weeks ? 'past' : ''} style={{ left: `${(w / WEEKS) * 100}%`, height: 6 + Math.min(n, 3) * 4 }} />
          ))}
        </span>
        <input
          id={id}
          type="range"
          min={0}
          max={WEEKS}
          step={1}
          value={weeks}
          aria-valuetext={weeks ? label : t('common.today')}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="rm-time-marks" aria-hidden>
          {marks.map((m) => (
            <span key={m.at} className={m.year ? 'rm-year' : ''} style={{ left: `${m.at * 100}%` }}>
              {m.text}
            </span>
          ))}
        </span>
      </div>
      <button type="button" className="btn" disabled={!weeks} onClick={() => onChange(0)}>
        {t('common.today')}
      </button>
    </div>
  );
}
