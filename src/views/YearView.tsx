import { memo, useMemo } from 'react';
import { useStore } from '../store';
import {
  addDays,
  addMonths,
  dayKey,
  fmt,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  weekdayNames,
  YEAR_BUF_ROWS,
} from '../lib/dates';
import { useSize } from '../lib/hooks';
import { markClass, useLongPressCreate, useSnapScroll, type ViewProps } from './common';
import { useLanguage } from '../i18n';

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
  useLanguage();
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

  // dayKey -> ordered member ids with events that day
  const busy = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const e of events) {
      let d = startOfDay(e.start);
      // guard: long events are capped to 62 days
      for (let i = 0; d < e.end && i < 62; i++, d = addDays(d, 1)) {
        const k = dayKey(d);
        const arr = map.get(k) ?? [];
        for (const id of e.memberIds) if (!arr.includes(id)) arr.push(id);
        map.set(k, arr);
      }
    }
    return map;
  }, [events]);

  const names = weekdayNames(settings.weekStartsOn, 'narrow');

  return (
    <div className="year" ref={yearRef}>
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
              const year = first.getFullYear();
              const m = first.getMonth();
              const gridStart = startOfWeek(first, settings.weekStartsOn);
              const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
              const isCurrent = now.getFullYear() === year && now.getMonth() === m;
              return (
                <div key={first.toISOString()} className={`year-month ${isCurrent ? 'current' : ''}`}>
                  <button className="year-title" onClick={() => onOpen('month', first)}>
                    {fmt(first, { month: 'long' })}
                    {m === 0 ? ` ${year}` : ''}
                  </button>
                  <div className="year-grid">
                    {names.map((n, i) => (
                      <div key={'h' + i} className="year-wd">
                        {n}
                      </div>
                    ))}
                    {days.map((d) => {
                      if (d.getMonth() !== m) return <div key={d.toISOString()} />;
                      const dk = dayKey(d);
                      const ids = busy.get(dk) ?? [];
                      return (
                        <button
                          key={dk}
                          className={`year-day ${isSameDay(d, now) ? 'today' : ''} ${markClass(marks.get(dk))}`}
                          title={[...(marks.get(dk)?.publicNames ?? []), ...(marks.get(dk)?.schoolNames ?? [])].join(', ') || undefined}
                          onPointerDown={(e) => dayPress.onPointerDown(d, e)}
                          onPointerMove={dayPress.onPointerMove}
                          onPointerUp={dayPress.onPointerUp}
                          onPointerCancel={dayPress.onPointerCancel}
                          onPointerLeave={dayPress.onPointerLeave}
                          onContextMenu={dayPress.onContextMenu}
                          onClick={() => {
                            if (!dayPress.shouldIgnoreClick()) onOpen('day', d);
                          }}
                        >
                          <span>{d.getDate()}</span>
                          <span className="year-dots">
                            {ids.slice(0, 4).map((id) => (
                              <span key={id} className="dot" style={{ background: memberById.get(id)?.color }} />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
});
