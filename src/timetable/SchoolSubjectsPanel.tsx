import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { useSessionState } from '../lib/hooks';
import { catalogColor, newSubject, SUBJECT_COLORS, subjectMap } from '../lib/school';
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
import { PackHintField } from './SchoolExtrasPanels';
import { SchoolGradesPanel } from './SchoolGradesPanel';

/** Subject IDs of both weeks (A/B). */
const planIds = (tt: Member['timetable']) => [...(tt?.cells ?? []), ...(tt?.cellsB ?? [])].flat();
const isInPlan = (tt: Member['timetable'], id: string) => planIds(tt).includes(id);

export function SchoolSubjectsPanel({ kids }: { kids: Member[] }) {
  const { school, members, paint, updateSchool, updateMember } = useStore();
  const { teachers, grades, reportCards, packHints, exams, homework, supplies, setPackHint } = useSchoolExtras();
  const [kidId, setKidId] = useSessionState<string>('timetable:subjectsKid', '');
  const kid = kids.find((k) => k.id === kidId) ?? kids[0];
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
  const [hint, setHint] = useState('');
  const [color, setColor] = useState('');
  const [deleting, setDeleting] = useState<Subject | null>(null);

  /** Stored colour, before the palette is applied. */
  const storedColor = (id: string) =>
    school.custom.find((s) => s.id === id)?.color ?? school.colors[id] ?? catalogColor(id) ?? SUBJECT_COLORS[0];
  /** An own subject nobody uses any more. It can be deleted without losing anything. */
  const isUnused = (id: string) =>
    !members.some((m) => isInPlan(m.timetable, id) || Object.hasOwn(m.timetable?.subjectRooms ?? {}, id)) &&
    !teachers.some((x) => x.subjectIds.includes(id)) &&
    ![...grades, ...exams, ...homework, ...supplies].some((e) => e.subjectId === id) &&
    !reportCards.some((report) => Object.hasOwn(report.grades, id));
  const unused = school.custom.filter((s) => isUnused(s.id));

  const openAdd = (kid: Member) => {
    setEditing(null);
    setAddingKid(kid);
    setName('');
    setRoom('');
    setTeacherName('');
    setIsClassTeacher(false);
    setHint('');
  };

  const openEdit = (kid: Member, subject: Subject) => {
    setAddingKid(null);
    setEditing({ kid, subject });
    setName(subject.name);
    setRoom(schoolSubjectRoom(features.teachers ? teachers : [], kid, subject.id) ?? '');
    const primary = features.teachers ? teachersForSubject(teachers, kid.id, subject.id)[0] : undefined;
    setTeacherName(primary?.name ?? '');
    setIsClassTeacher(primary?.isClassTeacher ?? false);
    setHint(packHints[subject.id] ?? '');
    setColor(storedColor(subject.id));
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
    // The hint is shared by all children: an empty field must not clear one that already exists.
    if (features.pack && hint.trim()) setPackHint(subject.id, hint);
    playSound('eventSaved');
    haptic('tap');
    closeDialog();
  };

  const saveEditedSubject = (kid: Member, subject: Subject) => {
    const isCustom = school.custom.some((s) => s.id === subject.id);
    const trimmedName = name.trim();
    const recolored = color !== storedColor(subject.id);
    if (isCustom) {
      const renamed = trimmedName && trimmedName !== subject.name;
      if (renamed || recolored) {
        updateSchool({
          custom: school.custom.map((s) =>
            s.id === subject.id ? { ...s, color, ...(renamed ? { name: trimmedName, short: trimmedName.slice(0, 3) } : {}) } : s,
          ),
        });
      }
    } else if (recolored) {
      const colors = { ...school.colors };
      if (color === catalogColor(subject.id)) delete colors[subject.id];
      else colors[subject.id] = color;
      updateSchool({ colors });
    }
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      return tt ? { timetable: { ...tt, subjectRooms: { ...tt.subjectRooms, [subject.id]: room.trim() } } } : {};
    });
    if (features.teachers) setSubjectTeacher(kid.id, subject.id, teacherName, isClassTeacher);
    if (features.pack) setPackHint(subject.id, hint);
    playSound('eventSaved');
    haptic('tap');
    closeDialog();
  };

  const removeExtra = (kid: Member, subject: Subject) => {
    updateMember(kid.id, (member) => {
      const tt = member.timetable;
      if (!tt || isInPlan(tt, subject.id)) return {};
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
  const editingDefault = editing ? catalogColor(editing.subject.id) : undefined;
  const canRemoveEditing = editing
    ? Object.hasOwn(editing.kid.timetable?.subjectRooms ?? {}, editing.subject.id) && !isInPlan(editing.kid.timetable, editing.subject.id)
    : false;

  const subjectsOf = (k: Member) => {
    const ids = new Set(planIds(k.timetable));
    for (const id of Object.keys(k.timetable?.subjectRooms ?? {})) ids.add(id);
    if (features.teachers) {
      for (const teacher of teachers) if (teacher.memberId === k.id) teacher.subjectIds.forEach((id) => ids.add(id));
    }
    if (features.grades) {
      for (const grade of grades) if (grade.memberId === k.id) ids.add(grade.subjectId);
      for (const report of reportCards) if (report.memberId === k.id) Object.keys(report.grades).forEach((id) => ids.add(id));
    }
    return catalog.filter((s) => ids.has(s.id));
  };

  return (
    <>
      {kids.length > 1 && (
        <PersonPicker
          mode="single"
          members={kids}
          value={kid?.id ?? null}
          onChange={(id) => id && setKidId(id)}
          label={t('timetable.kids')}
          avatarSize={32}
          className="chip-row sm-people"
          chipClassName="sm-person"
        />
      )}
      {kid && (
        <SchoolGradesPanel
          key={kid.id}
          kid={kid}
          named={kids.length === 1}
          subjects={subjectsOf(kid)}
          teachersEnabled={features.teachers}
          gradesEnabled={features.grades}
          packEnabled={features.pack}
          onAddSubject={() => openAdd(kid)}
          onEditSubject={(subject) => openEdit(kid, subject)}
        />
      )}
      {unused.length > 0 && (
        <div className="sm-unused">
          <span className="muted small">{t('schoolMarks.unusedTitle')}</span>
          {unused.map((s) => (
            <button key={s.id} type="button" className="btn" onClick={() => setDeleting(s)}>
              {s.name} ✕
            </button>
          ))}
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title={t('common.delete')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            if (packHints[deleting.id]) setPackHint(deleting.id, '');
            updateSchool({ custom: school.custom.filter((s) => s.id !== deleting.id) });
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        >
          {t('schoolExtras.removeNamed', { name: deleting.name })}
        </ConfirmDialog>
      )}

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
              {features.pack && <PackHintField value={hint} onChange={setHint} />}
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
              {features.pack && <PackHintField value={hint} onChange={setHint} />}
              <div className="field">
                <span>{t('common.color')}</span>
                <div className="swatches" role="group" aria-label={t('common.color')}>
                  {[...new Set([...(editingDefault ? [editingDefault] : []), ...SUBJECT_COLORS, color])].map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`swatch ${color === c ? 'on' : ''}`}
                      style={{ background: c }}
                      aria-label={c === editingDefault ? t('settings.school.defaultColor') : c}
                      aria-pressed={color === c}
                      onClick={() => setColor(c)}
                    />
                  ))}
                </div>
                <small className="muted">{t('schoolMarks.colorHint')}</small>
              </div>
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
