import { useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { cleaningAssignee, orderedCleaningTasks, type CleaningState, type CleaningTask } from '../lib/cleaning';
import { cleaningRecords, cleaningTallies, newestFirst } from '../lib/cleaningStats';
import { addDays, dayKey, fmt, parseYmd } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useIsPhone } from '../lib/hooks';
import type { Member } from '../types';
import { CleaningIcon } from './CleaningIcon';
import { ago, dateLabel, paceLabel } from './format';

/**
 * What has been done: the household with its records, or one person.
 * Every tile is one time somebody did something. A chore in the list lights up its tiles, a tile finds its chore.
 */
export function CleaningWork({
  state,
  people,
  member,
  today,
  onOpenTask,
}: {
  state: CleaningState;
  people: readonly Member[];
  member?: Member;
  today: Date;
  onOpenTask: (task: CleaningTask) => void;
}) {
  const phone = useIsPhone();
  const [picked, setPicked] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const memberId = member?.id;
  const logs = useMemo(() => newestFirst(state.logs.filter((l) => !memberId || l.memberId === memberId)), [state.logs, memberId]);
  const tallies = useMemo(() => cleaningTallies(logs, state.tasks, today), [logs, state.tasks, today]);
  const records = useMemo(() => (memberId ? {} : cleaningRecords(tallies)), [memberId, tallies]);
  const colors = new Map(people.map((m) => [m.id, m.color]));
  const names = new Map(people.map((m) => [m.id, m.name]));

  if (!logs.length)
    return (
      <div className="cl-empty">
        <h3>{member ? t('cleaning.work.emptyPerson', { name: member.name }) : t('cleaning.work.empty')}</h3>
        <p>{t('cleaning.work.emptyHint')}</p>
      </div>
    );

  const monthAgo = dayKey(addDays(today, -29));
  const month = logs.filter((l) => l.date >= monthAgo).length;
  const tiles = logs.slice(0, phone ? 30 : 60);
  const chosen = tallies.some((x) => x.taskId === picked) ? picked : null;
  const shown = tallies.slice(0, member ? 5 : 12);
  const pickedTally = chosen && !shown.some((x) => x.taskId === chosen) ? tallies.filter((x) => x.taskId === chosen) : [];
  const upcoming = member ? orderedCleaningTasks(state.tasks, today).filter(({ task }) => cleaningAssignee(task) === member.id) : [];
  const pick = (id: string) => {
    haptic('tap');
    setPicked((cur) => (cur === id ? null : id));
  };

  return (
    <div className="cl-work">
      <section className="cl-work-main">
        <p className="cl-total">
          <b>{logs.length}</b>
          <span>
            <strong>{member ? t('cleaning.work.totalPerson', { name: member.name }) : t('cleaning.work.total')}</strong>
            <small>
              {[
                t('cleaning.work.since', {
                  date: fmt(parseYmd(logs[logs.length - 1].date), { day: 'numeric', month: 'long', year: 'numeric' }),
                }),
                t('cleaning.work.month', { n: month }),
              ].join(' · ')}
            </small>
          </span>
        </p>
        <div className="cl-tiles" role="group" aria-label={t('cleaning.work.tiles')}>
          {tiles.map((log) => {
            const name = names.get(log.memberId);
            const title = tallies.find((x) => x.taskId === log.taskId)?.title ?? log.taskTitle;
            return (
              <button
                key={log.id}
                type="button"
                className={`cl-tile ${chosen ? (chosen === log.taskId ? 'lit' : 'dim') : ''}`}
                style={{ '--person': colors.get(log.memberId) ?? 'var(--accent)' } as React.CSSProperties}
                aria-label={[title, name, ago(log.date, today)].filter(Boolean).join(', ')}
                aria-pressed={chosen === log.taskId}
                onClick={() => {
                  pick(log.taskId);
                  list.current?.querySelector(`[data-tally="${log.taskId}"]`)?.scrollIntoView({ block: 'nearest' });
                }}
              >
                <CleaningIcon icon={log.icon} size={22} />
              </button>
            );
          })}
        </div>
        {logs.length > tiles.length && <small className="muted">{t('cleaning.work.newest', { n: tiles.length })}</small>}
        {(records.busiest || records.weekday !== undefined || records.pause) && (
          <dl className="cl-facts">
            {records.busiest && (
              <div>
                <dt>{t('cleaning.work.busiest')}</dt>
                <dd>{t('cleaning.work.busiestValue', { date: dateLabel(records.busiest.date), n: records.busiest.count })}</dd>
              </div>
            )}
            {records.weekday !== undefined && (
              <div>
                <dt>{t('cleaning.work.weekday')}</dt>
                <dd>{fmt(new Date(2024, 0, 7 + records.weekday), { weekday: 'long' })}</dd>
              </div>
            )}
            {records.pause && (
              <div>
                <dt>{t('cleaning.work.pause')}</dt>
                <dd>{t('cleaning.work.pauseValue', { title: records.pause.title, n: records.pause.days })}</dd>
              </div>
            )}
          </dl>
        )}
      </section>
      <section className="cl-work-side">
        <h3>{member ? t('cleaning.work.goodAt', { name: member.name }) : t('cleaning.work.records')}</h3>
        <ul className="cl-tallies" ref={list}>
          {[...pickedTally, ...shown].map((x) => (
            <li key={x.taskId}>
              <button
                type="button"
                data-tally={x.taskId}
                className={`cl-tally ${chosen === x.taskId ? 'on' : ''}`}
                aria-pressed={chosen === x.taskId}
                onClick={() => pick(x.taskId)}
              >
                <b>{t('cleaning.times', { n: x.logs.length })}</b>
                <span>
                  <strong>{x.title}</strong>
                  <small>
                    {x.pace ? paceLabel(x.pace) : t('cleaning.last', { when: ago(x.logs[0].date, today) })}
                    {x.year !== undefined && ` · ${t('cleaning.work.year', { n: x.year })}`}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {member && (
          <>
            <h3>{t('cleaning.work.upcoming')}</h3>
            {upcoming.length ? (
              <ul className="cl-tallies">
                {upcoming.slice(0, 5).map(({ task, days }) => (
                  <li key={task.id}>
                    <button type="button" className="cl-tally" onClick={() => onOpenTask(task)}>
                      <CleaningIcon icon={task.icon} size={24} />
                      <span>
                        <strong>{task.title}</strong>
                        <small>{days <= 0 ? t('cleaning.now') : days === 1 ? t('common.tomorrow') : dateLabel(task.dueDate)}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">{t('cleaning.work.nothingUpcoming')}</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
