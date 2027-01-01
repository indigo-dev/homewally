import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { addDays, dayKey, fmt } from '../lib/dates';
import { isOverdue, parseStudyYmd, type StudyDeadline } from '../lib/study';
import { daysBetween, startOfWork } from '../lib/studyHorizon';
import type { Member } from '../types';
import { Mark } from './SemesterStrip';

const longDate = (ymd: string) => fmt(parseStudyYmd(ymd), { weekday: 'short', day: 'numeric', month: 'short' });

export function daysLeft(d: StudyDeadline, now: Date): string {
  if (d.done) return t('study.completedTitle');
  if (isOverdue(d, now)) return t('study.overdue');
  const n = daysBetween(now, parseStudyYmd(d.date));
  return n === 0 ? t('common.today') : n === 1 ? t('common.tomorrow') : t('study.daysLeft', { n });
}

/** One exam or paper. A tap lights up its wedge in the strip and offers the start day. */
export function DueCard({
  item,
  course,
  color,
  member,
  now,
  picked,
  completing,
  onPick,
  onToggle,
  onEdit,
  onStart,
}: {
  item: StudyDeadline;
  course?: string;
  color: string;
  /** only when several people share the view */
  member?: Member;
  now: Date;
  picked: boolean;
  completing: boolean;
  onPick: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onStart: (startOn: string) => void;
}) {
  const start = startOfWork(item);
  const today = dayKey(now);
  // Weeks for the big ones, days for what is close anyway.
  const step = daysBetween(parseStudyYmd(start), parseStudyYmd(item.date)) > 10 ? 7 : 1;
  const earlier = dayKey(addDays(parseStudyYmd(start), -step));
  const later = dayKey(addDays(parseStudyYmd(start), step));
  return (
    <li className={`std-due ${picked ? 'is-picked' : ''} ${completing ? 'hw-completing' : ''}`} data-id={item.id}>
      <div className="std-due-row">
        <button type="button" className="std-due-main" aria-expanded={picked} onClick={onPick}>
          <svg width="28" height="28" aria-hidden style={{ color }}>
            <Mark kind={item.kind} done={item.done} x={14} y={14} r={item.kind === 'exam' ? 12 : 9} />
          </svg>
          <span>
            <b>{item.title}</b>
            <small>
              {[longDate(item.date), item.time, course].filter(Boolean).join(' · ')}
              {' · '}
              <span className={isOverdue(item, now) ? 'std-alert' : 'std-left'}>{daysLeft(item, now)}</span>
            </small>
          </span>
          {member && <Avatar member={member} size={26} ring={false} />}
        </button>
        <button
          type="button"
          className="std-check"
          aria-label={`${t(item.done ? 'study.reopen' : 'study.complete')} · ${item.title}`}
          disabled={completing}
          onClick={onToggle}
        >
          {item.done ? '↶' : '✓'}
        </button>
      </div>
      {picked && (
        <div className="std-due-more">
          {!item.done && (
            <div className="std-start">
              <button type="button" className="btn" aria-label={t('study.startEarlier')} onClick={() => onStart(earlier)}>
                ‹
              </button>
              <span>
                <small>{t(start <= today ? 'study.startedOn' : 'study.startOn')}</small>
                <b>{longDate(start)}</b>
              </span>
              <button
                type="button"
                className="btn"
                aria-label={t('study.startLater')}
                disabled={start >= item.date}
                onClick={() => onStart(later > item.date ? item.date : later)}
              >
                ›
              </button>
            </div>
          )}
          <button type="button" className="btn" onClick={onEdit}>
            {t('common.edit')}
          </button>
          {item.notes && <p>{item.notes}</p>}
        </div>
      )}
    </li>
  );
}
