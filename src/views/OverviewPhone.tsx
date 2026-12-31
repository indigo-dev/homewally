import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { t, useLanguage } from '../i18n';
import { dayDots } from '../lib/calendarWeek';
import { addDays, dayKey, fmt, isoWeek, MONTH_BUF_WEEKS, startOfDay, startOfWeek, weekdayNames } from '../lib/dates';
import { calm } from '../lib/flight';
import { useSize } from '../lib/hooks';
import type { Member } from '../types';
import { AgendaView } from './AgendaView';
import { markClass } from './common';
import type { OverviewProps } from './OverviewView';
import { TAPE_WEEKS, useTapeWeeks, type TapeWeek } from './tapeWeeks';
import { useWeekTape } from './useWeekTape';
import './overview.css';

const ROW = 48;

/** The overview on narrow screens: the month small on top, the chosen week as a list below. Both follow each other. */
export const OverviewPhone = memo(function OverviewPhone({ open, onOpenChange, jumpNonce, ...view }: OverviewProps) {
  const { date, now, events, marks, onAnchorChange, onLiveDate } = view;
  const { settings, memberById } = useStore();
  useLanguage();
  const first = useMemo(() => startOfWeek(date, settings.weekStartsOn), [date, settings.weekStartsOn]);
  const weeks = useTapeWeeks(first, events, marks);
  const [ref, size] = useSize<HTMLDivElement>();
  const list = useRef<HTMLDivElement>(null);
  /** the day at the top of the list */
  const [at, setAt] = useState<string | null>(null);

  const weekMs = startOfWeek(open.week ?? date, settings.weekStartsOn).getTime();
  const week = useMemo(() => new Date(weekMs), [weekMs]);
  const today = dayKey(now);
  const inWeek = now >= week && now < addDays(week, 7);
  const target = open.day ? dayKey(open.day) : inWeek ? today : dayKey(week);

  useWeekTape({
    ref,
    first,
    before: MONTH_BUF_WEEKS,
    total: TAPE_WEEKS,
    shape: { base: ROW, openIdx: -1, openH: 0 },
    openWeek: null,
    viewH: size.height,
    jump: jumpNonce,
    onShift: (n) => {
      onLiveDate?.(null);
      onAnchorChange?.(addDays(first, n * 7));
    },
    onLive: (n) => onLiveDate?.(n === 0 ? null : addDays(first, n * 7)),
  });

  // the month leads: a tapped day comes to the top of the list
  const scrollTo = useCallback((key: string, smooth: boolean) => {
    const box = list.current?.querySelector<HTMLElement>('.agenda');
    const day = box?.querySelector<HTMLElement>(`[data-day="${key}"]`);
    if (!box || !day) return;
    const top = box.scrollTop + day.getBoundingClientRect().top - box.getBoundingClientRect().top;
    box.scrollTo({ top, behavior: smooth && !calm() ? 'smooth' : 'auto' });
  }, []);
  const shownWeek = useRef(0);
  useLayoutEffect(() => {
    scrollTo(target, shownWeek.current === weekMs);
    shownWeek.current = weekMs;
  }, [scrollTo, target, weekMs, jumpNonce, open.day]);

  // … and the list answers: its uppermost day lights up in the month
  useEffect(() => {
    const box = list.current?.querySelector<HTMLElement>('.agenda');
    if (!box) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      // the whole week fits: there is nothing to follow
      if (box.scrollHeight <= box.clientHeight + 1) {
        setAt(null);
        return;
      }
      const line = box.getBoundingClientRect().top + 40;
      const days = [...box.querySelectorAll<HTMLElement>('[data-day]')];
      const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 2 && box.scrollTop > 0;
      const day = end ? undefined : days.find((d) => d.getBoundingClientRect().bottom > line);
      if (day) setAt(day.dataset.day ?? null);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(read);
    };
    raf = window.requestAnimationFrame(read);
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      box.removeEventListener('scroll', onScroll);
    };
  }, [weekMs]);

  const pick = useCallback((w: Date, d: Date) => onOpenChange({ week: w, day: d }), [onOpenChange]);

  return (
    <div className="month overview overview-phone">
      <div className="month-head">
        <div className="month-wk" />
        {weekdayNames(settings.weekStartsOn).map((n) => (
          <div key={n}>{n}</div>
        ))}
      </div>
      <div className="ov-tape" ref={ref}>
        {weeks.map((w) => {
          const mine = w.start.getTime() === weekMs;
          return (
            <MiniWeek
              key={w.start.getTime()}
              week={w}
              open={mine}
              at={mine ? (at ?? target) : ''}
              today={today}
              memberById={memberById}
              onPick={pick}
            />
          );
        })}
      </div>
      <div className="week-agenda" ref={list}>
        <AgendaView {...view} date={week} span={7} />
      </div>
    </div>
  );
});

interface MiniProps {
  week: TapeWeek;
  open: boolean;
  at: string;
  today: string;
  memberById: Map<string, Member>;
  onPick: (week: Date, day: Date) => void;
}

const MiniWeek = memo(
  function MiniWeek({ week, open, at, today, memberById, onPick }: MiniProps) {
    return (
      <div className={`ov-row month-row is-mini ${open ? 'is-picked' : ''}`} style={{ height: ROW }}>
        <span className="month-wk" aria-hidden>
          {isoWeek(week.start)}
        </span>
        {week.plan.days.map((day, i) => {
          const d = startOfDay(addDays(week.start, i));
          const key = dayKey(d);
          return (
            <button
              key={i}
              className={`month-cell ${d.getMonth() % 2 ? 'odd' : ''} ${key === today ? 'today' : ''} ${key === at ? 'at' : ''} ${markClass(week.marks[i])}`}
              aria-label={`${fmt(d, { dateStyle: 'full' })} · ${t('calendar.count', { n: day.main.length })}`}
              aria-pressed={key === at}
              onClick={() => onPick(week.start, d)}
            >
              <span className="month-dn">{d.getDate()}</span>
              <span className="ov-dots" aria-hidden>
                {dayDots(week.plan, i)
                  .slice(0, 4)
                  .map((id) => (
                    <i key={id ?? '*'} style={{ background: (id && memberById.get(id)?.color) || 'var(--muted)' }} />
                  ))}
              </span>
            </button>
          );
        })}
      </div>
    );
  },
  (a, b) =>
    a.week.sig === b.week.sig &&
    a.week.start.getTime() === b.week.start.getTime() &&
    a.open === b.open &&
    a.at === b.at &&
    a.today === b.today &&
    a.memberById === b.memberById &&
    a.onPick === b.onPick,
);
