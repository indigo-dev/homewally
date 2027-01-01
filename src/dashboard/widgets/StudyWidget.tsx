import type { CSSProperties } from 'react';
import { t } from '../../i18n';
import { useMinute } from '../../lib/clock';
import { dayKey, fmt } from '../../lib/dates';
import {
  computeLiveCourseStatus,
  isOverdue,
  openDeadlines,
  parseStudyYmd,
  studyDay,
  useStudy,
  visibleStudyState,
  type StudyDeadline,
  type StudySettings,
  type StudyState,
} from '../../lib/study';
import { daysBetween, startOfWork } from '../../lib/studyHorizon';
import { requestStudy } from '../../lib/studyNav';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

export function StudyWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  return preview ? <StudyView size={size} state={preview.study} now={preview.now} /> : <StudyLive size={size} />;
}

function StudyLive({ size }: WidgetProps) {
  const { deviceMemberId } = useStore();
  const { state, settings } = useStudy();
  const allowed = useMiniApps().builtInMembers?.study;
  const now = useMinute();
  if (deviceMemberId && allowed?.length && !allowed.includes(deviceMemberId))
    return (
      <div className="w-std">
        <Head title={t('nav.study')} />
        <Empty>{t('study.unavailable')}</Empty>
      </div>
    );
  return (
    <StudyView
      size={size}
      state={visibleStudyState(state, settings, allowed, deviceMemberId ? new Set([deviceMemberId]) : undefined)}
      now={now}
      settings={settings}
    />
  );
}

function StudyView({ size, state, now, settings }: { size: WidgetProps['size']; state: StudyState; now: Date; settings?: StudySettings }) {
  const { memberById, resetMemberFilter, paint } = useStore();
  const { openModule } = useDash();
  const live = computeLiveCourseStatus(studyDay(state, now, settings).courses, now);
  const course = live.current?.course ?? live.next?.course;
  const pending = openDeadlines(state.deadlines);
  const late = pending.filter((d) => isOverdue(d, now));
  const upcoming = pending.slice(late.length);
  const first = course ?? late[0] ?? upcoming[0];
  const name = (id?: string) => (id ? memberById.get(id)?.name : undefined);
  const rows = [...(course ? [course] : []), ...late.slice(0, 1), ...upcoming].slice(0, size === 's' ? 1 : size === 'm' ? 3 : 4);
  // All wedges share one axis from today to the last entry shown, so distances can be compared.
  const reach = Math.max(14, ...rows.map((r) => ('start' in r ? 0 : daysBetween(now, parseStudyYmd(r.date)))));
  const wedge = (d: StudyDeadline) => {
    const end = Math.max(0, daysBetween(now, parseStudyYmd(d.date)));
    const from = Math.min(end, Math.max(0, daysBetween(now, parseStudyYmd(startOfWork(d)))));
    const color = state.courses.find((c) => c.id === d.courseId)?.color;
    return { '--a': from / reach, '--b': end / reach, '--c': color ? paint(color) : 'var(--muted)' } as CSSProperties;
  };
  return (
    <div className={`w-std ${size}`}>
      <Head title={t('nav.study')} meta={late.length ? t('study.lateCount', { n: late.length }) : undefined} />
      {!first ? (
        <Empty>{state.courses.length ? t('study.noClassesToday') : t('study.widgetEmpty')}</Empty>
      ) : (
        <div className={size === 's' ? 'w-std-s' : 'w-std-list'}>
          {rows.map((item) => {
            const isCourse = 'start' in item;
            const time = isCourse
              ? item.start
              : item.date === dayKey(now)
                ? (item.time ?? t('common.today'))
                : fmt(parseStudyYmd(item.date), { day: 'numeric', month: 'short' });
            const label = [time, name(item.memberId), isCourse ? item.room : item.date !== dayKey(now) ? item.time : undefined]
              .filter(Boolean)
              .join(' · ');
            const title = isCourse && size !== 'l' ? item.short : item.title;
            return (
              <button
                key={item.id}
                className="w-std-row"
                aria-label={`${item.title} · ${label}`}
                onClick={(e) => {
                  stop(e);
                  resetMemberFilter();
                  requestStudy(isCourse ? 'schedule' : 'deadlines', item.id);
                  openModule('study');
                }}
              >
                <strong>{title}</strong>
                <span>{label}</span>
                {!isCourse && size !== 's' && <i aria-hidden className="w-std-wedge" style={wedge(item)} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
