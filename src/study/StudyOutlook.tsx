import { useEffect, useMemo } from 'react';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { addDays, dayKey, fmt } from '../lib/dates';
import { useSize } from '../lib/hooks';
import {
  computeLiveCourseStatus,
  isOverdue,
  openDeadlines,
  studyDay,
  type StudyDeadline,
  type StudySettings,
  type StudyState,
} from '../lib/study';
import {
  activeInWeek,
  buildHorizon,
  courseLanes,
  dueInWeek,
  findCrunch,
  mondayOf,
  personLanes,
  weekForPick,
  weekOf,
} from '../lib/studyHorizon';
import { useStore } from '../store';
import type { Member } from '../types';
import { DueCard } from './DueCard';
import { SemesterStrip } from './SemesterStrip';

/** Untouched for this long, the view returns to today. */
const BACK_TO_TODAY_MS = 25_000;
const short = (date: Date) => fmt(date, { day: 'numeric', month: 'short' });

const startsIn = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? t('study.inMin', { n: m }) : m === 0 ? t('study.inHours', { h }) : t('study.inHoursMin', { h, m });
};

export function StudyOutlook({
  state,
  settings,
  people,
  picked,
  setPicked,
  monday,
  setMonday,
  busy,
  isCompleting,
  hat,
  onHatGone,
  onToggle,
  onEdit,
  onStart,
  onCourse,
  onAddCourse,
  onAddDeadline,
  onImport,
  onSchedule,
}: {
  state: StudyState;
  settings: StudySettings;
  people: Member[];
  picked?: string;
  setPicked: (id?: string) => void;
  /** Monday of the open week, undefined for this week. A new entry starts there. */
  monday?: string;
  setMonday: (monday?: string) => void;
  /** a dialog is open: do not travel back meanwhile */
  busy: boolean;
  isCompleting: (id: string) => boolean;
  /** key of a fresh "last exam done", the hat flies once */
  hat?: number;
  onHatGone: () => void;
  onToggle: (d: StudyDeadline) => void;
  onEdit: (d: StudyDeadline) => void;
  onStart: (id: string, startOn: string) => void;
  onCourse: (id: string, date: string) => void;
  onAddCourse: () => void;
  onAddDeadline: () => void;
  onImport: () => void;
  onSchedule: () => void;
}) {
  const { paint, memberById } = useStore();
  const now = useMinute();
  const today = dayKey(now);
  const [wrap, { width }] = useSize<HTMLDivElement>('width');
  const compact = width > 0 && width < 620;
  const horizon = useMemo(() => buildHorizon(state.deadlines, settings, new Date(`${today}T12:00`)), [state.deadlines, settings, today]);

  // The open week is remembered as a date: a term that starts elsewhere must not shift it.
  const week = monday ? Math.max(0, Math.min(horizon.weeks - 1, weekOf(horizon, monday))) : horizon.today;
  const setWeek = (w: number) => setMonday(w === horizon.today ? undefined : dayKey(mondayOf(horizon, w)));
  const pick = (d: StudyDeadline) => {
    setMonday(weekForPick(d, now, monday));
    setPicked(d.id);
  };
  const pickedItem = state.deadlines.find((d) => d.id === picked);
  useEffect(() => {
    if ((!monday && !picked) || busy) return;
    const timer = window.setTimeout(() => {
      setMonday(undefined);
      setPicked(undefined);
    }, BACK_TO_TODAY_MS);
    return () => window.clearTimeout(timer);
  }, [monday, picked, busy, state, setPicked, setMonday]);

  const owners = new Set([...state.courses, ...state.deadlines].map((e) => e.memberId));
  const several = owners.size > 1;
  const lanes = useMemo(
    () =>
      several
        ? personLanes(state.courses, state.deadlines, people, t('training.personNone'))
        : courseLanes(state.courses, state.deadlines, t('study.otherLane')),
    [several, state.courses, state.deadlines, people],
  );
  const crunch = useMemo(() => findCrunch(horizon, state.deadlines, today), [horizon, state.deadlines, today]);

  // The same frame carries both states: its width is measured once, when it appears.
  if (!state.courses.length && !state.deadlines.length)
    return (
      <div className="std-outlook" ref={wrap}>
        <section className="std-card std-empty">
          <h2>{t('study.emptyTitle')}</h2>
          <p>{t('study.emptyHint')}</p>
          <div className="std-actions">
            <button type="button" className="btn primary" onClick={onAddCourse}>
              {t('study.addCourseBtn')}
            </button>
            <button type="button" className="btn" onClick={onAddDeadline}>
              {t('study.addDeadlineBtn')}
            </button>
            <button type="button" className="btn" onClick={onImport}>
              {t('study.importIcsBtn')}
            </button>
          </div>
        </section>
      </div>
    );

  const away = week - horizon.today;
  const when =
    away === 0
      ? t('study.horizonThisWeek')
      : away === 1
        ? t('study.horizonNextWeek')
        : away > 0
          ? t('study.inWeeks', { n: away })
          : t('study.weeksAgo', { n: -away });
  const dueAll = dueInWeek(horizon, state.deadlines, week);
  const late = openDeadlines(state.deadlines).filter((d) => isOverdue(d, now));
  const due = dueAll.filter((d) => !d.done && !late.includes(d));
  const finished = dueAll.filter((d) => d.done);
  const head =
    away < 0 ? `${when}: ${t('study.finishedCount', { n: finished.length })}` : `${when}: ${t('study.dueCount', { n: due.length })}`;
  const crunchName = crunch && several && crunch.memberId ? memberById.get(crunch.memberId)?.name : undefined;
  const crunchText =
    crunch &&
    `${crunchName ? `${crunchName}: ` : ''}${t('study.crunch', {
      from: short(mondayOf(horizon, crunch.week)),
      to: short(addDays(mondayOf(horizon, crunch.week + crunch.span - 1), 6)),
      n: crunch.n,
    })}`;

  const active = activeInWeek(horizon, state.deadlines, week, today).filter((d) => !late.includes(d));
  const rest = openDeadlines(state.deadlines).filter((d) => !late.includes(d) && !active.includes(d) && weekOf(horizon, d.date) >= week);
  const done = state.deadlines.filter((d) => d.done).sort((a, b) => b.date.localeCompare(a.date));

  const live = computeLiveCourseStatus(studyDay(state, now, settings).courses, now);
  const next = live.current?.course ?? live.next?.course;
  const nextName = several && next?.memberId ? memberById.get(next.memberId)?.name : undefined;

  const courseOf = (d: StudyDeadline) => state.courses.find((c) => c.id === d.courseId);
  const colorOf = (d: StudyDeadline) => {
    const member = several && d.memberId ? memberById.get(d.memberId) : undefined;
    const color = member?.color ?? courseOf(d)?.color;
    return color ? paint(color) : 'var(--muted)';
  };
  const cards = (items: StudyDeadline[]) => (
    <ul className="std-dues">
      {items.map((d) => (
        <DueCard
          key={d.id}
          item={d}
          course={courseOf(d)?.short ?? d.formerCourse}
          color={colorOf(d)}
          member={several && d.memberId ? memberById.get(d.memberId) : undefined}
          now={now}
          picked={picked === d.id}
          completing={isCompleting(d.id)}
          onPick={() => (picked === d.id ? setPicked(undefined) : pick(d))}
          onToggle={() => onToggle(d)}
          onEdit={() => onEdit(d)}
          onStart={(startOn) => onStart(d.id, startOn)}
        />
      ))}
    </ul>
  );
  const from = mondayOf(horizon, week);
  const agenda = compact
    ? Array.from({ length: 7 }, (_, i) => ({ date: addDays(from, i), ...studyDay(state, addDays(from, i), settings) })).filter(
        (d) => d.courses.length > 0 && dayKey(d.date) >= (away === 0 ? today : ''),
      )
    : [];

  const nextCard = away === 0 && next && (
    <button type="button" className="std-next" onClick={() => onCourse(next.id, today)}>
      <small>
        {live.current ? t('study.nowUntil', { time: next.end }) : startsIn(live.next!.startsInMin)}
        {nextName && ` · ${nextName}`}
      </small>
      <b>{next.title}</b>
      <span>{[next.start, next.room].filter(Boolean).join(' · ')}</span>
    </button>
  );

  return (
    <div className="std-outlook" ref={wrap}>
      <header className="std-head">
        <div>
          <h2 aria-live="polite">{head}</h2>
          {away === 0 && crunch ? (
            <button type="button" className="std-crunch-line" onClick={() => setWeek(crunch.week)}>
              {crunchText} ›
            </button>
          ) : (
            <p>
              {short(from)} – {short(addDays(from, 6))}
            </p>
          )}
        </div>
        {away !== 0 ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setWeek(horizon.today);
              setPicked(undefined);
            }}
          >
            {t('common.today')}
          </button>
        ) : (
          !compact && nextCard
        )}
      </header>

      <section className="std-card std-strip-card">
        {width > 0 && lanes.length > 0 && (
          <SemesterStrip
            horizon={horizon}
            lanes={lanes}
            people={several}
            state={state}
            settings={settings}
            week={week}
            label={head}
            picked={picked}
            crunch={crunch}
            compact={compact}
            isCompleting={isCompleting}
            onWeek={setWeek}
            onPick={(id) => {
              const d = state.deadlines.find((v) => v.id === id);
              if (d) pick(d);
            }}
            onStart={onStart}
            onCourse={onCourse}
          />
        )}
        {hat !== undefined && (
          <svg key={hat} className="std-hat" viewBox="0 0 120 90" aria-hidden onAnimationEnd={onHatGone}>
            <path className="std-hat-cap" d="M34 46v20c0 7 52 7 52 0V46L60 57Z" />
            <path className="std-hat-top" d="M60 14 112 36 60 58 8 36Z" />
            <path className="std-hat-cord" d="M60 36 98 44v22" />
            <circle className="std-hat-tip" cx="98" cy="70" r="5" />
          </svg>
        )}
      </section>

      {compact && nextCard}

      {late.length > 0 && away === 0 && (
        <section>
          <h3 className="std-alert">{t('study.overdue')}</h3>
          {cards(late)}
        </section>
      )}
      {away >= 0 && (
        <section>
          <h3>{t(away === 0 ? 'study.activeNow' : 'study.activeThen')}</h3>
          {active.length ? cards(active) : <p className="std-quiet">{t('study.nothingActive')}</p>}
        </section>
      )}
      {agenda.length > 0 && (
        <section className="std-card std-agenda">
          {agenda.map((d) => (
            <div key={dayKey(d.date)}>
              <b className={dayKey(d.date) === today ? 'is-today' : ''}>{fmt(d.date, { weekday: 'short' })}</b>
              <span>
                {d.courses.map((c) => (
                  <button key={c.id} type="button" onClick={() => onCourse(c.id, dayKey(d.date))}>
                    <i aria-hidden style={{ background: paint(c.color) }} />
                    <strong>{c.start}</strong> {c.title}
                    {c.room && <small> · {c.room}</small>}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </section>
      )}

      {rest.length > 0 && (
        <section>
          <h3>{t(away < 0 ? 'study.stillOpen' : 'study.comingUp')}</h3>
          {cards(rest)}
        </section>
      )}
      {away !== 0 && finished.length > 0 && <section>{cards(finished)}</section>}
      {away === 0 && done.length > 0 && (
        <details className="std-done" open={pickedItem?.done || undefined}>
          <summary>
            {t('study.completedTitle')} · {done.length}
          </summary>
          {cards(done)}
        </details>
      )}
      {today > settings.termEnd && (
        <button type="button" className="btn std-term-over" onClick={onSchedule}>
          {t('study.termOver', { term: settings.termName })} ›
        </button>
      )}
    </div>
  );
}
