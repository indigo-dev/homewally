import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { parseStudyIcs } from '../lib/academicIcs';
import { isStudyFeatureEnabled, studyStore, type StudySettings, type StudyState } from '../lib/study';
import type { Member } from '../types';

export function StudyImport({
  text,
  people,
  state,
  settings,
  onClose,
  onSaved,
}: {
  text: string;
  people: Member[];
  state: StudyState;
  settings: StudySettings;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  const id = people.length === 1 ? people[0].id : people.find((m) => m.id === choice)?.id;
  const plan = useMemo(() => parseStudyIcs(text, state, id, new Date(), settings), [text, state, id, settings]);
  const enabled = isStudyFeatureEnabled(settings, 'deadlines');
  const deadlines = enabled ? plan.deadlines : [];
  const skipped = enabled ? plan.skippedEntries : [...plan.skippedEntries, ...plan.deadlines.map((d) => `${d.date} · ${d.title}`)];
  const ready = !people.length || !!id;
  const count = plan.courses.length + deadlines.length;
  function save() {
    studyStore.set((cur) => ({ ...cur, courses: [...cur.courses, ...plan.courses], deadlines: [...cur.deadlines, ...deadlines] }));
    onSaved(t('study.importIcsDone', { courses: plan.courses.length, deadlines: deadlines.length }));
  }
  return (
    <Modal label={t('study.preview')} onClose={onClose}>
      <div className="modal event-editor std-editor">
        <div className="event-editor-head">
          <h2>{t('study.preview')}</h2>
        </div>
        <div className="event-editor-body">
          {people.length ? (
            <PersonPicker mode="single" members={people} label={t('training.personLabel')} value={id ?? null} onChange={setChoice} />
          ) : (
            t('training.personNone')
          )}
          <p>{t('study.importWindow')}</p>
          {!ready ? (
            <p>{t('study.choose')}</p>
          ) : (
            <>
              {skipped.length > 0 && (
                <details>
                  <summary>{t('study.skipped', { n: skipped.length })}</summary>
                  <ul>
                    {skipped.map((entry, i) => (
                      <li key={i}>{entry}</li>
                    ))}
                  </ul>
                </details>
              )}
              {!count && <p>{t('study.importIcsEmpty')}</p>}
              {plan.courses.map((c) => (
                <div className="std-card" key={c.id}>
                  <b>
                    {c.title} · {c.start}–{c.end} {c.room}
                  </b>
                  {c.dates?.join(', ')}
                </div>
              ))}
              {deadlines.map((d) => (
                <div className="std-card" key={d.id}>
                  <b>
                    {t(`study.deadlineKinds.${d.kind}`)} · {d.title}
                  </b>
                  {d.date} {d.time} {state.courses.find((c) => c.id === d.courseId)?.title}
                </div>
              ))}
            </>
          )}
        </div>
        <div className="event-editor-foot">
          <button className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" disabled={!ready || !count} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
