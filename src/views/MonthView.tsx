import { memo, useMemo } from 'react';
import { useStore } from '../store';
import {
  addDays,
  dayKey,
  dominantMonth,
  fmt,
  fmtTime,
  isSameDay,
  isoWeek,
  MONTH_BUF_WEEKS,
  MONTH_VISIBLE_WEEKS,
  startOfWeek,
  weekdayNames,
} from '../lib/dates';
import { useSize } from '../lib/hooks';
import { bucketEventsByDay, markClass, membersOf, useLongPressCreate, useSnapScroll, type ViewProps } from './common';
import { AllDayChip } from './AllDayChip';
import { LocalMark } from '../components/Icon';
import { t, useLanguage } from '../i18n';

const CHIP_H = 20;
const TOTAL_WEEKS = MONTH_VISIBLE_WEEKS + MONTH_BUF_WEEKS * 2;

export const MonthView = memo(function MonthView({
  date,
  now,
  events,
  onEvent,
  onOpen,
  onDayList,
  marks,
  onAnchorChange,
  onLiveDate,
  onCreateEvent,
}: ViewProps) {
  const { settings, memberById } = useStore();
  useLanguage();
  const first = useMemo(() => startOfWeek(date, settings.weekStartsOn), [date, settings.weekStartsOn]);
  const bufStart = useMemo(() => addDays(first, -MONTH_BUF_WEEKS * 7), [first]);
  const dom = useMemo(() => dominantMonth(first, MONTH_VISIBLE_WEEKS), [first]);
  const [gridRef, size] = useSize<HTMLDivElement>();
  const rowH = size.height > 0 ? Math.max(48, Math.floor(size.height / MONTH_VISIBLE_WEEKS)) : 96;
  const maxChips = Math.max(1, Math.floor((rowH - 48) / CHIP_H));
  const dayPress = useLongPressCreate(onCreateEvent);

  useSnapScroll({
    ref: gridRef,
    axis: 'y',
    before: MONTH_BUF_WEEKS,
    stepPx: rowH,
    edgeMargin: 6,
    anchorKey: first.getTime(),
    onShift: (deltaWeeks) => onAnchorChange?.(addDays(first, deltaWeeks * 7)),
    onLiveShift: (deltaWeeks) => onLiveDate?.(deltaWeeks === 0 ? null : addDays(first, deltaWeeks * 7)),
  });

  // Omit recurring daily demo school blocks in the month overview (matching real timetables, which only appear in TimeGridView).
  const monthEvents = useMemo(() => events.filter((e) => !(e.calendarName === 'Demo' && e.key.endsWith('-school'))), [events]);
  const byDay = useMemo(() => bucketEventsByDay(monthEvents, bufStart, TOTAL_WEEKS * 7), [monthEvents, bufStart]);

  return (
    <div className="month">
      <div className="month-head">
        <div className="month-wk" />
        {weekdayNames(settings.weekStartsOn).map((n) => (
          <div key={n}>{n}</div>
        ))}
      </div>
      <div className="month-grid" ref={gridRef}>
        {Array.from({ length: TOTAL_WEEKS }, (_, w) => {
          const weekStart = addDays(bufStart, w * 7);
          return (
            <div className="month-row" key={weekStart.toISOString()} style={{ height: rowH }}>
              <button className="month-wk" onClick={() => onOpen('week', weekStart)}>
                {isoWeek(weekStart)}
              </button>
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(weekStart, i);
                const dk = dayKey(d);
                const list = byDay.get(dk) ?? [];
                const mk = marks.get(dk);
                // school holiday name only where it starts (or at the start of the week row)
                const schoolLabel =
                  mk?.schoolNames.length && (i === 0 || !marks.get(dayKey(addDays(d, -1)))?.schoolNames.length)
                    ? mk.schoolNames.join(', ')
                    : '';
                const labels = (mk?.publicNames.length ? 1 : 0) + (schoolLabel ? 1 : 0);
                const room = Math.max(1, maxChips - labels);
                const shown = list.length > room ? list.slice(0, room - 1) : list;
                const other = d.getFullYear() !== dom.year || d.getMonth() !== dom.month;
                if ((size.width && size.width < 760) || rowH < 54 + CHIP_H) {
                  const dotColors: string[] = [];
                  for (const ev of list) {
                    const ms = membersOf(ev, memberById);
                    if (ms.length === 0) {
                      if (!dotColors.includes('var(--accent)')) dotColors.push('var(--accent)');
                    } else {
                      for (const m of ms) {
                        if (!dotColors.includes(m.color)) dotColors.push(m.color);
                      }
                    }
                    if (dotColors.length >= 4) break;
                  }
                  return (
                    <button
                      key={dk}
                      className={`month-cell month-summary ${other ? 'other' : ''} ${isSameDay(d, now) ? 'today' : ''} ${markClass(mk)}`}
                      aria-label={[
                        fmt(d, { dateStyle: 'full' }),
                        t('calendar.count', { n: list.length }),
                        ...(mk?.publicNames ?? []),
                        ...(mk?.schoolNames ?? []),
                      ].join(' · ')}
                      onPointerDown={(e) => dayPress.onPointerDown(d, e)}
                      onPointerMove={dayPress.onPointerMove}
                      onPointerUp={dayPress.onPointerUp}
                      onPointerCancel={dayPress.onPointerCancel}
                      onPointerLeave={dayPress.onPointerLeave}
                      onContextMenu={dayPress.onContextMenu}
                      onClick={() => {
                        if (!dayPress.shouldIgnoreClick()) onDayList?.(d);
                      }}
                    >
                      <span className="month-dn">{d.getDate()}</span>
                      <span className="month-dots" aria-hidden="true">
                        {dotColors.slice(0, 4).map((bg, idx) => (
                          <span key={idx} className="dot" style={{ background: bg }} />
                        ))}
                      </span>
                    </button>
                  );
                }
                return (
                  <div
                    key={dk}
                    className={`month-cell ${other ? 'other' : ''} ${isSameDay(d, now) ? 'today' : ''} ${markClass(mk)}`}
                    onPointerDown={(e) => dayPress.onPointerDown(d, e)}
                    onPointerMove={dayPress.onPointerMove}
                    onPointerUp={dayPress.onPointerUp}
                    onPointerCancel={dayPress.onPointerCancel}
                    onPointerLeave={dayPress.onPointerLeave}
                    onContextMenu={dayPress.onContextMenu}
                  >
                    <button
                      className="month-dayhead"
                      aria-label={t('calendar.dayList', { date: fmt(d, { dateStyle: 'full' }) })}
                      onClick={() => {
                        if (!dayPress.shouldIgnoreClick()) onDayList?.(d);
                      }}
                    >
                      <span className="month-dn">{d.getDate()}</span>
                      {d.getDate() === 1 && <span className="month-first">{fmt(d, { month: 'short' })}</span>}
                    </button>
                    <div className="month-events">
                      {mk?.publicNames.length ? <div className="hol-label">{mk.publicNames.join(', ')}</div> : null}
                      {schoolLabel && <div className="hol-label school">{schoolLabel}</div>}
                      {shown.map((e) => {
                        const ms = membersOf(e, memberById);
                        return e.allDay ? (
                          <AllDayChip key={e.key} e={e} members={ms} onClick={() => onEvent(e)} />
                        ) : (
                          <button key={e.key} className={`chip-event ${e.localId ? 'local' : ''}`} onClick={() => onEvent(e)}>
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
                      {list.length > shown.length && (
                        <button className="more" onClick={() => onDayList?.(d)}>
                          {t('calendar.moreEvents', { n: list.length - shown.length })}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
});
