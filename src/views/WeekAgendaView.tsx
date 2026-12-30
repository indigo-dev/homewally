import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { addDays, dayKey, fmt, isSameDay, overlaps, startOfDay } from '../lib/dates';
import { t, useLanguage } from '../i18n';
import { AgendaView } from './AgendaView';
import type { ViewProps } from './common';

/** Week on narrow tablets (DESIGN_SYSTEM §5): a strip with all seven days above their agenda, instead of seven unreadable columns. */
export const WeekAgendaView = memo(function WeekAgendaView({ jumpNonce, ...props }: ViewProps & { jumpNonce: number }) {
  const { date, now, events } = props;
  useLanguage(); // memo: re-render on a language change, too
  const ref = useRef<HTMLDivElement>(null);
  const start = startOfDay(date).getTime();
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = addDays(new Date(start), i);
        return { d, count: events.filter((e) => overlaps(e.start, e.end, d, addDays(d, 1))).length };
      }),
    [start, events],
  );

  const show = (key: string, smooth: boolean) => {
    const list = ref.current?.querySelector<HTMLElement>('.agenda');
    const day = list?.querySelector<HTMLElement>(`[data-day="${key}"]`);
    if (!list || !day) return;
    const calm = !smooth || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollBy({ top: day.getBoundingClientRect().top - list.getBoundingClientRect().top, behavior: calm ? 'auto' : 'smooth' });
  };

  // Another week or "Today" starts at today if it is part of the week, otherwise at the first day.
  const today = dayKey(now);
  useLayoutEffect(() => {
    const first = new Date(start);
    show(now >= first && now < addDays(first, 7) ? today : dayKey(first), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, today, jumpNonce]);

  return (
    <div ref={ref} className="week-agenda">
      <div className="week-strip">
        {days.map(({ d, count }) => {
          const isToday = isSameDay(d, now);
          return (
            <button
              key={dayKey(d)}
              type="button"
              className={`week-strip-day ${isToday ? 'today' : ''}`}
              aria-current={isToday ? 'date' : undefined}
              aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${t('calendar.count', { n: count })}`}
              onClick={() => show(dayKey(d), true)}
            >
              <span>{fmt(d, { weekday: 'short' })}</span>
              <strong>{d.getDate()}</strong>
              <span className="week-strip-dots" aria-hidden>
                {Array.from({ length: Math.min(count, 4) }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <AgendaView {...props} span={7} />
    </div>
  );
});
