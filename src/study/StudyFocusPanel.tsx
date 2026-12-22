import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { usePersisted } from '../lib/persisted';
import { weeklyStudyMinutes, type StudyState } from '../lib/study';
import { toggleFocus, studyFocusStore } from '../lib/studyFocus';
import type { Member } from '../types';

export function StudyFocusPanel({ people, state, now }: { people: Member[]; state: StudyState; now: Date }) {
  const run = usePersisted(studyFocusStore);
  const [preset, setPreset] = useState(25);
  const [choice, setChoice] = useState<string | null>(null);
  const [course, setCourse] = useState<string>();
  const [reset, setReset] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const id = people.length === 1 ? people[0].id : people.find((m) => m.id === choice)?.id;
  const courses = state.courses.filter((c) => c.memberId === id);
  const selected = courses.find((c) => c.id === course);
  const minutes = run?.minutes ?? preset;
  const pause = run?.pause ?? preset < 25;
  const running = !!run?.end;
  const remaining = run ? (run.end === null ? run.remaining : Math.max(0, run.end - clock)) : minutes * 60000;
  const seconds = Math.ceil(remaining / 1000);
  const owner = people.find((m) => m.id === run?.memberId);
  const activeCourse = state.courses.find((c) => c.id === run?.courseId && c.memberId === run?.memberId);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setClock(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [running]);
  if (run && run.memberId && !owner) return <p className="std-card">{t('study.otherFocus')}</p>;
  return (
    <section className="std-card std-focus-card">
      <div className="std-focus-ring">
        <svg className={`std-timer-svg ${pause ? 'break' : ''}`} width="210" height="210" viewBox="0 0 210 210" role="timer">
          <circle className="std-ring-bg" cx="105" cy="105" r="86" />
          <circle
            className="std-ring-fg"
            cx="105"
            cy="105"
            r="86"
            pathLength="1"
            strokeDasharray="1"
            strokeDashoffset={1 - remaining / (minutes * 60000)}
          />
          <text x="105" y="114" textAnchor="middle" className="std-timer-txt">
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
          </text>
          <text x="105" y="138" textAnchor="middle" className="std-timer-sub">
            {t(pause ? 'study.breakMode' : 'study.focusMode')}
          </text>
        </svg>
      </div>
      <div className="std-focus-panel">
        {run ? (
          <strong>
            {owner?.name ?? t('training.personNone')} · {activeCourse?.title ?? t(pause ? 'study.breakMode' : 'study.focusGeneral')}
          </strong>
        ) : (
          people.length > 1 && (
            <PersonPicker
              mode="single"
              members={people}
              label={t('training.personLabel')}
              value={id ?? null}
              onChange={(v) => {
                setChoice(v);
                setCourse(undefined);
              }}
            />
          )
        )}
        <div className="std-focus-actions">
          <button
            className="btn primary"
            disabled={!!people.length && !run && !id}
            onClick={() => setClock(toggleFocus(run, minutes, id, selected?.id))}
          >
            {t(running ? 'meds.pause' : run ? 'study.resume' : 'study.startTimer')}
          </button>
          {run && (
            <button className="btn" onClick={() => setReset(true)}>
              {t('common.reset')}
            </button>
          )}
        </div>
        {!run && (
          <>
            <div className="std-focus-presets">
              {[25, 45, 60, 5, 15].map((m) => (
                <button key={m} className={`chip ${preset === m ? 'on' : ''}`} aria-pressed={preset === m} onClick={() => setPreset(m)}>
                  {m < 25 ? '☕' : '🎯'} {m} min
                </button>
              ))}
            </div>
            {!pause && !!courses.length && (
              <div className="std-pill-row std-focus-courses">
                <button className={`chip ${!selected ? 'on' : ''}`} onClick={() => setCourse(undefined)}>
                  {t('study.focusGeneral')}
                </button>
                {courses.map((c) => (
                  <button key={c.id} className={`chip ${selected === c ? 'on' : ''}`} title={c.title} onClick={() => setCourse(c.id)}>
                    {c.short}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <span>
          {t('study.focusWeek')}:{' '}
          {weeklyStudyMinutes(
            state.sessions.filter((s) => s.memberId === (run ? run.memberId : id)),
            now,
          )}{' '}
          min
        </span>
      </div>
      {reset && run && (
        <ConfirmDialog
          title={t('study.stopFocus')}
          confirmLabel={t('common.reset')}
          onClose={() => setReset(false)}
          onConfirm={() => {
            if (studyFocusStore.get() === run) studyFocusStore.set(null);
            setReset(false);
          }}
        >
          <p>{t('study.stopHint')}</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
