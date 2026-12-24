import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { newSubject, SUBJECT_COLORS, subjectMap } from '../lib/school';
import { schoolSubjectRoom, useSchoolExtras, useSchoolSettings } from '../lib/schoolExtras';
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

  const openAdd = (kid: Member) => {
    setEditing(null);
    setAddingKid(kid);
    setName('');
    setRoom('');
  };

  const openEdit = (kid: Member, subject: Subject) => {
    setAddingKid(null);
    setEditing({ kid, subject });
    setName(subject.name);
    setRoom(schoolSubjectRoom(features.teachers ? teachers : [], kid, subject.id) ?? '');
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
    closeDialog();
  };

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
              <label className="field">
                <span>{t('schoolExtras.roomLabel')}</span>
                <input
                  autoFocus={!isEditingCustom}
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
