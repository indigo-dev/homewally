import { useMemo } from 'react';
import type { Member } from '../types';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, fmtHHMM } from '../lib/dates';
import { useHolidayMarks } from '../lib/holidays';
import { SCHOOL_LOOKAHEAD, schoolDayText } from '../lib/schoolDay';
import { useSchoolDays } from '../lib/useSchoolDays';
import { useStore } from '../store';
import './school-day.css';

export function SchoolDayOverview({ kids }: { kids: Member[] }) {
  const { settings } = useStore();
  const today = useToday();
  const range = useMemo(() => ({ start: today, end: addDays(today, SCHOOL_LOOKAHEAD) }), [today]);
  const { marks } = useHolidayMarks(range, settings.holidays);
  const { days, subjects } = useSchoolDays(kids, marks);
  return (
    <div className="school-days">
      {days.map((day) => {
        const { kid, end, packs, off } = day;
        const { title, detail } = schoolDayText(day, subjects);
        const context = [off, detail, packs.join(', ')].filter(Boolean).join(' · ');
        return (
          <div className="school-day" key={kid.id}>
            <div className="school-day-who">
              <Avatar member={kid} size={22} ring={false} />
              <strong>{kid.name}</strong>
              {end && <span className="school-day-end">{t('schoolDay.end', { time: fmtHHMM(end) })}</span>}
            </div>
            <strong className="school-day-title">{title}</strong>
            {context && <div className="school-day-context">{context}</div>}
          </div>
        );
      })}
    </div>
  );
}
