import type { CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import { parseHmMinutes, type StudyCourse, type StudyDeadline } from '../lib/study';
import { splitOverlaps } from '../lib/studyHorizon';
import { useStore } from '../store';

export interface PlanDay {
  date: Date;
  key: string;
  courses: StudyCourse[];
  entries: (StudyCourse | StudyDeadline)[];
  conflicts: Set<string>;
}

const HOUR = 48;

/** The week as a timetable. Empty weekends stay away, times are real and not school periods. */
export function WeekPlan({
  week,
  today,
  now,
  several,
  onOpen,
  onAdd,
}: {
  week: PlanDay[];
  today: string;
  now: Date;
  several: boolean;
  onOpen: (item: StudyCourse | StudyDeadline, key: string) => void;
  onAdd: (date: Date) => void;
}) {
  const { paint, memberById } = useStore();
  const last = week.reduce((n, d, i) => (d.entries.length ? i : n), 4);
  const days = week.slice(0, last + 1);
  const all = days.flatMap((d) => d.courses);
  const from = Math.min(8, ...all.map((c) => Math.floor(parseHmMinutes(c.start) / 60)));
  const to = Math.max(17, ...all.map((c) => Math.ceil(parseHmMinutes(c.end) / 60)));
  const top = (min: number) => ((min - from * 60) / 60) * HOUR;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return (
    <div className="std-grid" style={{ '--days': days.length } as CSSProperties}>
      <div />
      {days.map((d) => (
        <div key={d.key} className={`std-grid-head ${d.key === today ? 'is-today' : ''}`}>
          <button
            type="button"
            aria-label={t('study.addForDayTitle', { day: fmt(d.date, { weekday: 'long', day: 'numeric', month: 'short' }) })}
            onClick={() => onAdd(d.date)}
          >
            {fmt(d.date, { weekday: 'short' })} <b>{d.date.getDate()}</b>
          </button>
          {d.entries
            .filter((e): e is StudyDeadline => !('start' in e))
            .map((e) => (
              <button
                key={e.id}
                type="button"
                className={`std-grid-due ${e.kind === 'exam' ? 'is-exam' : ''}`}
                onClick={() => onOpen(e, d.key)}
              >
                {e.time && <b>{e.time}</b>} {e.title}
              </button>
            ))}
        </div>
      ))}
      <div className="std-hours" style={{ height: (to - from) * HOUR }} aria-hidden>
        {Array.from({ length: to - from }, (_, i) => (
          <span key={i} style={{ top: i * HOUR }}>
            {String(from + i).padStart(2, '0')}
          </span>
        ))}
      </div>
      {days.map((d) => (
        <div
          key={d.key}
          className={`std-grid-day ${d.key === today ? 'is-today' : ''}`}
          style={{ height: (to - from) * HOUR, backgroundSize: `100% ${HOUR}px` }}
        >
          {splitOverlaps(d.courses).map(({ item: c, col, cols }) => {
            const start = parseHmMinutes(c.start);
            const end = parseHmMinutes(c.end);
            const running = d.key === today && minutes >= start && minutes < end;
            const member = several && c.memberId ? memberById.get(c.memberId) : undefined;
            return (
              <button
                key={c.id}
                type="button"
                className={`std-block ${running ? 'is-now' : ''} ${d.key < today || (d.key === today && minutes >= end) ? 'is-past' : ''}`}
                style={
                  {
                    top: top(start),
                    height: Math.max(44, top(end) - top(start) - 3),
                    left: `${(col / cols) * 100}%`,
                    width: `calc(${100 / cols}% - 4px)`,
                    '--c': paint(c.color),
                  } as CSSProperties
                }
                aria-label={[c.title, `${c.start}–${c.end}`, c.room, member?.name].filter(Boolean).join(' · ')}
                onClick={() => onOpen(c, d.key)}
              >
                <b>{cols > 1 || days.length > 5 ? c.short : c.title}</b>
                <span>
                  {c.start}
                  {c.room && ` · ${c.room}`}
                </span>
                {d.conflicts.has(c.id) && <span className="std-alert">{t('study.conflict')}</span>}
                {member && <Avatar member={member} size={20} ring={false} />}
              </button>
            );
          })}
          {d.key === today && minutes >= from * 60 && minutes < to * 60 && <i className="std-grid-now" style={{ top: top(minutes) }} />}
        </div>
      ))}
    </div>
  );
}
