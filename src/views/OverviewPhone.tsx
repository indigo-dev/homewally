import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { t, useLanguage } from '../i18n';
import { dayDots } from '../lib/calendarWeek';
import { addDays, dayKey, fmt, isoWeek, MONTH_BUF_WEEKS, parseYmd, startOfDay, startOfWeek, weekdayNames } from '../lib/dates';
import { calm } from '../lib/flight';
import { useSize } from '../lib/hooks';
import type { Member } from '../types';
import { AgendaView } from './AgendaView';
import { markClass } from './common';
import type { OverviewProps } from './OverviewView';
import { TAPE_WEEKS, useTapeWeeks, type TapeWeek } from './tapeWeeks';
import { useDayList } from './useDayList';
import { useWeekTape } from './useWeekTape';
import './overview.css';

const ROW = 48;

/** The overview on narrow screens: the month small on top, all days as an endless list below. Both follow each other. */
export const OverviewPhone = memo(function OverviewPhone({ open, onOpenChange, jumpNonce, ...view }: OverviewProps) {
  const { date, now, events, marks, onAnchorChange, onLiveDate } = view;
  const { settings, memberById } = useStore();
  useLanguage();
  const first = useMemo(() => startOfWeek(date, settings.weekStartsOn), [date, settings.weekStartsOn]);
  const weeks = useTapeWeeks(first, events, marks);
  const [ref, size] = useSize<HTMLDivElement>();
  const list = useRef<HTMLDivElement>(null);
  /** a tap leads to its day even if the list is already somewhere on it */
  const [taps, setTaps] = useState(0);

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

  // the month leads: a tapped day comes to the top of the list … and the list answers: its uppermost day lights up
  const onDay = useCallback(
    (key: string) => {
      const day = parseYmd(key);
      onOpenChange({ week: startOfWeek(day, settings.weekStartsOn), day });
    },
    [onOpenChange, settings.weekStartsOn],
  );
  const loadedMs = weeks[0].start.getTime();
  const loaded = useMemo(() => ({ from: new Date(loadedMs), weeks: TAPE_WEEKS }), [loadedMs]);
  const content = useMemo(() => ({ events, marks }), [events, marks]);
  const days = useDayList({ ref: list, week, target, jump: jumpNonce + taps, loaded, content, onDay });

  // the month moves along row by row, so that the week of the list and the next one stay in sight
  const height = size.height;
  /** where the month is on its way to */
  const heading = useRef<{ row: number; jump: number; loadedMs: number } | null>(null);
  const follow = useCallback(() => {
    const tape = ref.current;
    if (!tape || height <= 0) return;
    const row = Math.round((weekMs - loadedMs) / (7 * 86_400_000));
    const way = heading.current;
    const top = way && way.jump === jumpNonce && way.loadedMs === loadedMs ? way.row : tape.scrollTop / ROW;
    const goal = Math.min(row, Math.max(top, row - Math.max(0, Math.floor(height / ROW) - 2)));
    if (Math.abs(goal - top) < 0.05) return;
    heading.current = { row: goal, jump: jumpNonce, loadedMs };
    tape.scrollTo({ top: goal * ROW, behavior: Math.abs(goal - top) > 3 || calm() ? 'auto' : 'smooth' });
  }, [ref, weekMs, loadedMs, height, jumpNonce]);
  useEffect(follow, [follow]);
  useEffect(() => {
    const tape = ref.current;
    if (!tape) return;
    const byHand = () => {
      heading.current = null;
    };
    const arrived = () => {
      if (!heading.current) return;
      heading.current = null;
      follow();
    };
    tape.addEventListener('scrollend', arrived, { passive: true });
    tape.addEventListener('touchstart', byHand, { passive: true });
    tape.addEventListener('wheel', byHand, { passive: true });
    return () => {
      tape.removeEventListener('scrollend', arrived);
      tape.removeEventListener('touchstart', byHand);
      tape.removeEventListener('wheel', byHand);
    };
  }, [ref, follow]);

  const pick = useCallback(
    (w: Date, d: Date) => {
      setTaps((n) => n + 1);
      onOpenChange({ week: w, day: d });
    },
    [onOpenChange],
  );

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
              at={mine ? target : ''}
              today={today}
              memberById={memberById}
              onPick={pick}
            />
          );
        })}
      </div>
      <div className="week-agenda" ref={list}>
        <AgendaView {...view} date={days.from} span={days.days} />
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
