import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { dayKey, daysBetweenYmd } from '../lib/dates';
import {
  lastMatchingWorkoutLog,
  trainingFocus,
  type TrainingSettings,
  type TrainingState,
  type WorkoutLog,
  type WorkoutPlanItem,
} from '../lib/training';
import { isMilestone, trainingBounce, trainingSuccess } from '../lib/trainingBounce';
import type { Member } from '../types';
import { BounceTrack, type Launch } from './BounceTrack';
import { dayName, dayNameIn, facts, keptUp } from './wording';

/** One person: what is due, how often it worked out, and the track. */
export function TrainingLane({
  member,
  state,
  settings,
  today,
  compact,
  alive,
  launch,
  highlight,
  onDone,
  onOpenLog,
  onResume,
  onSelect,
}: {
  member?: Member;
  state: TrainingState;
  settings: TrainingSettings;
  today: Date;
  compact: boolean;
  alive: boolean;
  launch?: Launch;
  highlight?: WorkoutPlanItem;
  onDone: (item: WorkoutPlanItem, power: number) => void;
  onOpenLog: (log: WorkoutLog) => void;
  onResume: () => void;
  /** with several people: show only this one */
  onSelect?: () => void;
}) {
  const bounce = useMemo(() => trainingBounce(state, today, settings, member?.id), [state, today, settings, member?.id]);
  const focus = useMemo(() => trainingFocus(state, today, settings), [state, today, settings]);
  const success = useMemo(() => trainingSuccess(state.logs, today), [state.logs, today]);
  const [chosen, setChosen] = useState<string>();
  const [picked, setPicked] = useState<number>();

  const item = focus.open.find((p) => p.id === chosen) ?? focus.open[0];
  const todayKey = dayKey(today);
  const doneToday = state.logs.some((l) => l.date === todayKey);
  const last = item && lastMatchingWorkoutLog(state.logs, item, todayKey);
  const next =
    focus.next &&
    t('training.nextUp', { day: dayNameIn(daysBetweenYmd(todayKey, dayKey(focus.next.date)), today), title: focus.next.item.title });

  let headline: string;
  let line: string | undefined;
  if (bounce.paused) {
    headline = t('training.pausedTitle');
    line = t('training.pausedLine');
  } else if (item) {
    headline = t(doneToday ? 'training.alsoToday' : 'training.todayTitle', { title: item.title });
    line = [
      t('training.minutes', { n: item.durationMin }),
      last ? t('training.lastTime', { day: dayName(last.date, today), facts: facts(last) }) : item.notes || t('training.firstTime'),
    ].join(' · ');
  } else if (doneToday) {
    headline = isMilestone(success.total)
      ? success.total === 1
        ? t('training.firstDone')
        : t('training.milestone', { n: success.total })
      : t('training.doneTitle');
    line = next || undefined;
  } else {
    headline = next ? t('training.freeTitle') : t('training.idleTitle');
    line = next ?? t('training.idleLine');
  }

  const point = picked === undefined ? undefined : bounce.points.find((p) => p.day === picked);
  const highlighted = highlight ? state.logs.filter((l) => l.planId === highlight.id && l.date <= todayKey).length : 0;
  const Name = member ? (
    <>
      <Avatar member={member} size={compact ? 32 : 36} ring={false} />
      <span>{member.name}</span>
    </>
  ) : (
    <span>{t('training.personNone')}</span>
  );

  return (
    <section
      className={`trn-card trn-lane ${compact ? 'is-compact' : ''}`}
      style={member ? ({ '--lane': member.color } as React.CSSProperties) : undefined}
      aria-label={member?.name ?? t('training.personNone')}
    >
      <div className="trn-lane-head">
        <div className="trn-lane-copy">
          {onSelect ? (
            <button type="button" className="trn-who" onClick={onSelect}>
              {Name}
            </button>
          ) : (
            !compact && <div className="trn-who">{Name}</div>
          )}
          <h2>{headline}</h2>
          {line && <p>{line}</p>}
          {focus.open.length > 1 && !bounce.paused && (
            <div className="chip-row" role="group" aria-label={t('training.chooseWorkout')}>
              {focus.open.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`chip ${p === item ? 'on' : ''}`}
                  aria-pressed={p === item}
                  onClick={() => setChosen(p.id)}
                >
                  {p.title}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="trn-lane-side">
          {success.total > 0 && (
            <div className="trn-pride">
              <strong className="trn-count">{t('training.times', { n: success.fourWeeks })}</strong>
              <span>{t('training.inFourWeeks')}</span>
              <small>{keptUp(success)}</small>
            </div>
          )}
          {bounce.paused ? (
            <button type="button" className="btn primary" onClick={onResume}>
              {t('training.resumePlanBtn')}
            </button>
          ) : (
            item && (
              <button
                type="button"
                className="btn primary trn-do"
                aria-label={t('training.doneAria', { title: item.title })}
                onClick={() => onDone(item, 0.45)}
              >
                {t('training.doneBtn')}
              </button>
            )
          )}
        </div>
      </div>
      <BounceTrack
        bounce={bounce}
        today={today}
        compact={compact}
        canJump={!!item && !bounce.paused}
        launch={launch}
        highlight={highlight?.id}
        picked={picked}
        alive={alive}
        onJump={(power) => item && onDone(item, power)}
        onPick={(day) => setPicked(day === picked ? undefined : day)}
        label={t('training.trackAria', { n: success.fourWeeks })}
      />
      <div className="trn-echo" aria-live="polite">
        {point ? (
          point.logs.map((log) => (
            <button key={log.id} type="button" className="trn-echo-log" onClick={() => onOpenLog(log)}>
              <b>{log.title}</b> {dayName(log.date, today)} · {facts(log)}
            </button>
          ))
        ) : highlight ? (
          <span>
            <b>{highlight.title}</b> {highlighted ? t('training.doneSoFar', { n: highlighted }) : t('training.firstTime')}
          </span>
        ) : item && !doneToday ? (
          <span>{t('training.pressHint')}</span>
        ) : null}
      </div>
    </section>
  );
}
