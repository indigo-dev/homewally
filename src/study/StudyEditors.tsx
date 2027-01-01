import { useState, type CSSProperties } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { addDays, dayKey, fmt } from '../lib/dates';
import {
  COURSE_KINDS,
  courseOccursOnDate,
  studySettingsStore,
  type StudyException,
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
import { daysBetween, LEAD_DAYS } from '../lib/studyHorizon';
import { useStore } from '../store';
import { useMiniApps } from '../modules/miniAppsStore';

const STUDY_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;
/** "I start …" as days before the due date */
const LEADS = [3, 7, 14, 28, 42] as const;
const PROGRESS_STEPS = [0, 25, 50, 75, 100] as const;

export function CourseEditor({
  occurrence,
  initial,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  initial: StudyCourse;
  occurrence?: string;
  isNew: boolean;
  onSave: (c: StudyCourse) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members: allMembers, paint } = useStore();
  const allowed = useMiniApps().builtInMembers?.study;
  const members = allMembers.filter((m) => !allowed || allowed.includes(m.id));
  const [title, setTitle] = useState(initial.title);
  const [short, setShort] = useState(initial.short);
  const [kind, setKind] = useState<CourseKind>(initial.kind);
  const [color, setColor] = useState(initial.color);
  const [scheduleMode, setScheduleMode] = useState<'weekly' | 'biweekly' | 'dates'>(
    initial.scheduleMode === 'dates' ? 'dates' : initial.intervalWeeks === 2 ? 'biweekly' : 'weekly',
  );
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

  const [exceptions, setExceptions] = useState(initial.exceptions ?? []);
  const [action, setAction] = useState<'series' | 'move' | 'skip'>('series');
  const [from, setFrom] = useState(occurrence ?? dayKey(new Date()));
  const [through, setThrough] = useState(from);
  const [replacement, setReplacement] = useState({ date: from, start: initial.start, end: initial.end, room: initial.room ?? '' });
  const isRecurring = scheduleMode !== 'dates';
  const occurs = (date: string) =>
    !!date && courseOccursOnDate({ ...initial, exceptions }, date, parseStudyYmd(date).getDay(), studySettingsStore.get());
  const overlap = exceptions.some(
    (e) =>
      (e.from <= (action === 'skip' ? through : from) && e.through >= from) ||
      (!!e.replacement && e.replacement.date >= from && e.replacement.date <= (action === 'skip' ? through : from)),
  );
  const invalidException =
    action !== 'series' &&
    (!from ||
      overlap ||
      (action === 'move'
        ? !occurs(from) ||
          !replacement.date ||
          !replacement.start ||
          replacement.end <= replacement.start ||
          (replacement.date !== from && occurs(replacement.date))
        : through < from || (through === from && !occurs(from))));
  const invalid = !start || !end || end <= start || (isRecurring && startDate && endDate && startDate > endDate);
  const canSave =
    !invalidException &&
    !invalid &&
    (memberId ? members.some((m) => m.id === memberId) : !allowed) &&
    title.trim().length > 0 &&
    (isRecurring || dates.length > 0);

  const addSpecificDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) return;
    setDates((cur) => (cur.includes(dateInput) ? cur : [...cur, dateInput].sort()));
  };

  const removeSpecificDate = (d: string) => {
    setDates((cur) => cur.filter((x) => x !== d));
  };

  const save = () => {
    if (!canSave) return;
    if (action !== 'series') {
      const change: StudyException = action === 'move' ? { from, through: from, replacement } : { from, through };
      onSave({ ...initial, exceptions: [...exceptions, change] });
      return;
    }
    const ects = credits.trim() ? Number(credits.replace(',', '.')) : undefined;
    const derivedWd = scheduleMode === 'dates' && dates[0] ? parseStudyYmd(dates[0]).getDay() : weekday;
    const effectiveMode: CourseScheduleMode = scheduleMode === 'dates' ? 'dates' : 'weekly';
    onSave({
      ...initial,
      exceptions,
      title: title.trim(),
      short: short.trim() || title.trim().slice(0, 4).toUpperCase(),
      kind,
      color,
      scheduleMode: effectiveMode,
      intervalWeeks: scheduleMode === 'biweekly' ? 2 : undefined,
      weekday: derivedWd,
      startDate: isRecurring && startDate ? startDate : undefined,
      endDate: isRecurring && endDate ? endDate : undefined,
      dates: scheduleMode === 'dates' ? dates : undefined,
      start,
      end,
      room: room.trim() || undefined,
      lecturer: lecturer.trim() || undefined,
      credits: ects && Number.isFinite(ects) && ects > 0 ? ects : undefined,
      memberId: memberId || undefined,
    });
  };

  if (askDelete && onDelete)
    return (
      <ConfirmDialog
        title={t('study.deleteCourseTitle')}
        confirmLabel={t('common.delete')}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>{t('study.deleteCourseConfirm', { name: title || initial.title })}</p>
      </ConfirmDialog>
    );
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
          {!isNew && (
            <>
              <OptionGroup
                className="std-scope"
                label={t('study.changeScope')}
                value={action}
                onChange={setAction}
                options={[
                  { value: 'series', label: t('study.series') },
                  { value: 'move', label: t('study.move') },
                  { value: 'skip', label: t('study.skip') },
                ]}
              />
              {exceptions.map((ex, i) => (
                <div className="std-between" key={ex.from}>
                  <span>
                    {ex.from}{' '}
                    {ex.replacement
                      ? '→ ' +
                        ex.replacement.date +
                        ' · ' +
                        ex.replacement.start +
                        '–' +
                        ex.replacement.end +
                        ' ' +
                        (ex.replacement.room ?? '')
                      : '– ' + ex.through + ' · ' + t('study.skip')}
                  </span>
                  <button type="button" className="btn" onClick={() => setExceptions(exceptions.filter((_, index) => index !== i))}>
                    {t('study.restore')}
                  </button>
                </div>
              ))}
            </>
          )}
          {action !== 'series' ? (
            <>
              <strong>{initial.title}</strong>
              <div className="event-editor-grid">
                <label className="event-field">
                  {t('study.original')}
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setThrough(e.target.value);
                      setReplacement({ ...replacement, date: e.target.value });
                    }}
                  />
                </label>
                {action === 'skip' ? (
                  <label className="event-field">
                    {t('study.through')}
                    <input type="date" value={through} min={from} onChange={(e) => setThrough(e.target.value)} />
                  </label>
                ) : (
                  <>
                    <label className="event-field">
                      {t('study.newDate')}
                      <input
                        type="date"
                        value={replacement.date}
                        onChange={(e) => setReplacement({ ...replacement, date: e.target.value })}
                      />
                    </label>
                    <label className="event-field">
                      {t('study.fromTime')}
                      <input
                        type="time"
                        value={replacement.start}
                        onChange={(e) => setReplacement({ ...replacement, start: e.target.value })}
                      />
                    </label>
                    <label className="event-field">
                      {t('study.untilTime')}
                      <input
                        type="time"
                        value={replacement.end}
                        onChange={(e) => setReplacement({ ...replacement, end: e.target.value })}
                      />
                    </label>
                    <label className="event-field">
                      {t('study.roomLabel')}
                      <input value={replacement.room} onChange={(e) => setReplacement({ ...replacement, room: e.target.value })} />
                    </label>
                  </>
                )}
              </div>
              {invalidException && <p role="alert">{t('study.checkException')}</p>}
            </>
          ) : (
            <>
              <div className="event-editor-grid">
                <label className="event-field">
                  <span>{t('study.courseTitleLabel')}</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('study.courseTitlePlaceholder')}
                    autoFocus={isNew}
                  />
                </label>
                <label className="event-field">
                  <span>{t('study.shortLabel')}</span>
                  <input type="text" maxLength={6} value={short} onChange={(e) => setShort(e.target.value)} placeholder="AuD" />
                </label>
              </div>

              <div className="event-field">
                <span>{t('study.courseKindLabel')}</span>
                <OptionGroup
                  size="default"
                  label={t('study.courseKindLabel')}
                  value={kind}
                  onChange={setKind}
                  options={COURSE_KINDS.map((k) => ({ value: k, label: t(`study.courseKinds.${k}`) }))}
                />
              </div>

              <div className="event-field">
                <span>{t('common.color')}</span>
                <div className="std-swatches">
                  {STUDY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`std-swatch ${color === c ? 'on' : ''}`}
                      style={{ background: paint(c) }}
                      aria-pressed={color === c}
                      aria-label={c}
                      onClick={() => setColor(c)}
                    />
                  ))}
                </div>
              </div>

              <div className="event-field">
                <span>{t('study.scheduleModeLabel')}</span>
                <OptionGroup<'weekly' | 'biweekly' | 'dates'>
                  size="default"
                  label={t('study.scheduleModeLabel')}
                  value={scheduleMode}
                  onChange={(next) => {
                    setScheduleMode(next);
                    if (next === 'dates' && dates.length === 0 && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
                      setDates([dateInput]);
                    }
                  }}
                  options={[
                    { value: 'weekly', label: t('study.scheduleModes.weekly') },
                    { value: 'biweekly', label: t('study.scheduleModes.biweekly') },
                    { value: 'dates', label: t('study.scheduleModes.dates') },
                  ]}
                />
              </div>

              {isRecurring ? (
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
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          const date = e.target.value;
                          setStartDate(date);
                          if (isNew && endDate === initial.endDate && date > endDate) setEndDate('');
                        }}
                      />
                    </label>
                    <label className="event-field">
                      <span>{t('study.dateToLabel')}</span>
                      <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    </label>
                  </div>
                  <p className="muted small std-field-hint">
                    {scheduleMode === 'biweekly' ? t('study.biweeklyHint') : t('study.dateRangeHint')}
                  </p>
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
                {initial.credits !== undefined && (
                  <label className="event-field">
                    <span>{t('study.creditsLabel')}</span>
                    <input type="number" step="0.5" min="0" max="30" value={credits} onChange={(e) => setCredits(e.target.value)} />
                  </label>
                )}
              </div>

              <label className="event-field">
                <span>{t('study.lecturerLabel')}</span>
                <input type="text" value={lecturer} onChange={(e) => setLecturer(e.target.value)} placeholder="Prof. Dr. …" />
              </label>

              {!!members.length && (
                <PersonPicker
                  mode="single"
                  label={t('training.personLabel')}
                  members={members}
                  value={memberId || null}
                  allOption={allowed ? undefined : { label: t('training.personNone') }}
                  onChange={(id) => setMemberId(id ?? '')}
                />
              )}
              {!isNew && memberId !== (initial.memberId ?? '') && <p className="muted">{t('study.reassign')}</p>}
              {invalid && (
                <p role="alert" className="std-alert">
                  {t('study.invalidTime')}
                </p>
              )}
            </>
          )}
        </div>

        <div className="event-editor-foot">
          {action === 'series' && !isNew && onDelete && (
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
  const allowed = useMiniApps().builtInMembers?.study;
  const members = allMembers.filter((m) => !allowed || allowed.includes(m.id));
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<DeadlineKind>(initial.kind);
  const [courseId, setCourseId] = useState(initial.courseId ?? '');
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time ?? '');
  const [progress, setProgress] = useState(initial.progress);
  // Kept as a distance: if the date moves, the start moves along.
  const [lead, setLead] = useState(() =>
    initial.startOn ? daysBetween(parseStudyYmd(initial.startOn), parseStudyYmd(initial.date)) : undefined,
  );
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const canSave = (memberId ? members.some((m) => m.id === memberId) : !allowed) && title.trim().length > 0 && date.length === 10;
  const compatible = courses.filter((c) => c.memberId === (memberId || undefined));

  const save = () => {
    if (!canSave) return;
    onSave({
      ...initial,
      title: title.trim(),
      kind,
      formerCourse: courseId || memberId !== (initial.memberId ?? '') ? undefined : initial.formerCourse,
      courseId: compatible.find((c) => c.id === courseId)?.id,
      date,
      time: time || undefined,
      startOn: lead === undefined ? undefined : dayKey(addDays(parseStudyYmd(date), -lead)),
      progress,
      done: initial.done,
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
    });
  };

  if (askDelete && onDelete)
    return (
      <ConfirmDialog
        title={t('study.deleteDeadlineTitle')}
        confirmLabel={t('common.delete')}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>{t('study.deleteDeadlineConfirm', { name: title || initial.title })}</p>
      </ConfirmDialog>
    );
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
              autoFocus={isNew}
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

          {!!members.length && (
            <PersonPicker
              mode="single"
              label={t('training.personLabel')}
              members={members}
              value={memberId || null}
              allOption={allowed ? undefined : { label: t('training.personNone') }}
              onChange={(id) => {
                if ((id ?? '') !== memberId) setCourseId('');
                setMemberId(id ?? '');
              }}
            />
          )}
          {compatible.length > 0 && (
            <div className="event-field">
              <span>{t('study.courseOptionalLabel')}</span>
              <div className="std-pill-row">
                <button type="button" className={`chip small ${courseId === '' ? 'on' : ''}`} onClick={() => setCourseId('')}>
                  {t('training.personNone')}
                </button>
                {compatible.map((c) => (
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
            <span>
              {t('study.startWork')}
              {date.length === 10 &&
                ` · ${fmt(addDays(parseStudyYmd(date), -(lead ?? LEAD_DAYS[kind])), { weekday: 'short', day: 'numeric', month: 'short' })}`}
            </span>
            <div className="std-pill-row">
              <button type="button" className={`chip small ${lead === undefined ? 'on' : ''}`} onClick={() => setLead(undefined)}>
                {t('study.leadUsual')}
              </button>
              {LEADS.map((n) => (
                <button key={n} type="button" className={`chip small ${lead === n ? 'on' : ''}`} onClick={() => setLead(n)}>
                  {n < 7 ? t('study.leadDays', { n }) : t('study.leadWeeks', { n: n / 7 })}
                </button>
              ))}
            </div>
          </div>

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
    </Modal>
  );
}
