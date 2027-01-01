import { memo, useMemo } from 'react';
import { useStore } from '../store';
import { addDays, addMonths, dayKey, fmt, startOfDay, startOfMonth, startOfWeek, weekdayNames, YEAR_BUF_ROWS } from '../lib/dates';
import { useSize } from '../lib/hooks';
import { markClass, useLongPressCreate, useSnapScroll, type ViewProps } from './common';
import { useLanguage } from '../i18n';
import type { Member } from '../types';

const dayAt = (target: EventTarget) => {
  const ms = (target as HTMLElement).closest<HTMLElement>('.year-day')?.dataset.at;
  return ms ? new Date(Number(ms)) : null;
};

interface Props extends ViewProps {
  yearCols?: number;
}

export const YearView = memo(function YearView({
  date,
  now,
  events,
  onOpen,
  marks,
  onAnchorChange,
  onLiveDate,
  onCreateEvent,
  yearCols = 4,
}: Props) {
  const { settings, memberById } = useStore();
  const language = useLanguage();
  const cols = yearCols;
  const visRows = 12 / cols;
  const totalRows = YEAR_BUF_ROWS + visRows + YEAR_BUF_ROWS;
  const anchorMonth = useMemo(() => startOfMonth(date), [date]);
  const bufStart = useMemo(() => addMonths(anchorMonth, -YEAR_BUF_ROWS * cols), [anchorMonth, cols]);
  const [yearRef, size] = useSize<HTMLDivElement>();
  const rowH = Math.max(cols === 1 ? 360 : 192, size.height / visRows);
  const dayPress = useLongPressCreate(onCreateEvent);

  useSnapScroll({
    ref: yearRef,
    axis: 'y',
    before: YEAR_BUF_ROWS,
    stepPx: rowH,
    edgeMargin: 2,
    anchorKey: `${anchorMonth.getTime()}|${cols}`,
    onShift: (deltaRows) => onAnchorChange?.(addMonths(anchorMonth, deltaRows * cols)),
    onLiveShift: (deltaRows) => onLiveDate?.(deltaRows === 0 ? null : addMonths(anchorMonth, deltaRows * cols)),
  });

  // everything a month needs, as plain text: unchanged months keep their picture
  const months = useMemo(() => {
    const people = new Map<string, string[]>();
    for (const e of events) {
      let d = startOfDay(e.start);
      // guard: long events are capped to 62 days
      for (let i = 0; d < e.end && i < 62; i++, d = addDays(d, 1)) {
        const k = dayKey(d);
        const arr = people.get(k) ?? [];
        for (const id of e.memberIds) if (arr.length < 4 && !arr.includes(id)) arr.push(id);
        people.set(k, arr);
      }
    }
    const map = new Map<string, string>();
    for (let i = 0; i < totalRows * cols; i++) {
      const first = addMonths(bufStart, i);
      const month = dayKey(first).slice(0, -2);
      const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      const days: string[] = [];
      for (let n = 1; n <= count; n++) {
        // five years of days: counting is much cheaper than a date for each of them
        const k = month + String(n).padStart(2, '0');
        const mk = marks.get(k);
        const names = [...(mk?.publicNames ?? []), ...(mk?.schoolNames ?? [])].join(', ');
        days.push([(people.get(k) ?? []).join(' '), markClass(mk), names].join('\t'));
      }
      map.set(dayKey(first), days.join('\n'));
    }
    return map;
  }, [events, marks, bufStart, totalRows, cols]);

  return (
    <div
      className="year"
      ref={yearRef}
      onPointerDown={(e) => {
        const d = dayAt(e.target);
        if (d) dayPress.onPointerDown(d, e);
      }}
      onPointerMove={dayPress.onPointerMove}
      onPointerUp={dayPress.onPointerUp}
      onPointerCancel={dayPress.onPointerCancel}
      onPointerLeave={dayPress.onPointerLeave}
      onContextMenu={dayPress.onContextMenu}
      onClick={(e) => {
        const d = dayAt(e.target);
        if (d && !dayPress.shouldIgnoreClick()) onOpen('day', d);
      }}
    >
      {Array.from({ length: totalRows }, (_, r) => {
        const rowStart = addMonths(bufStart, r * cols);
        return (
          <div
            key={rowStart.toISOString()}
            className="year-row"
            style={{ height: rowH, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }, (_, c) => {
              const first = addMonths(rowStart, c);
              const key = dayKey(first);
              const inMonth = now.getFullYear() === first.getFullYear() && now.getMonth() === first.getMonth();
              return (
                <Month
                  key={key}
                  first={first}
                  days={months.get(key) ?? NO_DAYS}
                  today={inMonth ? now.getDate() : 0}
                  weekStartsOn={settings.weekStartsOn}
                  language={language}
                  memberById={memberById}
                  onOpen={onOpen}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
});

const NO_DAYS = '';

interface MonthProps {
  first: Date;
  /** one line per day: people, mark, names of the holidays */
  days: string;
  /** 0 unless today is in this month */
  today: number;
  weekStartsOn: 0 | 1;
  language: string;
  memberById: Map<string, Member>;
  onOpen: ViewProps['onOpen'];
}

const Month = memo(
  function Month({ first, days, today, weekStartsOn, memberById, onOpen }: MonthProps) {
    const blanks = Math.round((first.getTime() - startOfWeek(first, weekStartsOn).getTime()) / 86_400_000);
    const dayOf = (i: number) => new Date(first.getFullYear(), first.getMonth(), i + 1);
    return (
      <div className={`year-month ${today ? 'current' : ''}`}>
        <button className="year-title" onClick={() => onOpen('month', first)}>
          {fmt(first, { month: 'long' })}
          {first.getMonth() === 0 ? ` ${first.getFullYear()}` : ''}
        </button>
        <div className="year-grid">
          {weekdayNames(weekStartsOn, 'narrow').map((n, i) => (
            <div key={'h' + i} className="year-wd">
              {n}
            </div>
          ))}
          {days.split('\n').map((line, i) => {
            const [ids = '', mark = '', names = ''] = line.split('\t');
            return (
              <button
                key={i}
                data-at={dayOf(i).getTime()}
                className={`year-day ${i + 1 === today ? 'today' : ''} ${mark}`}
                style={i === 0 && blanks ? { gridColumnStart: blanks + 1 } : undefined}
                title={names || undefined}
              >
                <span>{i + 1}</span>
                <span className="year-dots">
                  {ids
                    .split(' ')
                    .filter(Boolean)
                    .map((id) => (
                      <span key={id} className="dot" style={{ background: memberById.get(id)?.color }} />
                    ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  },
  (a, b) =>
    a.first.getTime() === b.first.getTime() &&
    a.days === b.days &&
    a.today === b.today &&
    a.weekStartsOn === b.weekStartsOn &&
    a.language === b.language &&
    a.memberById === b.memberById &&
    a.onOpen === b.onOpen,
);
