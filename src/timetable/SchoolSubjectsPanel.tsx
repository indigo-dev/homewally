import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import { newSubject, SUBJECT_COLORS, subjectMap } from '../lib/school';
import { schoolSubjectRoom, teachersForSubject, useSchoolExtras, useSchoolSettings } from '../lib/schoolExtras';
import { useStore } from '../store';
import type { Member, Subject } from '../types';
import { SchoolGradesPanel } from './SchoolGradesPanel';
import { SchoolTeachersPanel } from './SchoolTeachersPanel';

export function SchoolSubjectsPanel({ kids }: { kids: Member[] }) {
  const { school, paint } = useStore();
  const { teachers, grades, reportCards } = useSchoolExtras();
  const {
    settings: { enabledFeatures: features },
  } = useSchoolSettings();
  const [managing, setManaging] = useState<string>();
  const catalog = subjectMap(school, paint);
  return kids.map((kid) => {
    if (managing && managing !== kid.id) return null;
    const ids = new Set(kid.timetable?.cells.flat());
    for (const id of Object.keys(kid.timetable?.subjectRooms ?? {})) ids.add(id);
    if (features.teachers) {
      for (const teacher of teachers) if (teacher.memberId === kid.id) teacher.subjectIds.forEach((id) => ids.add(id));
    }
    if (features.grades) {
      for (const grade of grades) if (grade.memberId === kid.id) ids.add(grade.subjectId);
      for (const report of reportCards) if (report.memberId === kid.id) Object.keys(report.grades).forEach((id) => ids.add(id));
    }
    const subjects = [...catalog.values()].filter((s) => ids.has(s.id));
    return managing === kid.id ? (
      <ManageSubjects
        key={kid.id}
        kid={kid}
        subjects={subjects}
        teachersEnabled={features.teachers}
        onClose={() => setManaging(undefined)}
      />
    ) : (
      <SchoolGradesPanel
        key={kid.id}
        kid={kid}
        subjects={subjects}
        teachersEnabled={features.teachers}
        gradesEnabled={features.grades}
        onManage={() => setManaging(kid.id)}
      />
    );
  });
}

function ManageSubjects({
  kid,
  subjects,
  teachersEnabled,
  onClose,
}: {
  kid: Member;
  subjects: Subject[];
  teachersEnabled: boolean;
  onClose: () => void;
}) {
  const { school, paint, updateSchool, updateMember } = useStore();
  const { teachers, upsertTeacher } = useSchoolExtras();
  const [editing, setEditing] = useState<Subject>();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [assigned, setAssigned] = useState<string[]>([]);
  const [newTeacher, setNewTeacher] = useState('');
  const catalog = [...subjectMap(school, paint).values()];
  const kidTeachers = teachersEnabled ? teachers.filter((item) => item.memberId === kid.id) : [];
  const edit = (subject: Subject) => {
    setEditing(subject);
    setAdding(false);
    setRoom(schoolSubjectRoom(kidTeachers, kid, subject.id) ?? '');
    setAssigned(teachersForSubject(kidTeachers, kid.id, subject.id).map((item) => item.id));
    setNewTeacher('');
  };
  const match = catalog.find((s) => s.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
  const duplicate = kidTeachers.find((item) => item.name.toLocaleLowerCase() === newTeacher.trim().toLocaleLowerCase());
  const removeExtra = (subject: Subject) => {
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      if (!tt || tt.cells.some((row) => row.includes(subject.id))) return {};
      const subjectRooms = { ...tt.subjectRooms };
      delete subjectRooms[subject.id];
      return { timetable: { ...tt, subjectRooms } };
    });
    setRemoving(false);
    setEditing(undefined);
  };
  const save = (subject: Subject) => {
    if (!catalog.some((s) => s.id === subject.id)) updateSchool({ custom: [...school.custom, subject] });
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      return tt ? { timetable: { ...tt, subjectRooms: { ...tt.subjectRooms, [subject.id]: room.trim() } } } : {};
    });
    if (teachersEnabled) {
      for (const teacher of kidTeachers) {
        const selected = assigned.includes(teacher.id) || duplicate?.id === teacher.id;
        if (selected === teacher.subjectIds.includes(subject.id)) continue;
        upsertTeacher({
          ...teacher,
          subjectIds: selected ? [...teacher.subjectIds, subject.id] : teacher.subjectIds.filter((id) => id !== subject.id),
        });
      }
      if (newTeacher.trim() && !duplicate)
        upsertTeacher({ memberId: kid.id, name: newTeacher.trim(), subjectIds: [subject.id], isClassTeacher: false });
    }
    setEditing(undefined);
  };
  return (
    <div className="sx-wrap">
      <section className="sx-card">
        <div className="sx-sec-bar">
          <h3>
            {t('schoolMarks.manage')} · {kid.name}
          </h3>
          {!editing && !adding && (
            <div className="sx-sub-pills">
              <button className="btn" onClick={onClose}>
                {t('common.back')}
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  setName('');
                  setAdding(true);
                }}
              >
                {t('timetable.addSubject')}
              </button>
            </div>
          )}
        </div>
        {adding && (
          <form
            className="sx-subject-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) edit(match ?? newSubject(name, SUBJECT_COLORS[school.custom.length % SUBJECT_COLORS.length]));
            }}
          >
            <label className="field">
              {t('timetable.subjectName')}
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} list="sx-catalog" />
            </label>
            <datalist id="sx-catalog">
              {catalog.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
            <div className="sx-sub-pills">
              <button type="button" className="btn" onClick={() => setAdding(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn primary" disabled={!name.trim()}>
                {t('common.edit')}
              </button>
            </div>
          </form>
        )}
        {editing && (
          <form
            className="sx-subject-form"
            onSubmit={(e) => {
              e.preventDefault();
              save(editing);
            }}
          >
            <strong>
              {editing.name} · {kid.name}
            </strong>
            {teachersEnabled && (
              <>
                <div className="sx-sub-pills">
                  {kidTeachers.map((teacher) => (
                    <button
                      type="button"
                      key={teacher.id}
                      aria-pressed={assigned.includes(teacher.id)}
                      className={`chip ${assigned.includes(teacher.id) ? 'on' : 'off'}`}
                      onClick={() =>
                        setAssigned((ids) => (ids.includes(teacher.id) ? ids.filter((id) => id !== teacher.id) : [...ids, teacher.id]))
                      }
                    >
                      {teacher.name}
                    </button>
                  ))}
                </div>
                <label className="field">
                  {t('schoolExtras.addTeacherBtn')}
                  <input
                    value={newTeacher}
                    onChange={(e) => setNewTeacher(e.target.value)}
                    placeholder={t('schoolExtras.teacherNamePlaceholder')}
                  />
                </label>
              </>
            )}
            <label className="field">
              {t('schoolExtras.roomLabel')}
              <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder={t('schoolExtras.roomPlaceholder')} />
            </label>
            <div className="sx-sub-pills">
              {Object.hasOwn(kid.timetable?.subjectRooms ?? {}, editing.id) &&
                !kid.timetable?.cells.some((row) => row.includes(editing.id)) && (
                  <button type="button" className="btn" onClick={() => setRemoving(true)}>
                    {t('schoolExtras.removeExtra')}
                  </button>
                )}
              <button type="button" className="btn" onClick={() => setEditing(undefined)}>
                {t('common.cancel')}
              </button>
              <button className="btn primary">{t('common.save')}</button>
            </div>
          </form>
        )}
        {!adding &&
          !editing &&
          subjects.map((s) => {
            const room = schoolSubjectRoom(kidTeachers, kid, s.id);
            return (
              <div className="sx-subject-row" key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <div className="muted small">
                    {[
                      ...teachersForSubject(kidTeachers, kid.id, s.id).map((item) => item.name),
                      room && `${t('schoolExtras.roomShort')} ${room}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <button className="btn" onClick={() => edit(s)}>
                  {t('common.edit')}
                </button>
              </div>
            );
          })}
      </section>
      {removing && editing && (
        <ConfirmDialog
          title={t('schoolExtras.removeExtra')}
          confirmLabel={t('common.remove')}
          onConfirm={() => removeExtra(editing)}
          onClose={() => setRemoving(false)}
        >
          {t('schoolExtras.removeExtraHint', { name: kid.name, subject: editing.name })}
        </ConfirmDialog>
      )}
      {teachersEnabled && !adding && !editing && <SchoolTeachersPanel kid={kid} />}
    </div>
  );
}
