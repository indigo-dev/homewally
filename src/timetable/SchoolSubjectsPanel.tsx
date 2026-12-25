import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { newSubject, SUBJECT_COLORS, subjectMap } from '../lib/school';
import {
  detachSubjectFromTeachers,
  schoolSubjectRoom,
  setSubjectTeacher,
  teachersForSubject,
  useSchoolExtras,
  useSchoolSettings,
} from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member, Subject } from '../types';
import { SchoolGradesPanel } from './SchoolGradesPanel';

export function SchoolSubjectsPanel({ kids }: { kids: Member[] }) {
  const { school, paint, updateSchool, updateMember } = useStore();
  const { teachers, grades, reportCards } = useSchoolExtras();
  const {
    settings: { enabledFeatures: features },
  } = useSchoolSettings();
  const catalogMap = subjectMap(school, paint);
  const catalog = [...catalogMap.values()];

  const [addingKid, setAddingKid] = useState<Member | null>(null);
  const [editing, setEditing] = useState<{ kid: Member; subject: Subject } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [isClassTeacher, setIsClassTeacher] = useState(false);

  const openAdd = (kid: Member) => {
    setEditing(null);
    setAddingKid(kid);
    setName('');
    setRoom('');
    setTeacherName('');
    setIsClassTeacher(false);
  };

  const openEdit = (kid: Member, subject: Subject) => {
    setAddingKid(null);
    setEditing({ kid, subject });
    setName(subject.name);
    setRoom(schoolSubjectRoom(features.teachers ? teachers : [], kid, subject.id) ?? '');
    const primary = features.teachers ? teachersForSubject(teachers, kid.id, subject.id)[0] : undefined;
    setTeacherName(primary?.name ?? '');
    setIsClassTeacher(primary?.isClassTeacher ?? false);
  };

  const handleTeacherNameChange = (memberId: string, nextValue: string) => {
    setTeacherName(nextValue);
    const trimmed = nextValue.trim().toLocaleLowerCase();
    if (!trimmed) {
      setIsClassTeacher(false);
      return;
    }
    const existing = teachers.find((x) => x.memberId === memberId && x.name.toLocaleLowerCase() === trimmed);
    if (existing) setIsClassTeacher(existing.isClassTeacher);
  };

  const closeDialog = () => {
    setAddingKid(null);
    setEditing(null);
    setRemoving(false);
  };

  const saveNewSubject = (kid: Member) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const match = catalog.find((s) => s.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase());
    const subject = match ?? newSubject(trimmed, SUBJECT_COLORS[school.custom.length % SUBJECT_COLORS.length]);
    if (!match) updateSchool({ custom: [...school.custom, subject] });
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      return tt ? { timetable: { ...tt, subjectRooms: { ...tt.subjectRooms, [subject.id]: room.trim() } } } : {};
    });
    if (features.teachers) setSubjectTeacher(kid.id, subject.id, teacherName, isClassTeacher);
    playSound('eventSaved');
    haptic('tap');
    closeDialog();
  };

  const saveEditedSubject = (kid: Member, subject: Subject) => {
    const isCustom = school.custom.some((s) => s.id === subject.id);
    const trimmedName = name.trim();
    if (isCustom && trimmedName && trimmedName !== subject.name) {
      updateSchool({
        custom: school.custom.map((s) => (s.id === subject.id ? { ...s, name: trimmedName } : s)),
      });
    }
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      return tt ? { timetable: { ...tt, subjectRooms: { ...tt.subjectRooms, [subject.id]: room.trim() } } } : {};
    });
    if (features.teachers) setSubjectTeacher(kid.id, subject.id, teacherName, isClassTeacher);
    playSound('eventSaved');
    haptic('tap');
    closeDialog();
  };

  const removeExtra = (kid: Member, subject: Subject) => {
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      if (!tt || tt.cells.some((row) => row.includes(subject.id))) return {};
      const subjectRooms = { ...tt.subjectRooms };
      delete subjectRooms[subject.id];
      return { timetable: { ...tt, subjectRooms } };
    });
    if (features.teachers) detachSubjectFromTeachers(kid.id, subject.id);
    closeDialog();
  };

  const activeKidId = addingKid?.id ?? editing?.kid.id;
  const kidTeachers = activeKidId ? teachers.filter((x) => x.memberId === activeKidId) : [];

  const renderTeacherFields = (memberId: string) =>
    features.teachers ? (
      <>
        <label className="field">
          <span>{t('schoolExtras.teacherModalTitle')}</span>
          <input
            value={teacherName}
            onChange={(e) => handleTeacherNameChange(memberId, e.target.value)}
            placeholder={t('schoolExtras.teacherNamePlaceholder')}
            list="sx-teachers"
          />
        </label>
        <datalist id="sx-teachers">
          {kidTeachers.map((teacher) => (
            <option key={teacher.id} value={teacher.name} />
          ))}
        </datalist>
        <label className={`sx-plan-toggle ${!teacherName.trim() ? 'muted' : ''}`}>
          <input
            type="checkbox"
            checked={Boolean(teacherName.trim()) && isClassTeacher}
            disabled={!teacherName.trim()}
            onChange={(e) => setIsClassTeacher(e.target.checked)}
          />
          <span>⭐ {t('schoolExtras.isClassTeacherLabel')}</span>
        </label>
      </>
    ) : null;

  const isEditingCustom = editing ? school.custom.some((s) => s.id === editing.subject.id) : false;
  const canRemoveEditing = editing
    ? Object.hasOwn(editing.kid.timetable?.subjectRooms ?? {}, editing.subject.id) &&
      !editing.kid.timetable?.cells.some((row) => row.includes(editing.subject.id))
    : false;

  return (
    <>
      {kids.map((kid) => {
        const ids = new Set(kid.timetable?.cells.flat());
        for (const id of Object.keys(kid.timetable?.subjectRooms ?? {})) ids.add(id);
        if (features.teachers) {
          for (const teacher of teachers) if (teacher.memberId === kid.id) teacher.subjectIds.forEach((id) => ids.add(id));
        }
        if (features.grades) {
          for (const grade of grades) if (grade.memberId === kid.id) ids.add(grade.subjectId);
          for (const report of reportCards) if (report.memberId === kid.id) Object.keys(report.grades).forEach((id) => ids.add(id));
        }
        const subjects = catalog.filter((s) => ids.has(s.id));
        return (
          <SchoolGradesPanel
            key={kid.id}
            kid={kid}
            subjects={subjects}
            teachersEnabled={features.teachers}
            gradesEnabled={features.grades}
            onAddSubject={() => openAdd(kid)}
            onEditSubject={(subject) => openEdit(kid, subject)}
          />
        );
      })}

      {addingKid && (
        <Modal label={`${t('schoolMarks.addSubject')} · ${addingKid.name}`} onClose={closeDialog}>
          <form
            className="modal event-editor sm-sheet"
            onSubmit={(e) => {
              e.preventDefault();
              saveNewSubject(addingKid);
            }}
          >
            <div className="event-editor-head">
              <h2>
                {t('schoolMarks.addSubject')} · {addingKid.name}
              </h2>
              <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={closeDialog}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <label className="field">
                <span>{t('timetable.subjectName')}</span>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} list="sx-catalog" required />
              </label>
              <datalist id="sx-catalog">
                {catalog.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
              {renderTeacherFields(addingKid.id)}
              <label className="field">
                <span>{t('schoolExtras.roomLabel')}</span>
                <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder={t('schoolExtras.roomPlaceholder')} />
              </label>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={closeDialog}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn primary" disabled={!name.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editing && !removing && (
        <Modal label={`${editing.subject.name} · ${editing.kid.name}`} onClose={closeDialog}>
          <form
            className="modal event-editor sm-sheet"
            onSubmit={(e) => {
              e.preventDefault();
              saveEditedSubject(editing.kid, editing.subject);
            }}
          >
            <div className="event-editor-head">
              <h2>
                {editing.subject.name} · {editing.kid.name}
              </h2>
              <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={closeDialog}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              {isEditingCustom && (
                <label className="field">
                  <span>{t('timetable.subjectName')}</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} required />
                </label>
              )}
              {renderTeacherFields(editing.kid.id)}
              <label className="field">
                <span>{t('schoolExtras.roomLabel')}</span>
                <input
                  autoFocus={!isEditingCustom && !features.teachers}
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder={t('schoolExtras.roomPlaceholder')}
                />
              </label>
            </div>
            <div className="event-editor-foot">
              {canRemoveEditing && (
                <button type="button" className="btn danger" onClick={() => setRemoving(true)}>
                  {t('schoolExtras.removeExtra')}
                </button>
              )}
              <button type="button" className="btn" onClick={closeDialog}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn primary" disabled={isEditingCustom && !name.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {removing && editing && (
        <ConfirmDialog
          title={t('schoolExtras.removeExtra')}
          confirmLabel={t('common.remove')}
          onConfirm={() => removeExtra(editing.kid, editing.subject)}
          onClose={() => setRemoving(false)}
        >
          {t('schoolExtras.removeExtraHint', { name: editing.kid.name, subject: editing.subject.name })}
        </ConfirmDialog>
      )}
    </>
  );
}
