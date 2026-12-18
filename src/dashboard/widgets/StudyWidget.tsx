import type { CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { useToday } from '../../lib/clock';
import { dayKey, startOfDay } from '../../lib/dates';
import {
  DEADLINE_META,
  courseOccursOnDate,
  filterStudyState,
  upcomingDeadlines,
  useStudy,
  weeklyStudyMinutes,
  type StudySettings,
  type StudyState,
} from '../../lib/study';
import { useStore } from '../../store';
import { Empty, Head, useDash, type WidgetProps } from './shared';

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysUntil(today: Date, ymd: string): number {
  return Math.round((startOfDay(parseYmd(ymd)).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

export function StudyWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return <StudyView size={size} state={preview.study} now={preview.now} onOpen={() => openModule('study')} />;
  }
  return <StudyLive size={size} />;
}

function StudyLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { state, settings } = useStudy();
  const { deviceMemberId } = useStore();
  const now = useToday();
  const scoped = deviceMemberId ? filterStudyState(state, new Set([deviceMemberId])) : state;
  return <StudyView size={size} state={scoped} settings={settings} now={now} onOpen={() => openModule('study')} />;
}

function StudyView({
  size,
  state,
  settings,
  now,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: StudyState;
  settings?: Pick<StudySettings, 'termStart' | 'termEnd'>;
  now: Date;
  onOpen: () => void;
}) {
  const { memberById } = useStore();
  const upcoming = upcomingDeadlines(state.deadlines, now);
  const todayYmd = dayKey(now);
  const todayCourses = state.courses
    .filter((c) => courseOccursOnDate(c, todayYmd, now.getDay(), settings))
    .sort((a, b) => a.start.localeCompare(b.start));
  const weekMins = weeklyStudyMinutes(state.sessions, now);

  if (state.courses.length === 0 && upcoming.length === 0) {
    return (
      <div className="w-std">
        <Head icon="🎓" iconName="study" title={t('nav.study')} />
        <Empty action={t('study.addCourseBtn')} onAction={onOpen}>
          {t('study.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  const nextDl = upcoming[0];

  if (size === 's') {
    if (nextDl) {
      const days = daysUntil(now, nextDl.date);
      return (
        <div className="w-std">
          <Head icon="🎓" iconName="study" title={t('nav.study')} />
          <div className="w-std-s">
            <span className="w-std-num">{days === 0 ? '!' : `${days}d`}</span>
            <strong>{nextDl.title}</strong>
          </div>
        </div>
      );
    }
    const firstCourse = todayCourses[0];
    return (
      <div className="w-std">
        <Head icon="🎓" iconName="study" title={t('nav.study')} />
        <div className="w-std-s">
          <strong>{firstCourse ? firstCourse.short : t('study.freeDay')}</strong>
          <span className="muted small">
            {firstCourse ? `${firstCourse.start}${firstCourse.room ? ` · ${firstCourse.room}` : ''}` : `${weekMins}m`}
          </span>
        </div>
      </div>
    );
  }

  const rows: { key: string; title: string; sub: string; color: string; icon: string; memberId?: string }[] = [];
  for (const c of todayCourses.slice(0, size === 'm' ? 1 : 2)) {
    rows.push({
      key: `c:${c.id}`,
      title: c.title,
      sub: `${c.start}–${c.end}${c.room ? ` · ${c.room}` : ''}`,
      color: c.color,
      icon: '🎓',
      memberId: c.memberId,
    });
  }
  for (const dl of upcoming.slice(0, size === 'm' ? 1 : 3)) {
    const days = daysUntil(now, dl.date);
    rows.push({
      key: `d:${dl.id}`,
      title: dl.title,
      sub: days === 0 ? t('common.today') : days === 1 ? t('common.tomorrow') : t('dashboard.inDays', { n: days }),
      color: DEADLINE_META[dl.kind].color,
      icon: DEADLINE_META[dl.kind].icon,
      memberId: dl.memberId,
    });
  }

  return (
    <div className="w-std">
      <Head icon="🎓" iconName="study" title={t('nav.study')} meta={weekMins > 0 ? `⏱ ${weekMins}m` : undefined} />
      <div className="w-std-list">
        {rows.slice(0, size === 'm' ? 2 : 4).map((r) => (
          <div key={r.key} className="w-std-row" style={{ '--c-col': r.color } as CSSProperties}>
            <span aria-hidden>{r.icon}</span>
            <div className="w-std-row-main">
              <strong>{r.title}</strong>
              <span>{r.sub}</span>
            </div>
            {r.memberId && memberById.get(r.memberId) && <Avatar member={memberById.get(r.memberId)!} size={20} ring={false} />}
          </div>
        ))}
      </div>
    </div>
  );
}
