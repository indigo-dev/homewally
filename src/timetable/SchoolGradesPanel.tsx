import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { locale, t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap } from '../lib/school';
import {
  GRADE_PILLS,
  REPORT_CARD_GRADES,
  classTeachersForMember,
  computeMemberGrades,
  formatGrade,
  reportCardAverage,
  schoolSubjectRoom,
  schoolTermForDate,
  teachersForSubject,
  useSchoolExtras,
  useSchoolSettings,
  type SchoolGrade,
  type SchoolGradeKind,
  type SchoolReportCard,
} from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member, Subject } from '../types';
import './school-marks.css';

interface Props {
  kid: Member;
  subjects: Subject[];
  onAddSubject: () => void;
  onEditSubject: (subject: Subject) => void;
  gradesEnabled: boolean;
  teachersEnabled: boolean;
  packEnabled: boolean;
  /** the person tabs above already say whose subjects these are */
  named?: boolean;
}

type Dialog =
  | { type: 'history'; subjectId?: string }
  | { type: 'grade'; subjectId: string; grade?: SchoolGrade }
  | { type: 'report'; subjectId?: string; report?: SchoolReportCard }
  | { type: 'deleteGrade'; grade: SchoolGrade }
  | { type: 'deleteReport'; report: SchoolReportCard };

const selectedTerms = new Map<string, string>();

function termLabel(term: string) {
  if (!term) return t('schoolMarks.unassigned');
  const [year, half] = term.split('-');
  return t('schoolMarks.term', { half, year: `${year}/${String(Number(year) + 1).slice(-2)}` });
}

function kindLabel(kind: SchoolGradeKind) {
  return kind === 'test' || kind === 'written' ? t(`schoolMarks.${kind}`) : t(`schoolExtras.gradeKind.${kind}`);
}

function average(value: number) {
  return value.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function TermPicker({ terms, value, change }: { terms: string[]; value: string; change: (term: string) => void }) {
  return (
    <select aria-label={t('schoolMarks.period')} value={value} onChange={(e) => change(e.target.value)}>
      {terms.map((term) => (
        <option key={term} value={term}>
          {termLabel(term)}
        </option>
      ))}
    </select>
  );
}

export function SchoolGradesPanel(props: Props) {
  return <ChildSubjects key={`${props.kid.id}:${props.gradesEnabled}`} {...props} />;
}

function ChildSubjects({ kid, subjects, onAddSubject, onEditSubject, gradesEnabled, teachersEnabled, packEnabled, named = true }: Props) {
  const { teachers, grades, reportCards, packHints, removeGrade, removeReportCard } = useSchoolExtras();
  const { school, paint } = useStore();
  const catalog = useMemo(() => subjectMap(school, paint), [school, paint]);
  const today = dayKey(useToday());
  const current = schoolTermForDate(today);
  const [choice, setChoice] = useState(() => selectedTerms.get(kid.id));
  const term = choice ?? current;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [history, setHistory] = useState<Extract<Dialog, { type: 'history' }> | null>(null);
  const marks = useMemo(
    () => (gradesEnabled ? grades.filter((g) => g.memberId === kid.id).sort((a, b) => b.date.localeCompare(a.date)) : []),
    [grades, gradesEnabled, kid.id],
  );
  const reports = useMemo(
    () => (gradesEnabled ? reportCards.filter((r) => r.memberId === kid.id).sort((a, b) => b.date.localeCompare(a.date)) : []),
    [reportCards, gradesEnabled, kid.id],
  );
  const terms = useMemo(() => {
    const options = new Set<string>([term]);
    const year = Number(current.slice(0, 4));
    for (let y = year + 1; y >= year - 12; y--) {
      options.add(`${y}-1`);
      options.add(`${y}-2`);
    }
    for (const entry of [...marks, ...reports]) options.add(entry.term ?? schoolTermForDate(entry.date));
    return [...options].sort().reverse();
  }, [current, marks, reports, term]);
  const overview = useMemo(() => computeMemberGrades(kid.id, marks, reports, term), [kid.id, marks, reports, term]);
  const report = reports.find((r) => r.term === term);
  const classTeachers = teachersEnabled
    ? classTeachersForMember(teachers, kid.id)
        .map((teacher) => teacher.name)
        .join(', ')
    : '';
  const name = (id: string) => catalog.get(id)?.name ?? id;
  const close = () => setDialog(history);
  const openHistory = (subjectId?: string) => {
    const target = { type: 'history' as const, subjectId };
    setHistory(target);
    setDialog(target);
  };
  const selectTerm = (value: string) => {
    selectedTerms.set(kid.id, value);
    setChoice(value);
  };
  const context = { kid, terms, term, today, close };

  return (
    <section className="sm-panel">
      <header className="sm-header">
        <div className="sm-header-person">
          {named && <Avatar member={kid} size={40} ring={false} />}
          <div className="sm-header-meta">
            {named && <h3>{kid.name}</h3>}
            {classTeachers && (
              <span className="muted">
                {t('schoolExtras.classTeacherShort')}: {classTeachers}
              </span>
            )}
            {overview.currentOverall != null && (
              <span className="muted small">
                {t('schoolExtras.currentAvgLabel')}: Ø {average(overview.currentOverall)}
              </span>
            )}
          </div>
        </div>
        <div className="sm-header-actions">
          {gradesEnabled && (
            <>
              <TermPicker terms={terms} value={term} change={selectTerm} />
              <button type="button" className="btn" onClick={() => openHistory()}>
                {t('schoolMarks.history')}
              </button>
            </>
          )}
          <button type="button" className="btn primary" onClick={onAddSubject}>
            + {t('schoolMarks.addSubject')}
          </button>
        </div>
      </header>
      {!subjects.length && <p className="muted">{t('schoolMarks.empty')}</p>}
      <div className="sm-grid">
        {subjects.map((subject) => {
          const room = schoolSubjectRoom(teachersEnabled ? teachers : [], kid, subject.id);
          const names = teachersEnabled
            ? teachersForSubject(teachers, kid.id, subject.id)
                .map((teacher) => teacher.name)
                .join(', ')
            : '';
          const hint = packEnabled ? packHints[subject.id] : undefined;
          const item = overview.bySubject.find((s) => s.subjectId === subject.id);
          const entries = item?.entries ?? [];
          const final = report?.grades[subject.id];
          return (
            <article key={subject.id} className="sm-card" style={{ '--sub-c': subject.color } as CSSProperties}>
              <button
                type="button"
                className="sm-card-main"
                onClick={() => onEditSubject(subject)}
                aria-label={`${subject.name} · ${t('common.edit')}`}
              >
                <span className="sm-card-head">
                  <span className="sm-subject-code" aria-hidden>
                    {subject.short}
                  </span>
                  <strong className="sm-subject-name">{subject.name}</strong>
                  <Icon name="edit" className="sm-card-edit" />
                </span>
                <span className="sm-facts">
                  {names && (
                    <span className="sm-fact">
                      <Icon name="person" />
                      <span>{names}</span>
                    </span>
                  )}
                  {room && (
                    <span className="sm-fact">
                      <Icon name="room" />
                      <span>{t('schoolMarks.room', { room })}</span>
                    </span>
                  )}
                  {!names && !room && (
                    <span className="sm-fact muted">{t(teachersEnabled ? 'schoolMarks.noDetails' : 'schoolMarks.noRoom')}</span>
                  )}
                </span>
                {hint && (
                  <span className="sm-fact sm-pack">
                    <Icon name="school" />
                    <span>{t('schoolExtras.packHintLine', { hint })}</span>
                  </span>
                )}
              </button>
              {gradesEnabled && (
                <footer className="sm-card-marks">
                  <button
                    type="button"
                    className="sm-summary"
                    aria-label={`${subject.name} · ${t('schoolMarks.history')}`}
                    onClick={() => openHistory(subject.id)}
                  >
                    {entries.length > 0 && (
                      <span className="sm-marks">
                        {entries.slice(0, 3).map((g) => (
                          <span key={g.id} className="sm-mark" title={kindLabel(g.kind)}>
                            {formatGrade(g.value)}
                          </span>
                        ))}
                        {entries.length > 3 && <span className="muted small">+{entries.length - 3}</span>}
                      </span>
                    )}
                    <span className={item?.currentAvg != null ? 'sm-summary-avg' : 'muted small'}>
                      {item?.currentAvg != null ? `Ø ${average(item.currentAvg)}` : t('schoolMarks.noMarks')}
                      {final != null && ` · ${t('schoolMarks.final')} ${formatGrade(final)}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn sm-add"
                    aria-label={`${subject.name} · ${t('schoolMarks.add')}`}
                    onClick={() => setDialog({ type: 'grade', subjectId: subject.id })}
                  >
                    {t('schoolMarks.add')}
                  </button>
                </footer>
              )}
            </article>
          );
        })}
      </div>
      {gradesEnabled && (
        <>
          {dialog?.type === 'history' && (
            <Sheet
              title={`${kid.name} · ${dialog.subjectId ? name(dialog.subjectId) : t('schoolMarks.history')}`}
              close={() => {
                setHistory(null);
                setDialog(null);
              }}
            >
              {dialog.subjectId && (
                <button className="btn" type="button" onClick={() => setDialog({ type: 'report', subjectId: dialog.subjectId, report })}>
                  {report?.grades[dialog.subjectId] == null
                    ? `+ ${t('schoolMarks.final')}`
                    : `${t('schoolMarks.final')}: ${formatGrade(report.grades[dialog.subjectId])}`}{' '}
                  · {termLabel(term)}
                </button>
              )}
              {!dialog.subjectId && (
                <>
                  {!report && subjects.length > 0 && (
                    <button className="btn" type="button" onClick={() => setDialog({ type: 'report' })}>
                      + {t('schoolExtras.addReportCardBtn')} · {termLabel(term)}
                    </button>
                  )}
                  <ReportTrend reports={reports} />
                  {reports.map((r) => {
                    const mean = reportCardAverage(r);
                    return (
                      <article className="sx-rc-card" key={r.id}>
                        <strong>
                          {r.title}
                          {mean != null && ` · Ø ${average(mean)}`}
                        </strong>
                        <span className="muted small">
                          {r.date} · {termLabel(r.term ?? '')}
                        </span>
                        <div>
                          {Object.entries(r.grades)
                            .map(([id, val]) => `${name(id)}: ${formatGrade(val)}`)
                            .join(' · ')}
                        </div>
                        <Actions
                          edit={() => setDialog({ type: 'report', report: r })}
                          remove={() => setDialog({ type: 'deleteReport', report: r })}
                        />
                      </article>
                    );
                  })}
                </>
              )}
              <span className="muted small">{t('schoolMarks.weight')}</span>
              {[...marks, ...reports].some((record) => !record.term) && <span className="muted small">{t('schoolMarks.old')}</span>}
              {!marks.length && !reports.length && <strong>{t('schoolExtras.noGradesYet')}</strong>}
              {marks
                .filter((g) => !dialog.subjectId || g.subjectId === dialog.subjectId)
                .map((g) => (
                  <article className="sx-rc-card" key={g.id}>
                    <strong>
                      {name(g.subjectId)} · {kindLabel(g.kind)}: {formatGrade(g.value)}
                    </strong>
                    {g.title && g.title !== kindLabel(g.kind) && <span>{g.title}</span>}
                    <span className="muted small">
                      {g.date} · {termLabel(g.term ?? '')}
                    </span>
                    <Actions
                      edit={() => setDialog({ type: 'grade', subjectId: g.subjectId, grade: g })}
                      remove={() => setDialog({ type: 'deleteGrade', grade: g })}
                    />
                  </article>
                ))}
            </Sheet>
          )}
          {dialog?.type === 'grade' && <GradeEditor {...context} {...dialog} subject={name(dialog.subjectId)} />}
          {dialog?.type === 'report' && <ReportEditor {...context} {...dialog} reports={reports} subjects={subjects} name={name} />}
          {dialog?.type === 'deleteReport' && (
            <ConfirmDialog
              title={t('schoolMarks.deleteReport', { title: dialog.report.title })}
              confirmLabel={t('common.delete')}
              onClose={close}
              onConfirm={() => {
                removeReportCard(dialog.report.id);
                close();
              }}
            >
              {kid.name} · {dialog.report.date}
              <p>{t('schoolMarks.deleteEffect')}</p>
            </ConfirmDialog>
          )}
          {dialog?.type === 'deleteGrade' && (
            <ConfirmDialog
              title={t('schoolExtras.confirmDeleteGrade', {
                title: dialog.grade.title || kindLabel(dialog.grade.kind),
                grade: formatGrade(dialog.grade.value),
              })}
              confirmLabel={t('common.delete')}
              onClose={close}
              onConfirm={() => {
                removeGrade(dialog.grade.id);
                close();
              }}
            >
              {kid.name} · {name(dialog.grade.subjectId)} · {dialog.grade.date}
              {dialog.grade.examId && <p>{t('schoolMarks.unlink')}</p>}
            </ConfirmDialog>
          )}
        </>
      )}
    </section>
  );
}

function ReportTrend({ reports }: { reports: SchoolReportCard[] }) {
  const points = reports
    .flatMap((report) => {
      const mean = reportCardAverage(report);
      return mean == null ? [] : [{ id: report.id, mean, label: report.title }];
    })
    .slice(0, 4)
    .reverse();
  if (points.length < 2) return null;
  const coords = points.map((p, i) => ({ ...p, x: 30 + (i * 260) / (points.length - 1), y: 14 + (p.mean - 0.7) * 12 }));
  return (
    <div className="sx-trend-chart">
      <svg viewBox="0 0 320 86" role="img" aria-label={t('schoolExtras.trendChartLabel')}>
        <polyline points={coords.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="3" />
        {coords.map(({ id, x, y, mean }) => (
          <g key={id}>
            <circle cx={x} cy={y} r={4} fill="var(--accent)" />
            <text x={x} y={y - 7} textAnchor="middle" className="sx-chart-val">
              {average(mean)}
            </text>
          </g>
        ))}
      </svg>
      <div className="sx-trend-labels">
        {coords.map(({ id, label }) => (
          <span key={id}>{label}</span>
        ))}
      </div>
    </div>
  );
}

function Actions({ edit, remove }: { edit: () => void; remove: () => void }) {
  return (
    <div className="sx-rc-right">
      <button type="button" className="btn" onClick={edit}>
        {t('common.edit')}
      </button>
      <button type="button" className="btn" onClick={remove}>
        {t('common.delete')}
      </button>
    </div>
  );
}

function Sheet({
  title,
  close,
  save,
  disabled,
  children,
}: {
  title: string;
  close: () => void;
  save?: () => boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Modal label={title} onClose={close}>
      <form
        className="modal event-editor sm-sheet"
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled || !save?.()) return;
          playSound('eventSaved');
          haptic('tap');
          close();
        }}
      >
        <div className="event-editor-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={close}>
            ✕
          </button>
        </div>
        <div className="event-editor-body">{children}</div>
        {save && (
          <div className="event-editor-foot">
            <button type="button" className="btn" onClick={close}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn primary" disabled={disabled}>
              {t('common.save')}
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
}

interface EditorContext {
  kid: Member;
  terms: string[];
  term: string;
  today: string;
  close: () => void;
}

function GradeEditor({
  kid,
  terms,
  term,
  today,
  close,
  subjectId,
  subject,
  grade,
}: EditorContext & { subjectId: string; subject: string; grade?: SchoolGrade }) {
  const { exams, grades, addGrade } = useSchoolExtras();
  const tasksEnabled = useSchoolSettings().settings.enabledFeatures.tasks;
  const [period, setPeriod] = useState(grade ? (grade.term ?? '') : term);
  const [title, setTitle] = useState(grade?.title ?? '');
  const [date, setDate] = useState(grade?.date ?? today);
  const [kind, setKind] = useState<SchoolGradeKind>(grade?.kind ?? 'written');
  const [value, setValue] = useState(grade?.value);
  const candidates = exams.filter((exam) => exam.memberId === kid.id && exam.subjectId === subjectId);
  const linkedGrades = new Map(
    grades.filter((g) => g.examId && g.memberId === kid.id && g.subjectId === subjectId).map((g) => [g.examId, g]),
  );
  const [examId, setExamId] = useState(() => candidates.find((e) => e.id === grade?.examId)?.id ?? '');
  const linked = candidates.find((e) => e.id === examId);
  const existingValue = linkedGrades.get(examId)?.value ?? linked?.grade;
  const kinds: SchoolGradeKind[] = linked
    ? linked.kind === 'presentation'
      ? ['presentation']
      : ['written', 'test']
    : ['written', 'test', 'oral', 'presentation'];
  const save = () =>
    value != null &&
    !!addGrade({
      id: grade?.id,
      memberId: kid.id,
      subjectId,
      kind,
      value,
      date: linked?.date ?? date,
      title: linked?.title ?? (title.trim() || kindLabel(kind)),
      term: period || undefined,
      examId: linked?.id,
    });
  return (
    <Sheet
      title={`${kid.name} · ${subject} · ${t('schoolExtras.gradeValueLabel')}`}
      close={close}
      save={save}
      disabled={value == null || (!!examId && !linked)}
    >
      <TermPicker terms={grade && !grade.term ? [...terms, ''] : terms} value={period} change={setPeriod} />
      {tasksEnabled && !grade && candidates.length > 0 && (
        <label className="field">
          <span>{t('schoolMarks.link')}</span>
          <select
            value={examId}
            onChange={(event) => {
              const id = event.target.value;
              const exam = candidates.find((e) => e.id === id);
              const existing = linkedGrades.get(id);
              setExamId(id);
              setKind(exam?.kind === 'presentation' ? 'presentation' : existing?.kind === 'test' ? 'test' : 'written');
              setValue(existing?.value ?? exam?.grade);
              setPeriod(existing?.term ?? term);
            }}
          >
            <option value="">{t('schoolMarks.standalone')}</option>
            {candidates.map((exam) => {
              const mark = linkedGrades.get(exam.id)?.value ?? exam.grade;
              return (
                <option key={exam.id} value={exam.id}>
                  {exam.title} · {exam.date}
                  {mark != null && ` · ${formatGrade(mark)}`}
                </option>
              );
            })}
          </select>
        </label>
      )}
      {linked && (
        <strong>
          {linked.title} · {linked.date}
        </strong>
      )}
      {existingValue != null && <span className="muted small">{t('schoolMarks.replaces', { grade: formatGrade(existingValue) })}</span>}
      <label className="field">
        <span>{t('schoolMarks.kind')}</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as SchoolGradeKind)}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {kindLabel(k)}
            </option>
          ))}
        </select>
      </label>
      <span className="muted small">{t('schoolMarks.weight')}</span>
      <div className="sx-grade-picker-grid">
        {GRADE_PILLS.map((pill) => (
          <button
            key={pill.label}
            type="button"
            aria-pressed={value === pill.value}
            className={`sx-grade-pick${value === pill.value ? ' on' : ''}`}
            onClick={() => setValue(pill.value)}
          >
            {pill.label}
          </button>
        ))}
      </div>
      {!linked && (
        <>
          <label className="field">
            <span>{t('schoolExtras.gradeTitleLabel')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>{t('schoolExtras.examDateLabel')}</span>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </>
      )}
    </Sheet>
  );
}

function ReportEditor({
  kid,
  terms,
  term,
  today,
  close,
  reports,
  report,
  subjects,
  subjectId,
  name,
}: EditorContext & {
  reports: SchoolReportCard[];
  report?: SchoolReportCard;
  subjects: Subject[];
  subjectId?: string;
  name: (id: string) => string;
}) {
  const { upsertReportCard } = useSchoolExtras();
  const [period, setPeriod] = useState(report ? (report.term ?? '') : term);
  const [title, setTitle] = useState(report?.title ?? termLabel(term));
  const [date, setDate] = useState(report?.date ?? today);
  const [values, setValues] = useState(report?.grades ?? {});
  const conflict = !!period && reports.some((r) => r.term === period && r.id !== report?.id);
  const ids = subjectId ? [subjectId] : [...new Set([...subjects.map((s) => s.id), ...Object.keys(report?.grades ?? {})])];
  const save = () => !!upsertReportCard({ id: report?.id, memberId: kid.id, title, date, grades: values, term: period || undefined });
  return (
    <Sheet
      title={`${kid.name} · ${subjectId ? name(subjectId) : t('schoolExtras.reportCardModalTitle')}`}
      close={close}
      save={save}
      disabled={conflict || !title.trim() || (subjectId ? values[subjectId] == null : !Object.keys(values).length)}
    >
      {subjectId ? (
        <strong>
          {termLabel(period)} · {t('schoolMarks.final')}
        </strong>
      ) : (
        <TermPicker
          terms={report && !report.term ? [...terms, ''] : terms}
          value={period}
          change={(next) => {
            if (title === termLabel(period)) setTitle(termLabel(next));
            setPeriod(next);
          }}
        />
      )}
      {conflict && <span role="alert">{t('schoolMarks.conflict')}</span>}
      <span className="muted small">{t('schoolMarks.manual')}</span>
      {!subjectId && (
        <>
          <label className="field">
            <span>{t('schoolExtras.reportCardTitleLabel')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </label>
          <label className="field">
            <span>{t('schoolExtras.examDateLabel')}</span>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </>
      )}
      {ids.map((id) => (
        <div className="sx-rc-editor-row" key={id}>
          <strong>{name(id)}</strong>
          <div className="sx-rc-num-pills">
            {REPORT_CARD_GRADES.map((n) => (
              <button
                key={n}
                type="button"
                className={`sx-grade-pick${values[id] === n ? ' on' : ''}`}
                aria-pressed={values[id] === n}
                onClick={() => {
                  const next = { ...values };
                  if (!subjectId && next[id] === n) delete next[id];
                  else next[id] = n;
                  setValues(next);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  );
}
