import { memo, useMemo, useState } from 'react';
import { useStore } from '../store';
import { useMinute } from '../lib/clock';
import { addDays, AGENDA_DAYS, dayKey, fmt, fmtTime, isSameDay, startOfDay } from '../lib/dates';
import type { CalEvent } from '../types';
import { isAside } from '../lib/calendarWeek';
import { AvatarStack } from '../components/Avatar';
import { LocalMark } from '../components/Icon';
import { membersOf, stripe, useLongPressCreate, type ViewProps } from './common';
import { t, useLanguage } from '../i18n';
import './overview.css';

// Re-renders when its inputs change or once per minute while open so past events dim cleanly.
export const AgendaView = memo(function AgendaView({
  date,
  now,
  events,
  onEvent,
  onOpen,
  marks,
  onCreateEvent,
  singleDay,
  span,
}: ViewProps & { singleDay?: boolean; /** Shows exactly this many days, including free ones. */ span?: number }) {
  const { memberById } = useStore();
  useLanguage(); // memo: re-render on a language change, too
  const minuteNow = useMinute();
  const todayKey = dayKey(now);
  const dayPress = useLongPressCreate(onCreateEvent);
  /** days whose things to do are written out */
  const [written, setWritten] = useState<ReadonlySet<string>>(new Set());

  // One pass over the events, bucketed by day (instead of filtering all events for every day).
  const groups = useMemo(() => {
    const start = startOfDay(date);
    const days = singleDay ? 1 : (span ?? AGENDA_DAYS);
    const end = addDays(start, days);
    const buckets = new Map<string, CalEvent[]>();
    for (const e of events) {
      let d = e.start > start ? startOfDay(e.start) : start;
      for (; d < e.end && d < end; d = addDays(d, 1)) {
        const k = dayKey(d);
        const list = buckets.get(k);
        if (list) list.push(e);
        else buckets.set(k, [e]);
      }
    }
    return Array.from({ length: days }, (_, i) => addDays(start, i))
      .map((d) => {
        const all = buckets.get(dayKey(d)) ?? [];
        return { d, list: all, main: all.filter((e) => !isAside(e)), aside: all.filter(isAside) };
      })
      .filter((g) => singleDay || span || g.list.length > 0 || dayKey(g.d) === todayKey || !!marks.get(dayKey(g.d))?.publicNames.length);
  }, [date, events, todayKey, marks, singleDay, span]);

  return (
    <div className="agenda">
      {groups.length === 0 && <p className="empty">{t('calendar.noEventsRange')}</p>}
      {groups.map(({ d, list, main, aside }) => {
        const key = dayKey(d);
        const all = singleDay || written.has(key);
        const today = isSameDay(d, now);
        const tomorrow = isSameDay(d, addDays(startOfDay(now), 1));
        const mk = marks.get(dayKey(d));
        const label = [...(mk?.publicNames ?? []), ...(mk?.schoolNames ?? [])].join(' · ');
        return (
          <section
            key={d.toISOString()}
            data-day={dayKey(d)}
            className={`agenda-day ${today ? 'today' : ''}`}
            onPointerDown={(e) => dayPress.onPointerDown(d, e)}
            onPointerMove={dayPress.onPointerMove}
            onPointerUp={dayPress.onPointerUp}
            onPointerCancel={dayPress.onPointerCancel}
            onPointerLeave={dayPress.onPointerLeave}
            onContextMenu={dayPress.onContextMenu}
          >
            <button
              className="agenda-date"
              onClick={() => {
                if (!dayPress.shouldIgnoreClick()) onOpen('day', d);
              }}
            >
              <span className="agenda-dn">{d.getDate()}</span>
              <span className="agenda-wd">
                {today ? t('common.today') : tomorrow ? t('common.tomorrow') : fmt(d, { weekday: 'long' })}
                {singleDay && ` · ${t('calendar.count', { n: list.length })}`}
                <small>{fmt(d, { month: 'long', year: 'numeric' })}</small>
                {label && <small className={`agenda-hol ${mk?.publicNames.length ? 'holiday' : 'school'}`}>{label}</small>}
              </span>
            </button>
            <div className="agenda-list">
              {list.length === 0 && <p className="muted">{t('calendar.noEvents')}</p>}
              {(all ? [...main, ...aside] : main).map((e) => {
                const ms = membersOf(e, memberById);
                const past = !e.allDay && e.end < minuteNow;
                return (
                  <button key={e.key} className={`agenda-item ${past ? 'past' : ''}`} onClick={() => onEvent(e)}>
                    <span className={`agenda-time ${e.allDay ? 'all-day' : ''}`}>
                      {e.allDay ? (
                        t('common.allDay')
                      ) : (
                        <>
                          {fmtTime(e.start)}
                          <small>{fmtTime(e.end)}</small>
                        </>
                      )}
                    </span>
                    <span className="ev-stripe" style={{ background: e.birthdayId ? 'var(--bday, #ec4899)' : stripe(ms) }} />
                    <span className="agenda-text">
                      <span className="ev-title">
                        {e.birthdayId && (
                          <span className="bday-mark" aria-hidden>
                            🎂
                          </span>
                        )}
                        {e.localId && <LocalMark title={t('calendar.local.badge')} />}
                        {e.title}
                      </span>
                      {e.location && <span className="muted small">📍 {e.location}</span>}
                      {singleDay && <small>{ms.map((m) => m.name).join(' · ')}</small>}
                    </span>
                    {!singleDay && <AvatarStack members={ms} size={30} />}
                  </button>
                );
              })}
              {!singleDay && aside.length > 0 && (
                <button
                  className="agenda-aside"
                  aria-expanded={all}
                  onClick={() =>
                    setWritten((prev) => {
                      const next = new Set(prev);
                      if (!next.delete(key)) next.add(key);
                      return next;
                    })
                  }
                >
                  <span>{t('calendar.asideCount', { n: aside.length })}</span>
                  {!all && <small>{aside.map((e) => e.title).join(' · ')}</small>}
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
});
