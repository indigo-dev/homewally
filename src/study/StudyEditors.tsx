import { useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { dayKey, fmt } from '../lib/dates';
import {
  COURSE_KINDS,
  DEADLINE_KINDS,
  DEADLINE_META,
  STUDY_COLORS,
  parseStudyYmd,
  type CourseKind,
  type CourseScheduleMode,
  type DeadlineKind,
  type StudyCourse,
  type StudyDeadline,
} from '../lib/study';
import { useStore } from '../store';
import { scopedMiniAppMembers, useMiniApps } from '../modules/miniAppsStore';

const STUDY_DAYS = [1, 2, 3, 4, 5, 6] as const;
const PROGRESS_STEPS = [0, 25, 50, 75, 100] as const;

export function CourseEditor({
  initial,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  initial: StudyCourse;
  isNew: boolean;
  onSave: (c: StudyCourse) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members: allMembers } = useStore();
  const miniApps = useMiniApps();
  const members = scopedMiniAppMembers(miniApps, 'study', allMembers);
  const [title, setTitle] = useState(initial.title);
  const [short, setShort] = useState(initial.short);
  const [kind, setKind] = useState<CourseKind>(initial.kind);
  const [color, setColor] = useState(initial.color);
  const [scheduleMode, setScheduleMode] = useState<CourseScheduleMode>(initial.scheduleMode === 'dates' ? 'dates' : 'weekly');
  const [weekday, setWeekday] = useState(initial.weekday);
  const [startDate, setStartDate] = useState(initial.startDate ?? '');
  const [endDate, setEndDate] = useState(initial.endDate ?? '');
  const [dates, setDates] = useState<string[]>(() => (initial.dates && initial.dates.length > 0 ? [...initial.dates].sort() : []));
  const [dateInput, setDateInput] = useState(() => initial.dates?.[0] ?? dayKey(new Date()));
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [room, setRoom] = useState(initial.room ?? '');
  const [lecturer, setLecturer] = useState(initial.lecturer ?? '');
  const [credits, setCredits] = useState(initial.credits ? String(initial.credits) : '');
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const canSave = title.trim().length > 0 && (scheduleMode === 'weekly' || dates.length > 0);

  const addSpecificDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) return;
    setDates((cur) => (cur.includes(dateInput) ? cur : [...cur, dateInput].sort()));
  };

  const removeSpecificDate = (d: string) => {
    setDates((cur) => cur.filter((x) => x !== d));
  };

  const save = () => {
    if (!canSave) return;
    const ects = credits.trim() ? Number(credits.replace(',', '.')) : undefined;
    const derivedWd = scheduleMode === 'dates' && dates[0] ? parseStudyYmd(dates[0]).getDay() : weekday;
    onSave({
      ...initial,
      title: title.trim(),
      short: short.trim() || title.trim().slice(0, 4).toUpperCase(),
      kind,
      color,
      scheduleMode,
      weekday: derivedWd,
      startDate: scheduleMode === 'weekly' && startDate ? startDate : undefined,
      endDate: scheduleMode === 'weekly' && endDate ? endDate : undefined,
      dates: scheduleMode === 'dates' ? dates : undefined,
      start,
      end,
      room: room.trim() || undefined,
      lecturer: lecturer.trim() || undefined,
      credits: ects && Number.isFinite(ects) && ects > 0 ? ects : undefined,
      memberId: memberId || undefined,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('study.newCourseTitle') : t('study.editCourseTitle')}>
      <div className="modal event-editor std-editor">
        <div className="event-editor-head">
          <h2>🎓 {isNew ? t('study.newCourseTitle') : t('study.editCourseTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('study.courseTitleLabel')}</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('study.courseTitlePlaceholder')}
                autoFocus
              />
            </label>
            <label className="event-field">
              <span>{t('study.shortLabel')}</span>
              <input type="text" maxLength={6} value={short} onChange={(e) => setShort(e.target.value)} placeholder="AuD" />
            </label>
          </div>

          <div className="event-field">
            <span>{t('study.courseKindLabel')}</span>
            <div className="segmented">
              {COURSE_KINDS.map((k) => (
                <button key={k} type="button" className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>
                  {t(`study.courseKinds.${k}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="event-field">
            <span>{t('common.color')}</span>
            <div className="std-swatches">
              {STUDY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`std-swatch ${color === c ? 'on' : ''}`}
                  style={{ background: c }}
                  aria-pressed={color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>

          <div className="event-field">
            <span>{t('study.scheduleModeLabel')}</span>
            <div className="segmented">
              <button type="button" className={scheduleMode === 'weekly' ? 'active' : ''} onClick={() => setScheduleMode('weekly')}>
                {t('study.scheduleModes.weekly')}
              </button>
              <button
                type="button"
                className={scheduleMode === 'dates' ? 'active' : ''}
                onClick={() => {
                  setScheduleMode('dates');
                  if (dates.length === 0 && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
                    setDates([dateInput]);
                  }
                }}
              >
                {t('study.scheduleModes.dates')}
              </button>
            </div>
          </div>

          {scheduleMode === 'weekly' ? (
            <>
              <div className="event-field">
                <span>{t('training.weekdayLabel')}</span>
                <div className="std-pill-row">
                  {STUDY_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`chip ${weekday === d ? 'on' : ''}`}
                      aria-pressed={weekday === d}
                      onClick={() => setWeekday(d)}
                    >
                      {t(`meds.weekdays.d${d}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="event-editor-grid">
                <label className="event-field">
                  <span>{t('study.dateFromLabel')}</span>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </label>
                <label className="event-field">
                  <span>{t('study.dateToLabel')}</span>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </label>
              </div>
              <p className="muted small std-field-hint">{t('study.dateRangeHint')}</p>
            </>
          ) : (
            <div className="event-field">
              <span>{t('study.specificDatesLabel')}</span>
              <div className="std-date-add-row">
                <input type="date" value={dateInput} onChange={(e) => setDateInput(e.target.value)} />
                <button type="button" className="btn" onClick={addSpecificDate}>
                  {t('common.add')}
                </button>
              </div>
              {dates.length > 0 ? (
                <div className="std-pill-row std-date-chips">
                  {dates.map((d) => (
                    <span key={d} className="std-date-chip">
                      <span>{fmt(parseStudyYmd(d), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      <button
                        type="button"
                        className="std-date-chip-del"
                        aria-label={t('common.delete')}
                        onClick={() => removeSpecificDate(d)}
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted small std-field-hint">{t('study.specificDatesHint')}</p>
              )}
            </div>
          )}

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('study.startLabel')}</span>
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('study.endLabel')}</span>
              <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('study.roomLabel')}</span>
              <input type="text" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="H14 / Zoom" />
            </label>
            <label className="event-field">
              <span>{t('study.creditsLabel')}</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                placeholder="5"
              />
            </label>
          </div>

          <label className="event-field">
            <span>{t('study.lecturerLabel')}</span>
            <input type="text" value={lecturer} onChange={(e) => setLecturer(e.target.value)} placeholder="Prof. Dr. …" />
          </label>

          {members.length > 0 && (
            <div className="event-field">
              <span>{t('training.personLabel')}</span>
              <div className="std-pill-row">
                <button type="button" className={`chip ${memberId === '' ? 'on' : 'off'}`} onClick={() => setMemberId('')}>
                  {t('training.personNone')}
                </button>
                {members.map((m) => {
                  const on = memberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                      }}
                      onClick={() => setMemberId(m.id)}
                    >
                      <Avatar member={m} size={24} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>

      {askDelete && onDelete && (
        <ConfirmDialog
          title={t('study.deleteCourseTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('study.deleteCourseConfirm', { name: title || initial.title })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}

export function DeadlineEditor({
  initial,
  isNew,
  courses,
  onSave,
  onDelete,
  onClose,
}: {
  initial: StudyDeadline;
  isNew: boolean;
  courses: StudyCourse[];
  onSave: (d: StudyDeadline) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members: allMembers } = useStore();
  const miniApps = useMiniApps();
  const members = scopedMiniAppMembers(miniApps, 'study', allMembers);
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<DeadlineKind>(initial.kind);
  const [courseId, setCourseId] = useState(initial.courseId ?? '');
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time ?? '');
  const [progress, setProgress] = useState(initial.progress);
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const canSave = title.trim().length > 0 && date.length === 10;

  const save = () => {
    if (!canSave) return;
    onSave({
      ...initial,
      title: title.trim(),
      kind,
      courseId: courseId || undefined,
      date,
      time: time || undefined,
      progress,
      done: progress >= 100,
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('study.newDeadlineTitle') : t('study.editDeadlineTitle')}>
      <div className="modal event-editor std-editor">
        <div className="event-editor-head">
          <h2>
            {DEADLINE_META[kind].icon} {isNew ? t('study.newDeadlineTitle') : t('study.editDeadlineTitle')}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-field">
            <span>{t('study.deadlineKindLabel')}</span>
            <div className="std-kind-grid">
              {DEADLINE_KINDS.map((k) => {
                const on = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    className={`std-kind-btn ${on ? 'on' : ''}`}
                    style={{ '--dl-c': DEADLINE_META[k].color } as CSSProperties}
                    aria-pressed={on}
                    onClick={() => setKind(k)}
                  >
                    <span aria-hidden>{DEADLINE_META[k].icon}</span>
                    <span>{t(`study.deadlineKinds.${k}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="event-field">
            <span>{t('study.deadlineTitleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('study.deadlineTitlePlaceholder')}
              autoFocus
            />
          </label>

          <div className="event-editor-grid">
            <label className="event-field">
              <span>{t('study.dateLabel')}</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="event-field">
              <span>{t('study.timeOptionalLabel')}</span>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>

          {courses.length > 0 && (
            <div className="event-field">
              <span>{t('study.courseOptionalLabel')}</span>
              <div className="std-pill-row">
                <button type="button" className={`chip small ${courseId === '' ? 'on' : ''}`} onClick={() => setCourseId('')}>
                  {t('training.personNone')}
                </button>
                {courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`chip small ${courseId === c.id ? 'on' : ''}`}
                    style={{ borderColor: courseId === c.id ? c.color : undefined }}
                    onClick={() => setCourseId(c.id)}
                  >
                    {c.short} · {c.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="event-field">
            <span>{t('study.progressLabel')}</span>
            <div className="std-pill-row">
              {PROGRESS_STEPS.map((p) => (
                <button key={p} type="button" className={`chip small ${progress === p ? 'on' : ''}`} onClick={() => setProgress(p)}>
                  {p} %
                </button>
              ))}
            </div>
          </div>

          {members.length > 0 && (
            <div className="event-field">
              <span>{t('training.personLabel')}</span>
              <div className="std-pill-row">
                <button type="button" className={`chip ${memberId === '' ? 'on' : 'off'}`} onClick={() => setMemberId('')}>
                  {t('training.personNone')}
                </button>
                {members.map((m) => {
                  const on = memberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={{
                        borderColor: on ? m.color : undefined,
                        background: on ? `color-mix(in srgb, ${m.color} 22%, var(--surface))` : undefined,
                      }}
                      onClick={() => setMemberId(m.id)}
                    >
                      <Avatar member={m} size={24} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="event-field">
            <span>{t('calendar.local.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('study.notesPlaceholder')} />
          </label>
        </div>

        <div className="event-editor-foot">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>

      {askDelete && onDelete && (
        <ConfirmDialog
          title={t('study.deleteDeadlineTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('study.deleteDeadlineConfirm', { name: title || initial.title })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
