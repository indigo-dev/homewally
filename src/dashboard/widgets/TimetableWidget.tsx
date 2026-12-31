import type { CSSProperties } from 'react';
import type { Member, Subject } from '../../types';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { dayKey, fmt, fmtHHMM } from '../../lib/dates';
import { minutes } from '../../lib/school';
import { mergeLessons, schoolDayText, type schoolDay } from '../../lib/schoolDay';
import { useSchoolDays } from '../../lib/useSchoolDays';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

type SchoolDay = ReturnType<typeof schoolDay>;

function Who({ kid, end }: { kid: Member; end?: string }) {
  return (
    <div className="dw-tt-who">
      <Avatar member={kid} size={22} ring={false} />
      <span className="dw-tt-name">{kid.name}</span>
      {end && <span className="dw-tt-end">{t('dashboard.until', { time: fmtHHMM(end) })}</span>}
    </div>
  );
}

/** The subjects of a day, a double lesson is one line. */
function Lessons({ day, subjects }: { day: SchoolDay; subjects: Map<string, Subject> }) {
  return (
    <div className="dw-tt-list dw-tt-short">
      {mergeLessons(day.cells, day.kid.timetable!.periods).map((lesson) => {
        const subject = subjects.get(lesson.id);
        const now = minutes(lesson.start) <= day.minute && day.minute < minutes(lesson.end);
        return (
          <div key={lesson.first} className={`dw-tt-lesson ${now ? 'now' : ''}`}>
            <span className="dw-tt-sub" style={{ '--sub': subject?.color ?? 'transparent' } as CSSProperties}>
              {subject?.name ?? lesson.id}
            </span>
            <span className="dw-tt-time">{fmtHHMM(lesson.start)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function TimetableWidget({ size }: WidgetProps) {
  const { marks, openSettings } = useDash();
  const { members, deviceMemberId } = useStore();
  const allKids = members.filter((m) => m.timetable);
  const personal = allKids.find((kid) => kid.id === deviceMemberId);
  const { feed, now, days, tomorrow, current, subjects, dayAt } = useSchoolDays(personal ? [personal] : allKids, marks, true);
  const dayLabel = t(tomorrow ? 'common.tomorrow' : 'common.today');
  const showList = size === 'l' || size === 'xl';
  if (!days.length)
    return (
      <div className={`dw-tt ${size}`}>
        <Head title={t('dashboard.school')} />
        <Empty action={t('dashboard.setUp')} onAction={() => openSettings('miniapp:timetable')}>
          {t('dashboard.noTimetable')}
        </Empty>
      </div>
    );

  // Nobody has school: said once for everybody, below it the day on which it goes on.
  const first = days[0];
  const { following } = first;
  const allFree =
    !!following &&
    days.every((d) => !d.end && !d.overrideNote && d.off === first.off && d.following && dayKey(d.following) === dayKey(following));
  if (allFree) {
    const holidays = tomorrow && marks.get(dayKey(now))?.schoolNames[0];
    const { title, detail } = schoolDayText(first, subjects, true);
    return (
      <div className={`dw-tt ${size}`}>
        {feed}
        <Head title={t('dashboard.school')} />
        <div className="dw-body dw-tt-free">
          <div className="dw-tt-all">
            <strong className="dw-tt-status">{holidays && first.off ? holidays : title}</strong>
            {!holidays && first.off && <div className="dw-tt-detail">{first.off}</div>}
            <div className="dw-tt-detail">{detail}</div>
          </div>
          {size !== 's' && (
            <div className="dw-tt-next">
              <div className="dw-group-label">{fmt(following, { weekday: 'long' })}</div>
              <div className={`dw-tt-kids kids-${Math.min(days.length, 4)} ${size === 't' ? '' : 'cols'}`}>
                {days.map(({ kid }) => {
                  const day = dayAt(kid, following);
                  return (
                    <div key={kid.id} className="dw-tt-kid">
                      <Who kid={kid} end={day.end} />
                      <Lessons day={day} subjects={subjects} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`dw-tt ${size}`}>
      {feed}
      <Head title={size === 's' ? dayLabel : t('dashboard.school')} meta={size === 's' ? undefined : dayLabel} />
      <div className={`dw-body dw-tt-kids kids-${Math.min(days.length, 4)} ${showList ? 'cols' : ''}`}>
        {days.map((day, index) => {
          const { kid, end, cells, packs, minute } = day;
          const { title, detail } = schoolDayText(day, subjects, true);
          const offToday = tomorrow && current[index].off;
          const periods = kid.timetable!.periods;
          return (
            <div key={kid.id} className="dw-tt-kid">
              <Who kid={kid} end={end} />
              <strong className={`dw-tt-status ${day.next && !day.current && !day.paused ? 'ahead' : ''}`}>{title}</strong>
              {detail && !day.current && <div className="dw-tt-detail">{detail}</div>}
              {day.off && <div className="dw-tt-detail">{day.off}</div>}
              {size !== 's' && offToday && offToday !== day.off && (
                <div className="dw-tt-detail">{t('dashboard.offToday', { name: offToday })}</div>
              )}
              {size !== 's' && packs.length > 0 && <div className="dw-tt-pack">🎒 {packs.join(' · ')}</div>}
              {size === 't' && (day.current || day.next) && <Lessons day={day} subjects={subjects} />}
              {showList && end && (
                <div className="dw-tt-list">
                  {cells.map((id, p) => {
                    const period = periods[p];
                    if (!period || minutes(period.start) >= minutes(end)) return null;
                    const subject = id ? subjects.get(id) : undefined;
                    const active = id && minutes(period.start) <= minute && minute < minutes(period.end);
                    return (
                      <div key={p} className={`dw-tt-lesson ${active ? 'now' : ''} ${id ? '' : 'free'}`}>
                        <span className="dw-tt-p">{p + 1}</span>
                        <span className="dw-tt-sub" style={{ '--sub': subject?.color ?? 'transparent' } as CSSProperties}>
                          {subject?.name ?? id ?? t('dashboard.free')}
                        </span>
                        <span className="dw-tt-time">{fmtHHMM(period.start)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
