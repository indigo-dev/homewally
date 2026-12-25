import { useMemo, useState, type CSSProperties } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor } from '../lib/school';
import { useSchoolExtras, type SchoolTeacher } from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';

export function SchoolTeachersPanel({ kid: activeKid }: { kid: Member }) {
  const { school, paint } = useStore();
  const { teachers, upsertTeacher, toggleClassTeacher, removeTeacher } = useSchoolExtras();
  const subjects = subjectMap(school, paint);

  const [removing, setRemoving] = useState<SchoolTeacher>();

  const [editing, setEditing] = useState<{ teacher?: SchoolTeacher } | null>(null);
  const [name, setName] = useState('');
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [isClassTeacher, setIsClassTeacher] = useState(false);
  const [room, setRoom] = useState('');
  const [note, setNote] = useState('');

  const kidSubjects = useMemo(() => {
    if (!activeKid?.timetable) return [...subjects.values()];
    const used = new Set<string>();
    for (const row of activeKid.timetable.cells) {
      for (const id of row) if (id) used.add(id);
    }
    return subjectsFor(activeKid.timetable.schoolType, school, paint).sort((a, b) => Number(used.has(b.id)) - Number(used.has(a.id)));
  }, [activeKid, school, paint, subjects]);

  const kidTeachers = useMemo(
    () =>
      activeKid
        ? teachers
            .filter((x) => x.memberId === activeKid.id)
            .sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher) || a.name.localeCompare(b.name))
        : [],
    [activeKid, teachers],
  );

  const openEditor = (teacher?: SchoolTeacher) => {
    setName(teacher?.name ?? '');
    setSubjectIds(teacher?.subjectIds ?? []);
    setIsClassTeacher(teacher?.isClassTeacher ?? false);
    setRoom(teacher?.room ?? '');
    setNote(teacher?.note ?? '');
    setEditing({ teacher });
  };

  const toggleSub = (id: string) => setSubjectIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    upsertTeacher({
      id: editing?.teacher?.id,
      memberId: activeKid.id,
      name: name.trim(),
      subjectIds,
      isClassTeacher,
      room: room.trim() || undefined,
      note: note.trim() || undefined,
    });
    playSound('eventSaved');
    haptic('tap');
    setEditing(null);
  };

  return (
    <>
      {removing && (
        <ConfirmDialog
          title={t('common.delete')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemoving(undefined)}
          onConfirm={() => {
            removeTeacher(removing.id);
            setRemoving(undefined);
          }}
        >
          {t('schoolExtras.removeNamed', { name: removing.name })}
        </ConfirmDialog>
      )}
      <section className="sx-card">
        <div className="sx-sec-bar">
          <div>
            <h3 className="sx-sec-head">
              <span className="sx-sec-orb" aria-hidden>
                👩‍🏫
              </span>
              {t('schoolExtras.allTeachersTitle')}
            </h3>
            <span className="muted small">{t('schoolExtras.allTeachersHint')}</span>
          </div>
          <button type="button" className="btn primary" onClick={() => openEditor()}>
            + {t('schoolExtras.addTeacherBtn')}
          </button>
        </div>

        {kidTeachers.length === 0 ? (
          <div className="sx-empty-center">
            <span className="sx-empty-big" aria-hidden>
              👩‍🏫
            </span>
            <strong>{t('schoolExtras.noTeachersYet')}</strong>
            <p className="muted small">{t('schoolExtras.noTeachersHint')}</p>
          </div>
        ) : (
          <div className="sx-teacher-grid">
            {kidTeachers.map((teacher) => (
              <article key={teacher.id} className={`sx-teacher-card ${teacher.isClassTeacher ? 'class-lead' : ''}`}>
                <div className="sx-teacher-head">
                  <span className="sx-teacher-avatar" aria-hidden>
                    {teacher.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="sx-teacher-info">
                    <strong>{teacher.name}</strong>
                    {teacher.isClassTeacher && <span className="sx-class-badge">{t('schoolExtras.classTeacherBadge')}</span>}
                    {teacher.room && (
                      <span className="muted small">
                        {t('schoolExtras.roomShort')} {teacher.room}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className={`sx-star-btn ${teacher.isClassTeacher ? 'on' : ''}`}
                    title={t('schoolExtras.toggleClassTeacherHint')}
                    aria-pressed={teacher.isClassTeacher}
                    onClick={() => {
                      const next = toggleClassTeacher(teacher.id);
                      playSound(next ? 'todoDone' : 'shopPop');
                      haptic('tap');
                    }}
                  >
                    {teacher.isClassTeacher ? '★' : '☆'}
                  </button>
                  <button type="button" className="icon-btn" aria-label={t('common.edit')} onClick={() => openEditor(teacher)}>
                    ✎
                  </button>
                  <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => setRemoving(teacher)}>
                    ✕
                  </button>
                </div>

                <div className="sx-row-tags">
                  {teacher.subjectIds.length > 0 ? (
                    teacher.subjectIds.map((sid) => {
                      const sub = subjects.get(sid);
                      if (!sub) return null;
                      return (
                        <span key={sid} className="sx-tag sub" style={{ '--sub-c': sub.color } as CSSProperties}>
                          {sub.name}
                        </span>
                      );
                    })
                  ) : (
                    <span className="muted small">{t('schoolExtras.noSubjectsAssigned')}</span>
                  )}
                </div>

                {teacher.note && <p className="muted small sx-teacher-meta">{teacher.note}</p>}
              </article>
            ))}
          </div>
        )}
      </section>

      {editing && (
        <Modal onClose={() => setEditing(null)} label={t('schoolExtras.teacherModalTitle')}>
          <form className="modal event-editor" onSubmit={submit}>
            <div className="event-editor-head">
              <h2>👩‍🏫 {editing.teacher ? t('schoolExtras.editTeacherTitle') : t('schoolExtras.addTeacherBtn')}</h2>
              <button type="button" className="icon-btn" onClick={() => setEditing(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <div className="field-row">
                <label className="field" style={{ flex: 2 }}>
                  <span>{t('schoolExtras.teacherNameLabel')}</span>
                  <input
                    type="text"
                    autoFocus={!editing.teacher}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('schoolExtras.teacherNamePlaceholder')}
                  />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  <span>{t('schoolExtras.roomLabel')}</span>
                  <input
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder={t('schoolExtras.roomPlaceholder')}
                  />
                </label>
              </div>
              <label className="sx-plan-toggle">
                <input type="checkbox" checked={isClassTeacher} onChange={(e) => setIsClassTeacher(e.target.checked)} />
                <span>⭐ {t('schoolExtras.isClassTeacherLabel')}</span>
              </label>
              <div className="field">
                <span>{t('schoolExtras.teacherSubjectsLabel')}</span>
                <div className="sx-sub-pills">
                  {kidSubjects.map((sub) => {
                    const on = subjectIds.includes(sub.id);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        className={`chip tinted ${on ? 'on' : 'off'}`}
                        style={{
                          borderColor: on ? sub.color : undefined,
                          background: on ? `color-mix(in srgb, ${sub.color} 22%, var(--surface))` : undefined,
                        }}
                        aria-pressed={on}
                        onClick={() => toggleSub(sub.id)}
                      >
                        <span className="sx-dot" style={{ background: sub.color }} />
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="field">
                <span>{t('schoolExtras.teacherNoteLabel')}</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('schoolExtras.teacherNotePlaceholder')}
                />
              </label>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="submit" className="btn primary" disabled={!name.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
