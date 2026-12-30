import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { fmtHHMM } from '../../lib/dates';
import { minutes } from '../../lib/school';
import { schoolDayText } from '../../lib/schoolDay';
import { useSchoolDays } from '../../lib/useSchoolDays';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

export function TimetableWidget({ size }: WidgetProps) {
  const { marks, openSettings } = useDash();
  const { members, deviceMemberId } = useStore();
  const allKids = members.filter((m) => m.timetable);
  const personal = allKids.find((kid) => kid.id === deviceMemberId);
  const { feed, days, tomorrow, current, subjects } = useSchoolDays(personal ? [personal] : allKids, marks, true);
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
  return (
    <div className={`dw-tt ${size}`}>
      {feed}
      <Head title={size === 's' ? dayLabel : t('dashboard.timetableDay', { day: dayLabel })} />
      <div className={`dw-body dw-tt-kids ${showList ? 'cols' : ''}`}>
        {days.map((day, index) => {
          const { kid, end, cells, packs, minute } = day;
          const { title, detail } = schoolDayText(day, subjects, true);
          const offToday = tomorrow && current[index].off;
          const periods = kid.timetable!.periods;
          return (
            <div key={kid.id} className="dw-tt-kid">
              <div className="dw-tt-who">
                <Avatar member={kid} size={22} ring={false} />
                <span className="dw-tt-name">{kid.name}</span>
                {end && <span className="dw-tt-end">{t('dashboard.until', { time: fmtHHMM(end) })}</span>}
              </div>
              <strong className="dw-tt-status">{title}</strong>
              {detail && !day.current && <div className="dw-tt-detail">{detail}</div>}
              {day.off && <div className="dw-tt-detail">{day.off}</div>}
              {size !== 's' && offToday && offToday !== day.off && (
                <div className="dw-tt-detail">{t('dashboard.offToday', { name: offToday })}</div>
              )}
              {size !== 's' && packs.length > 0 && <div className="dw-tt-pack">🎒 {packs.join(' · ')}</div>}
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
