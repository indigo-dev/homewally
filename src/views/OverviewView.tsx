import { memo, useCallback, useLayoutEffect, useMemo, type RefObject } from 'react';
import { useStore } from '../store';
import { addDays, fmt, fmtTime, isoWeek, MONTH_BUF_WEEKS, MONTH_VISIBLE_WEEKS, startOfDay, startOfWeek, weekdayNames } from '../lib/dates';
import { dayDots, type OverviewOpen } from '../lib/calendarWeek';
import { useSize } from '../lib/hooks';
import type { TapeShape } from '../lib/tapeShape';
import type { CalEvent, Member } from '../types';
import { t, useLanguage } from '../i18n';
import { markClass, membersOf, useLongPressCreate, type ViewProps } from './common';
import { AllDayChip } from './AllDayChip';
import { LocalMark } from '../components/Icon';
import { OpenWeek } from './OpenWeek';
import { OPEN_HEAD, peopleBand, TAPE_WEEKS, useTapeWeeks, type TapeWeek } from './tapeWeeks';
import { useWeekTape } from './useWeekTape';
import './overview.css';

export interface OverviewProps extends ViewProps {
  open: OverviewOpen;
  onOpenChange: (open: OverviewOpen) => void;
  jumpNonce: number;
  /** the frame calls it before a change of its own that should be seen moving */
  prepareRef: RefObject<(() => void) | null>;
  onOpenTimetable?: (memberId: string) => void;
}

const CHIP_H = 22;

/** The whole month as a band of weeks. One week is unfolded with a row per person, the others stay in sight as slim lines. */
export const OverviewView = memo(function OverviewView({
  date,
  now,
  events,
  onEvent,
  onOpen,
  marks,
  onAnchorChange,
  onLiveDate,
  onCreateEvent,
  open,
  onOpenChange,
  jumpNonce,
  prepareRef,
  onOpenTimetable,
}: OverviewProps) {
  const { settings, members, memberById, selectedIds } = useStore();
  useLanguage();
  const first = useMemo(() => startOfWeek(date, settings.weekStartsOn), [date, settings.weekStartsOn]);
  const weeks = useTapeWeeks(first, events, marks);
  const [ref, size] = useSize<HTMLDivElement>();
  const people = useMemo(() => (selectedIds.size ? members.filter((m) => selectedIds.has(m.id)) : members), [members, selectedIds]);
  const press = useLongPressCreate(onCreateEvent);

  const openMs = open.week ? startOfWeek(open.week, settings.weekStartsOn).getTime() : null;
  const openIdx = openMs === null ? -1 : weeks.findIndex((w) => w.start.getTime() === openMs);
  const H = size.height;
  const slim = Math.min(68, Math.max(48, Math.round(H * 0.085)));
  const base = openMs === null ? Math.max(64, Math.floor(H / MONTH_VISIBLE_WEEKS)) : slim;
  const openH = Math.max(H - 4 * slim, OPEN_HEAD + Math.max(1, people.length) * 46);
  const shape: TapeShape = { base: H > 0 ? base : 96, openIdx, openH };

  const prepare = useWeekTape({
    ref,
    first,
    before: MONTH_BUF_WEEKS,
    total: TAPE_WEEKS,
    shape,
    openWeek: openMs,
    viewH: H,
    jump: jumpNonce,
    onShift: (n) => {
      onLiveDate?.(null);
      onAnchorChange?.(addDays(first, n * 7));
    },
    onLive: (n) => onLiveDate?.(n === 0 ? null : addDays(first, n * 7)),
  });
  useLayoutEffect(() => {
    prepareRef.current = prepare;
    return () => {
      prepareRef.current = null;
    };
  }, [prepare, prepareRef]);

  const unfold = useCallback(
    (week: Date | null, day: Date | null = null) => {
      prepare();
      onOpenChange({ week, day });
    },
    [prepare, onOpenChange],
  );
  const close = useCallback(() => unfold(null), [unfold]);
  const toggleDay = useCallback((day: Date | null) => onOpenChange({ week: open.week, day }), [onOpenChange, open.week]);

  const today = startOfDay(now).getTime();
  const dayAt = (target: EventTarget | null) => {
    const ms = Number((target as HTMLElement | null)?.closest<HTMLElement>('[data-at]')?.dataset.at);
    return ms ? new Date(ms) : null;
  };

  return (
    <div className="month overview">
      <div className="month-head">
        <div className="month-wk" />
        {weekdayNames(settings.weekStartsOn).map((n) => (
          <div key={n}>{n}</div>
        ))}
      </div>
      <div
        className="ov-tape"
        ref={ref}
        onPointerDown={(e) => {
          const d = dayAt(e.target);
          if (d) press.onPointerDown(d, e);
        }}
        onPointerMove={press.onPointerMove}
        onPointerUp={press.onPointerUp}
        onPointerCancel={press.onPointerCancel}
        onPointerLeave={press.onPointerLeave}
        onContextMenu={press.onContextMenu}
        onClickCapture={(e) => {
          // the click that ends a long press belongs to the new entry, not to the week below it
          if (!press.shouldIgnoreClick()) return;
          e.stopPropagation();
          e.preventDefault();
        }}
      >
        {weeks.map((week, i) =>
          i === openIdx ? (
            <OpenWeek
              key={week.start.getTime()}
              week={week}
              height={openH}
              width={size.width}
              people={people}
              day={open.day}
              today={today}
              onDay={toggleDay}
              onClose={close}
              onEvent={onEvent}
              onOpen={onOpen}
              onOpenTimetable={onOpenTimetable}
            />
          ) : (
            <WeekLine
              key={week.start.getTime()}
              week={week}
              height={shape.base}
              whole={openMs === null}
              today={today >= week.start.getTime() && today < addDays(week.start, 7).getTime() ? today : 0}
              memberById={memberById}
              onUnfold={unfold}
              onEvent={onEvent}
            />
          ),
        )}
      </div>
    </div>
  );
});

interface LineProps {
  week: TapeWeek;
  height: number;
  /** no week is open: every row has room for titles */
  whole: boolean;
  /** 0 unless today is in this week */
  today: number;
  memberById: Map<string, Member>;
  onUnfold: (week: Date | null, day?: Date | null) => void;
  onEvent: (e: CalEvent) => void;
}

/** A week that is not open. Unchanged weeks keep their picture when the tape is extended or something else changes. */
const WeekLine = memo(
  function WeekLine({ week, height, whole, today, memberById, onUnfold, onEvent }: LineProps) {
    const { start, plan } = week;
    const room = Math.max(1, Math.floor((height - 38) / CHIP_H));
    const bars = whole ? [] : plan.spans.slice(0, 1);
    return (
      <div className={`ov-row month-row ${whole ? 'is-whole' : 'is-line'}`} style={{ height }}>
        <button className="month-wk" onClick={() => onUnfold(start)} aria-label={t('calendar.openWeek', { week: isoWeek(start) })}>
          {isoWeek(start)}
        </button>
        {plan.days.map((day, i) => {
          const d = addDays(start, i);
          const mk = week.marks[i];
          const label = [fmt(d, { dateStyle: 'full' }), t('calendar.count', { n: day.main.length }), ...(mk?.publicNames ?? [])].join(
            ' · ',
          );
          const cls = `month-cell ${d.getMonth() % 2 ? 'odd' : ''} ${d.getTime() === today ? 'today' : ''} ${markClass(mk)}`;
          if (!whole)
            return (
              <button key={i} className={cls} data-at={d.getTime()} aria-label={label} onClick={() => onUnfold(start)}>
                <span className="month-dn">{d.getDate()}</span>
                <span className="ov-dots" aria-hidden>
                  {dayDots(plan, i)
                    .slice(0, 5)
                    .map((id) => (
                      <i key={id ?? '*'} style={{ background: (id && memberById.get(id)?.color) || 'var(--muted)' }} />
                    ))}
                </span>
                {d.getDate() === 1 && <span className="month-first">{fmt(d, { month: 'short' })}</span>}
              </button>
            );
          const holiday = mk?.publicNames.join(', ');
          const school = mk?.schoolNames.length && (i === 0 || !week.marks[i - 1]?.schoolNames.length) ? mk.schoolNames.join(', ') : '';
          const labels = Number(!!holiday) + Number(!!school);
          const free = Math.max(1, room - labels);
          const shown = day.main.length > free ? day.main.slice(0, Math.max(0, free - 1)) : day.main;
          return (
            <div key={i} className={cls} data-at={d.getTime()} onClick={() => onUnfold(start)}>
              <button className="month-dayhead" aria-label={label}>
                <span className="month-dn">{d.getDate()}</span>
                {d.getDate() === 1 && <span className="month-first">{fmt(d, { month: 'short' })}</span>}
                {day.aside.length > 0 && (
                  <span className="ov-plus" title={t('calendar.asideCount', { n: day.aside.length })}>
                    +{day.aside.length}
                  </span>
                )}
              </button>
              <div className="month-events">
                {holiday && <div className="hol-label">{holiday}</div>}
                {school && <div className="hol-label school">{school}</div>}
                {shown.map((e) => {
                  const ms = membersOf(e, memberById);
                  const pick = () => onEvent(e);
                  return e.allDay ? (
                    <span key={e.key} onClick={(ev) => ev.stopPropagation()}>
                      <AllDayChip e={e} members={ms} onClick={pick} />
                    </span>
                  ) : (
                    <button
                      key={e.key}
                      className={`chip-event ${e.localId ? 'local' : ''}`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        pick();
                      }}
                    >
                      <span className="dots">
                        {ms.map((m) => (
                          <span key={m.id} className="dot" style={{ background: m.color }} />
                        ))}
                      </span>
                      <span className="t">{fmtTime(e.start)}</span>
                      {e.localId && <LocalMark title={t('calendar.local.badge')} />}
                      <span className="n">{e.title}</span>
                    </button>
                  );
                })}
                {day.main.length > shown.length && (
                  <button
                    className="more"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onUnfold(start, d);
                    }}
                  >
                    {t('calendar.moreEvents', { n: day.main.length - shown.length })}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {bars.map(({ e, from, to }) => (
          <span
            key={e.key}
            className="ov-bar"
            aria-hidden
            style={{ gridColumn: `${from + 2} / ${to + 3}`, background: peopleBand(membersOf(e, memberById), 90) }}
          >
            {e.title}
          </span>
        ))}
      </div>
    );
  },
  (a, b) =>
    a.week.sig === b.week.sig &&
    a.week.start.getTime() === b.week.start.getTime() &&
    a.height === b.height &&
    a.whole === b.whole &&
    a.today === b.today &&
    a.memberById === b.memberById &&
    a.onUnfold === b.onUnfold &&
    a.onEvent === b.onEvent,
);
