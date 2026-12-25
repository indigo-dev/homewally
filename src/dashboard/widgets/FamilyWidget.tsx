import type { CSSProperties } from 'react';
import { useStore } from '../../store';
import { addDays, dayKey, startOfDay, fmtHHMM } from '../../lib/dates';
import { schoolFreeReason, useLocalEvents } from '../../lib/localEvents';
import { minutes, subjectMap } from '../../lib/school';
import { Avatar } from '../../components/Avatar';
import { Empty, Head, hhmm, lastEnd, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';
import { CalendarPreview } from './CalendarPreview';

export function FamilyWidget({ size }: WidgetProps) {
  const { events, pinboard, marks } = useDash();
  const now = useMinute();
  const { members, school, paint, settings, deviceMemberId } = useStore();
  const shownMembers = deviceMemberId ? members.filter((m) => m.id === deviceMemberId) : members;
  const { events: localList } = useLocalEvents();
  const subjects = subjectMap(school, paint);
  const tomorrow = addDays(startOfDay(now), 1);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const m = marks.get(dayKey(now));
  const schoolFree = now.getDay() === 0 || now.getDay() === 6 || !!(m && (m.publicNames.length || m.schoolNames.length));

  if (members.length === 0) {
    return (
      <div className={`dw-family ${size}`}>
        <Head icon="👨‍👩‍👧" iconName="family" title={t('dashboard.widgets.family.title')} />
        <Empty>{t('dashboard.noMembers')}</Empty>
      </div>
    );
  }

  return (
    <div className={`dw-family ${size}`}>
      <Head icon="👨‍👩‍👧" iconName="family" title={t('dashboard.widgets.family.title')} />
      <CalendarPreview title={t('dashboard.widgets.family.title')} layout={size === 'xl' || size === 'l' ? 'cards' : ''}>
        {shownMembers.map((mem) => {
          const mine = events.filter((e) => e.memberIds.includes(mem.id) && e.end > now && e.start < tomorrow);
          const next = mine.find((e) => !e.allDay) ?? mine[0];
          const openTodos = pinboard.notes.filter((x) => !x.done && x.text.trim() && x.memberIds.includes(mem.id)).length;
          let schoolText: string | null = null;
          const kidSchoolFree = schoolFree || Boolean(schoolFreeReason(localList, mem.id, now, settings.localCalendarEnabled));
          if (settings.schoolEnabled && mem.timetable && !kidSchoolFree) {
            const tt = mem.timetable;
            const idx = now.getDay() - 1;
            const end = lastEnd(tt, idx);
            if (end && nowMin < minutes(end)) {
              const p = tt.periods.findIndex((per) => minutes(per.start) <= nowMin && nowMin < minutes(per.end));
              const sub = p >= 0 ? tt.cells[idx]?.[p] : null;
              const time = fmtHHMM(end);
              schoolText = sub
                ? t('dashboard.subjectUntil', { subject: subjects.get(sub)?.name ?? t('dashboard.lesson'), time })
                : t('dashboard.schoolUntil', { time });
            }
          }
          return (
            <div key={mem.id} className="dw-fam" style={{ '--who': mem.color } as CSSProperties}>
              <Avatar member={mem} size={size === 'm' ? 26 : 32} ring={false} />
              <div className="dw-fam-main">
                <div className="dw-fam-name">{mem.name}</div>
                <div className="dw-fam-lines">
                  {schoolText && <span className="dw-fam-line">🎒 {schoolText}</span>}
                  {next ? (
                    <span className="dw-fam-line">
                      📅 {next.allDay ? '' : `${next.start <= now ? t('dashboard.now') : hhmm(next.start)} `}
                      {next.title}
                      {mine.length > 1 && <span className="muted"> +{mine.length - 1}</span>}
                    </span>
                  ) : (
                    !schoolText && <span className="dw-fam-line muted">{t('dashboard.nothingToday')}</span>
                  )}
                  {openTodos > 0 && size !== 'm' && <span className="dw-fam-line">📌 {t('dashboard.openCount', { n: openTodos })}</span>}
                </div>
              </div>
              {openTodos > 0 && size === 'm' && <span className="dw-fam-badge">📌{openTodos}</span>}
            </div>
          );
        })}
      </CalendarPreview>
    </div>
  );
}
