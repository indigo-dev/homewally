import { useMemo, type CSSProperties } from 'react';
import type { DayMarks, Member } from '../../types';
import { useStore } from '../../store';
import { addDays, dayKey, fmt, startOfDay, fmtHHMM } from '../../lib/dates';
import { schoolFreeMap, useLocalEvents } from '../../lib/localEvents';
import { minutes, subjectMap } from '../../lib/school';
import { packHintsForSubjects, useSchoolExtras } from '../../lib/schoolExtras';
import { Avatar } from '../../components/Avatar';
import { Empty, Head, lastEnd, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';

interface SchoolDay {
  date: Date;
  /** 0 = Mo … 4 = Fr */
  idx: number;
  label: string;
  isToday: boolean;
}

/** Today if school is still running, otherwise the next school day (skips weekends, holidays and all-kids school-free days). */
function nextSchoolDay(
  now: Date,
  marks: Map<string, DayMarks>,
  freeByDay: Map<string, Map<string, string>>,
  kids: Member[],
): { day: SchoolDay | null; offToday?: string } {
  const today = startOfDay(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const tm = marks.get(dayKey(today));
  const todayFree = freeByDay.get(dayKey(today));
  const allFreeToday = kids.length > 0 && kids.every((k) => todayFree?.has(k.id));
  const offToday = tm?.publicNames[0] ?? tm?.schoolNames[0] ?? (allFreeToday ? todayFree?.get(kids[0].id) : undefined);
  for (let i = 0; i < 21; i++) {
    const date = addDays(today, i);
    const wd = date.getDay();
    if (wd === 0 || wd === 6) continue;
    const dk = dayKey(date);
    const m = marks.get(dk);
    if (m && (m.publicNames.length || m.schoolNames.length)) continue;
    const dayFree = freeByDay.get(dk);
    const attending = kids.filter((k) => !dayFree?.has(k.id));
    if (!attending.length) continue;
    const idx = wd - 1;
    if (i === 0) {
      const ends = attending.map((k) => lastEnd(k.timetable!, idx)).filter((x): x is string => !!x);
      if (!ends.length || nowMin >= Math.max(...ends.map(minutes))) continue;
    }
    const label =
      i === 0 ? t('common.today') : i === 1 ? t('common.tomorrow') : fmt(date, { weekday: 'long', day: 'numeric', month: 'numeric' });
    return { day: { date, idx, label, isToday: i === 0 }, offToday };
  }
  return { day: null, offToday };
}

export function TimetableWidget({ size }: WidgetProps) {
  const { marks, openSettings } = useDash();
  const now = useMinute();
  const { members, school, paint, settings, deviceMemberId } = useStore();
  const { events: localList } = useLocalEvents();
  const { packHints } = useSchoolExtras();
  const allKids = members.filter((m) => m.timetable);
  const kids = deviceMemberId && allKids.some((k) => k.id === deviceMemberId) ? allKids.filter((k) => k.id === deviceMemberId) : allKids;
  const subjects = subjectMap(school, paint);
  const todayMs = startOfDay(now).getTime();
  const freeByDay = useMemo(
    () => schoolFreeMap(localList, { start: new Date(todayMs), end: addDays(new Date(todayMs), 21) }, settings.localCalendarEnabled),
    [localList, todayMs, settings.localCalendarEnabled],
  );
  if (kids.length === 0)
    return (
      <div className={`dw-tt ${size}`}>
        <Head icon="🎒" iconName="timetable" title={t('dashboard.school')} />
        <Empty action={t('dashboard.setUp')} onAction={() => openSettings('miniapp:timetable')}>
          {t('dashboard.noTimetable')}
        </Empty>
      </div>
    );
  const { day, offToday } = nextSchoolDay(now, marks, freeByDay, kids);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const dayFree = day ? freeByDay.get(dayKey(day.date)) : undefined;

  return (
    <div className={`dw-tt ${size}`}>
      <Head
        icon="🎒"
        iconName="timetable"
        title={size === 's' ? (day?.label ?? t('dashboard.school')) : t('dashboard.timetableDay', { day: day?.label ?? '–' })}
      />
      {offToday && size !== 's' && <div className="dw-note">🏖️ {t('dashboard.offToday', { name: offToday })}</div>}
      {!day ? (
        <Empty>{t('dashboard.noSchool')}</Empty>
      ) : (
        <div className={`dw-body dw-tt-kids ${size === 'l' || size === 'xl' ? 'cols' : ''}`}>
          {kids.map((k) => {
            const tt = k.timetable!;
            const freeName = dayFree?.get(k.id);
            const row = freeName ? [] : (tt.cells[day.idx] ?? []);
            const end = freeName ? null : lastEnd(tt, day.idx);
            const lessons = row
              .map((id, p) => ({ p, subject: id ? subjects.get(id) : undefined, period: tt.periods[p] }))
              .slice(0, Math.max(0, ...row.map((id, p) => (id ? p + 1 : 0))));
            const isCurrent = (p: number) =>
              day.isToday && !!tt.periods[p] && minutes(tt.periods[p].start) <= nowMin && nowMin < minutes(tt.periods[p].end);
            const packs = packHintsForSubjects(row, packHints);
            return (
              <div key={k.id} className="dw-tt-kid">
                <div className="dw-tt-who">
                  <Avatar member={k} size={22} ring={false} />
                  <span className="dw-tt-name">{k.name}</span>
                  <span className="dw-tt-end">
                    {freeName ? `🏖️ ${freeName}` : end ? t('dashboard.until', { time: fmtHHMM(end) }) : t('dashboard.free')}
                  </span>
                </div>
                {size !== 's' && packs.length > 0 && <div className="dw-tt-pack">🎒 {packs.join(' · ')}</div>}
                {size !== 's' &&
                  (size === 'l' || size === 'xl' ? (
                    <div className="dw-tt-list">
                      {lessons.map(({ p, subject, period }) => (
                        <div key={p} className={`dw-tt-lesson ${isCurrent(p) ? 'now' : ''} ${subject ? '' : 'free'}`}>
                          <span className="dw-tt-p">{p + 1}</span>
                          <span className="dw-tt-sub" style={{ '--sub': subject?.color ?? 'transparent' } as CSSProperties}>
                            {subject?.name ?? t('dashboard.free')}
                          </span>
                          <span className="dw-tt-time">{period && fmtHHMM(period.start)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="dw-tt-chips">
                      {lessons.map(({ p, subject }) => (
                        <span
                          key={p}
                          className={`dw-tt-chip ${isCurrent(p) ? 'now' : ''} ${subject ? '' : 'free'}`}
                          style={{ '--sub': subject?.color ?? 'transparent' } as CSSProperties}
                          title={subject?.name}
                        >
                          {subject?.short ?? '·'}
                        </span>
                      ))}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
