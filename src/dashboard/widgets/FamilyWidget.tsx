import type { CSSProperties } from 'react';
import { useStore } from '../../store';
import { useToday } from '../../lib/clock';
import { addDays, dayKey, fmtHHMM, minutes } from '../../lib/dates';
import { useSourceData } from '../../modules/dataSources';
import '../../modules/registerDataSources';
import { Avatar } from '../../components/Avatar';
import { Empty, Head, hhmm, useDash, type WidgetProps } from './shared';
import { useMinute } from '../../lib/clock';
import { t } from '../../i18n';
import { CalendarPreview } from './CalendarPreview';

export function FamilyWidget({ size }: WidgetProps) {
  const { events, pinboard } = useDash();
  const now = useMinute();
  const { members, deviceMemberId } = useStore();
  const shownMembers = deviceMemberId ? members.filter((m) => m.id === deviceMemberId) : members;
  const today = useToday();
  const { data: school, feed } = useSourceData('school', { from: today, days: 1 });
  const tomorrow = addDays(today, 1);
  const nowMin = now.getHours() * 60 + now.getMinutes();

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
      {feed}
      <Head icon="👨‍👩‍👧" iconName="family" title={t('dashboard.widgets.family.title')} />
      <CalendarPreview title={t('dashboard.widgets.family.title')} layout={size === 'xl' || size === 'l' ? 'cards' : ''}>
        {shownMembers.map((mem) => {
          const mine = events.filter((e) => e.memberIds.includes(mem.id) && e.end > now && e.start < tomorrow);
          const next = mine.find((e) => !e.allDay) ?? mine[0];
          const openTodos = pinboard.notes.filter((x) => !x.done && x.text.trim() && x.memberIds.includes(mem.id)).length;
          let schoolText: string | null = null;
          const hours = school?.get(dayKey(today))?.find((s) => s.memberId === mem.id);
          if (hours && nowMin < minutes(hours.end)) {
            const lesson = hours.lessons.find((l) => minutes(l.start) <= nowMin && nowMin < minutes(l.end));
            const time = fmtHHMM(hours.end);
            schoolText = lesson
              ? t('dashboard.subjectUntil', { subject: lesson.title || t('dashboard.lesson'), time })
              : t('dashboard.schoolUntil', { time });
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
