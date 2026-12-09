import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor } from '../lib/school';
import {
  GRADE_PILLS,
  buildStudyPlan,
  formatGrade,
  gradeColor,
  useSchoolExtras,
  type PresentationSteps,
  type SchoolExam,
  type SchoolExamKind,
} from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';

type TaskFilter = 'all' | 'exam' | 'presentation' | 'homework';

function KidSelectPills({
  kids,
  value,
  onChange,
  allowAll = true,
}: {
  kids: Member[];
  value: string;
  onChange: (id: string) => void;
  allowAll?: boolean;
}) {
  if (kids.length === 0) return null;
  return (
    <div className="sx-kid-pills" role="group" aria-label={t('timetable.kids')}>
      {allowAll && (
        <button type="button" className={`chip ${value === '' ? 'on' : 'off'}`} aria-pressed={value === ''} onClick={() => onChange('')}>
          {t('schoolExtras.forAllKids')}
        </button>
      )}
      {kids.map((k) => {
        const on = value === k.id;
        return (
          <button
            key={k.id}
            type="button"
            className={`chip ${on ? 'on' : 'off'}`}
            style={{
              borderColor: on ? k.color : undefined,
              background: on ? `color-mix(in srgb, ${k.color} 22%, var(--surface))` : undefined,
            }}
            aria-pressed={on}
            onClick={() => onChange(k.id)}
          >
            <Avatar member={k} size={22} ring={false} />
            {k.name}
          </button>
        );
      })}
    </div>
  );
}

const PRES_STEPS: (keyof PresentationSteps)[] = ['topic', 'research', 'slides', 'practiced'];

export function SchoolTasksPanel({ kids, selectedKidId }: { kids: Member[]; selectedKidId?: string }) {
  const { school, paint, memberById } = useStore();
  const {
    exams,
    homework,
    addExam,
    updateExam,
    toggleStudySession,
    togglePresentationStep,
    setExamGrade,
    removeExam,
    addHomework,
    toggleHomework,
    removeHomework,
  } = useSchoolExtras();
  const today = useToday();
  const todayKey = dayKey(today);
  const subjects = subjectMap(school, paint);

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [creatingExam, setCreatingExam] = useState(false);
  const [creatingHw, setCreatingHw] = useState(false);
  const [planModalExam, setPlanModalExam] = useState<SchoolExam | null>(null);
  const [gradeModalExam, setGradeModalExam] = useState<SchoolExam | null>(null);

  // Exam / presentation form state
  const [examKind, setExamKind] = useState<SchoolExamKind>('exam');
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState(dayKey(addDays(today, 7)));
  const [examMemberId, setExamMemberId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const [examSubjectId, setExamSubjectId] = useState('');
  const [examNotes, setExamNotes] = useState('');
  const [withPlan, setWithPlan] = useState(true);
  const [planDaysBefore, setPlanDaysBefore] = useState(5);
  const [planSessions, setPlanSessions] = useState(3);
  const [planDuration, setPlanDuration] = useState(30);
  const [planTime, setPlanTime] = useState('16:00');

  // Homework form state
  const [hwTitle, setHwTitle] = useState('');
  const [hwDue, setHwDue] = useState(dayKey(addDays(today, 1)));
  const [hwMemberId, setHwMemberId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const [hwSubjectId, setHwSubjectId] = useState('');
  const [hwCalendar, setHwCalendar] = useState(true);

  const visibleSubjectsFor = (mid: string) => {
    const kid = kids.find((k) => k.id === mid) ?? kids[0];
    return kid?.timetable ? subjectsFor(kid.timetable.schoolType, school, paint) : [...subjects.values()];
  };

  const filteredExams = useMemo(() => {
    return exams
      .filter((e) => {
        if (selectedKidId && e.memberId && e.memberId !== selectedKidId) return false;
        const kind = e.kind ?? 'exam';
        if (filter === 'exam' && kind !== 'exam') return false;
        if (filter === 'presentation' && kind !== 'presentation') return false;
        if (filter === 'homework') return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [exams, selectedKidId, filter]);

  const filteredHw = useMemo(() => {
    if (filter === 'exam' || filter === 'presentation') return [];
    return homework
      .filter((h) => !selectedKidId || !h.memberId || h.memberId === selectedKidId)
      .sort((a, b) => Number(a.done) - Number(b.done) || a.dueDate.localeCompare(b.dueDate));
  }, [homework, selectedKidId, filter]);

  const openExamCreator = (kind: SchoolExamKind = 'exam') => {
    setExamKind(kind);
    setExamMemberId(selectedKidId ?? kids[0]?.id ?? '');
    setExamDate(dayKey(addDays(today, 7)));
    setExamTitle('');
    setExamSubjectId('');
    setExamNotes('');
    setWithPlan(true);
    setPlanDaysBefore(5);
    setPlanSessions(3);
    setPlanDuration(30);
    setPlanTime('16:00');
    setCreatingExam(true);
  };

  const openHwCreator = () => {
    setHwMemberId(selectedKidId ?? kids[0]?.id ?? '');
    setHwDue(dayKey(addDays(today, 1)));
    setHwTitle('');
    setHwSubjectId('');
    setHwCalendar(true);
    setCreatingHw(true);
  };

  const submitExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examDate) return;
    const sub = examSubjectId ? subjects.get(examSubjectId) : undefined;
    const fullTitle =
      sub && !examTitle.toLowerCase().includes(sub.name.toLowerCase()) ? `${sub.name}: ${examTitle.trim()}` : examTitle.trim();
    const studyPlan = withPlan ? buildStudyPlan(examDate, planDaysBefore, planSessions, planDuration, planTime, today) : undefined;
    addExam({
      title: fullTitle,
      date: examDate,
      kind: examKind,
      memberId: examMemberId || undefined,
      subjectId: examSubjectId || undefined,
      notes: examNotes.trim() || undefined,
      studyPlan,
    });
    playSound('eventSaved');
    haptic('tap');
    setCreatingExam(false);
  };

  const submitHw = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim() || !hwDue) return;
    addHomework({
      title: hwTitle.trim(),
      dueDate: hwDue,
      memberId: hwMemberId || undefined,
      subjectId: hwSubjectId || undefined,
      showInCalendar: hwCalendar,
    });
    playSound('eventSaved');
    haptic('tap');
    setCreatingHw(false);
  };

  const openPlanConfig = (ex: SchoolExam) => {
    setPlanDaysBefore(ex.studyPlan?.daysBefore ?? 5);
    setPlanSessions(ex.studyPlan?.sessions.length || 3);
    setPlanDuration(ex.studyPlan?.durationMin ?? 30);
    setPlanTime(ex.studyPlan?.time ?? '16:00');
    setPlanModalExam(ex);
  };

  const savePlanConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planModalExam) return;
    const plan = buildStudyPlan(planModalExam.date, planDaysBefore, planSessions, planDuration, planTime, today);
    updateExam(planModalExam.id, { studyPlan: plan });
    playSound('eventSaved');
    haptic('tap');
    setPlanModalExam(null);
  };

  const openHwCount = filteredHw.filter((h) => !h.done).length;

  return (
    <div className="sx-wrap">
      <div className="sx-task-top">
        <div className="sx-filter-pills" role="tablist" aria-label={t('schoolExtras.tabTasks')}>
          {(
            [
              ['all', t('common.all')],
              ['exam', `📝 ${t('schoolExtras.examsShort')}`],
              ['presentation', `🎤 ${t('schoolExtras.presentationsShort')}`],
              ['homework', `📚 ${t('schoolExtras.homeworkTitle')}`],
            ] as [TaskFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              className={`chip ${filter === id ? 'on' : 'off'}`}
              onClick={() => {
                haptic('tap');
                setFilter(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="sx-task-actions">
          <button type="button" className="btn" onClick={openHwCreator}>
            + 📚 {t('schoolExtras.addHomeworkBtn')}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => openExamCreator(filter === 'presentation' ? 'presentation' : 'exam')}
          >
            + 📝 {t('schoolExtras.addExamOrPresBtn')}
          </button>
        </div>
      </div>

      {/* Homework Section */}
      {filter !== 'exam' && filter !== 'presentation' && (
        <section className="sx-card">
          <div className="sx-sec-bar">
            <div>
              <h3 className="sx-sec-head">
                <span className="sx-sec-orb" aria-hidden>
                  📚
                </span>
                {t('schoolExtras.homeworkTitle')}
                {openHwCount > 0 && <span className="sx-count">{openHwCount}</span>}
              </h3>
            </div>
            <button type="button" className="btn small" onClick={openHwCreator}>
              + {t('common.add')}
            </button>
          </div>

          {filteredHw.length === 0 ? (
            <div className="sx-empty-inline">
              <span aria-hidden>✨</span>
              <span>{t('schoolExtras.noHomework')}</span>
            </div>
          ) : (
            <div className="sx-hw-list">
              {filteredHw.map((hw) => {
                const [y, m, d] = hw.dueDate.split('-').map(Number);
                const due = new Date(y, m - 1, d);
                const days = Math.round((startOfDay(due).getTime() - startOfDay(today).getTime()) / 86_400_000);
                const kid = hw.memberId ? memberById.get(hw.memberId) : undefined;
                const sub = hw.subjectId ? subjects.get(hw.subjectId) : undefined;
                const dueTone = hw.done ? '' : days < 0 ? 'danger' : days <= 1 ? 'soon' : 'accent';
                return (
                  <div
                    key={hw.id}
                    className={`sx-hw-row ${hw.done ? 'done' : ''}`}
                    style={{ '--sub-c': sub?.color ?? kid?.color ?? 'var(--accent)' } as CSSProperties}
                  >
                    <button
                      type="button"
                      className={`sx-check-btn ${hw.done ? 'checked' : ''}`}
                      aria-label={hw.done ? t('common.done') : t('schoolExtras.markDone')}
                      onClick={() => {
                        const done = toggleHomework(hw.id);
                        playSound(done ? 'todoDone' : 'shopPop');
                        haptic(done ? 'match' : 'tap');
                      }}
                    >
                      {hw.done ? '✓' : ''}
                    </button>
                    <div className="sx-row-main">
                      <strong>{hw.title}</strong>
                      <div className="sx-row-tags">
                        {sub && (
                          <span className="sx-tag sub" style={{ '--sub-c': sub.color } as CSSProperties}>
                            {sub.name}
                          </span>
                        )}
                        <span className={`sx-tag ${dueTone}`}>
                          {days < 0
                            ? t('schoolExtras.overdue')
                            : days === 0
                              ? t('common.today')
                              : days === 1
                                ? t('common.tomorrow')
                                : fmt(due, { weekday: 'short', day: 'numeric', month: 'numeric' })}
                        </span>
                        {hw.showInCalendar && <span className="sx-tag">📅</span>}
                        {kid && (
                          <span className="sx-tag kid">
                            <Avatar member={kid} size={16} ring={false} />
                            {kid.name}
                          </span>
                        )}
                      </div>
                    </div>
                    <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeHomework(hw.id)}>
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Exams & Presentations + Study Plans */}
      {filter !== 'homework' && (
        <section className="sx-card">
          <div className="sx-sec-bar">
            <div>
              <h3 className="sx-sec-head">
                <span className="sx-sec-orb" aria-hidden>
                  📝
                </span>
                {t('schoolExtras.examsAndPresTitle')}
              </h3>
              <span className="muted small">{t('schoolExtras.examsCalendarNote')}</span>
            </div>
            <button type="button" className="btn primary small" onClick={() => openExamCreator('exam')}>
              + {t('schoolExtras.addExamOrPresBtn')}
            </button>
          </div>

          {filteredExams.length === 0 ? (
            <div className="sx-empty-center">
              <span className="sx-empty-big" aria-hidden>
                📝
              </span>
              <strong>{t('schoolExtras.noExams')}</strong>
              <p className="muted small">{t('schoolExtras.studyPlanEmptyHint')}</p>
              <button type="button" className="btn primary" style={{ marginTop: 8 }} onClick={() => openExamCreator('exam')}>
                + {t('schoolExtras.addExamOrPresBtn')}
              </button>
            </div>
          ) : (
            <div className="sx-exam-stack">
              {filteredExams.map((ex) => {
                const [y, m, d] = ex.date.split('-').map(Number);
                const exDate = new Date(y, m - 1, d);
                const days = Math.round((startOfDay(exDate).getTime() - startOfDay(today).getTime()) / 86_400_000);
                const isPast = ex.date < todayKey;
                const kid = ex.memberId ? memberById.get(ex.memberId) : undefined;
                const sub = ex.subjectId ? subjects.get(ex.subjectId) : undefined;
                const isPres = ex.kind === 'presentation';
                const plan = ex.studyPlan;
                const doneSessions = plan ? plan.sessions.filter((s) => s.done).length : 0;
                const totalSessions = plan ? plan.sessions.length : 0;
                const planPct = totalSessions > 0 ? Math.round((doneSessions / totalSessions) * 100) : 0;

                return (
                  <article
                    key={ex.id}
                    className={`sx-exam-rich ${!isPast && days <= 3 ? 'soon' : ''} ${isPast ? 'past' : ''}`}
                    style={{ '--sub-c': sub?.color ?? kid?.color ?? 'var(--accent)' } as CSSProperties}
                  >
                    <div className="sx-exam-rich-top">
                      <div className="sx-cal-leaf" aria-hidden>
                        <span className="sx-cal-month">{fmt(exDate, { month: 'short' })}</span>
                        <strong className="sx-cal-day">{d}</strong>
                      </div>
                      <div className="sx-row-main">
                        <div className="sx-exam-title-row">
                          <span className="sx-kind-badge">
                            {isPres ? `🎤 ${t('schoolExtras.presentation')}` : `📝 ${t('schoolExtras.exam')}`}
                          </span>
                          <strong>{ex.title}</strong>
                        </div>
                        {ex.notes && <span className="muted small">{ex.notes}</span>}
                        <div className="sx-row-tags">
                          <span className={`sx-tag ${isPast ? '' : days <= 3 ? 'soon' : 'accent'}`}>
                            {isPast
                              ? fmt(exDate, { day: 'numeric', month: 'short' })
                              : days === 0
                                ? t('common.today')
                                : days === 1
                                  ? t('common.tomorrow')
                                  : t('dashboard.inDays', { n: days })}
                          </span>
                          {sub && (
                            <span className="sx-tag sub" style={{ '--sub-c': sub.color } as CSSProperties}>
                              {sub.name}
                            </span>
                          )}
                          {kid && (
                            <span className="sx-tag kid">
                              <Avatar member={kid} size={16} ring={false} />
                              {kid.name}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="sx-exam-right-btns">
                        <button
                          type="button"
                          className={`sx-grade-pill-btn ${ex.grade != null ? 'graded' : ''}`}
                          style={ex.grade != null ? ({ '--g-c': gradeColor(ex.grade) } as CSSProperties) : undefined}
                          onClick={() => setGradeModalExam(ex)}
                        >
                          {ex.grade != null ? `★ ${formatGrade(ex.grade)}` : `★ ${t('schoolExtras.enterGradeShort')}`}
                        </button>
                        <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeExam(ex.id)}>
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Presentation milestones */}
                    {isPres && (
                      <div className="sx-pres-steps">
                        {PRES_STEPS.map((step) => {
                          const on = Boolean(ex.presentationSteps?.[step]);
                          return (
                            <button
                              key={step}
                              type="button"
                              className={`sx-step-pill ${on ? 'done' : ''}`}
                              onClick={() => {
                                const next = togglePresentationStep(ex.id, step);
                                playSound(next ? 'todoDone' : 'shopPop');
                                haptic('tap');
                              }}
                            >
                              {on ? '✓' : '○'} {t(`schoolExtras.presSteps.${step}`)}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Study Plan Strip */}
                    <div className="sx-study-box">
                      {plan && totalSessions > 0 ? (
                        <>
                          <div className="sx-study-head">
                            <span>
                              📖 <strong>{t('schoolExtras.studyPlanTitle')}</strong> · {doneSessions}/{totalSessions} ({plan.durationMin}{' '}
                              min · {plan.time})
                            </span>
                            <button type="button" className="btn small ghost" onClick={() => openPlanConfig(ex)}>
                              ⚙ {t('schoolExtras.editPlanBtn')}
                            </button>
                          </div>
                          <div className="sx-study-bar" aria-hidden>
                            <i style={{ width: `${planPct}%` }} />
                          </div>
                          <div className="sx-study-slots">
                            {plan.sessions.map((slot) => {
                              const [sy, sm, sd] = slot.date.split('-').map(Number);
                              const sDate = new Date(sy, sm - 1, sd);
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  className={`sx-slot-chip ${slot.done ? 'done' : ''}`}
                                  onClick={() => {
                                    const next = toggleStudySession(ex.id, slot.id);
                                    playSound(next ? 'todoDone' : 'shopPop');
                                    haptic(next ? 'match' : 'tap');
                                  }}
                                >
                                  <span>{slot.done ? '✓' : '📖'}</span>
                                  <span>
                                    {fmt(sDate, { weekday: 'short', day: 'numeric', month: 'numeric' })} · {slot.time}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <button type="button" className="sx-add-plan-btn" onClick={() => openPlanConfig(ex)}>
                          📖 + {t('schoolExtras.createStudyPlanBtn')}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* New Exam / Presentation Modal with Study Plan Setup */}
      {creatingExam && (
        <Modal onClose={() => setCreatingExam(false)} label={t('schoolExtras.newExamTitle')}>
          <form className="modal event-editor" onSubmit={submitExam}>
            <div className="event-editor-head">
              <h2>{examKind === 'presentation' ? `🎤 ${t('schoolExtras.newPresTitle')}` : `📝 ${t('schoolExtras.newExamTitle')}`}</h2>
              <button type="button" className="icon-btn" onClick={() => setCreatingExam(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <div className="segmented small" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={examKind === 'exam'}
                  className={examKind === 'exam' ? 'active' : ''}
                  onClick={() => setExamKind('exam')}
                >
                  📝 {t('schoolExtras.exam')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={examKind === 'presentation'}
                  className={examKind === 'presentation' ? 'active' : ''}
                  onClick={() => setExamKind('presentation')}
                >
                  🎤 {t('schoolExtras.presentation')}
                </button>
              </div>
              {kids.length > 0 && (
                <div className="field">
                  <span>{t('timetable.kids')}</span>
                  <KidSelectPills kids={kids} value={examMemberId} onChange={setExamMemberId} />
                </div>
              )}
              <div className="field">
                <span>{t('schoolExtras.subjectLabel')}</span>
                <div className="sx-sub-pills">
                  {visibleSubjectsFor(examMemberId).map((sub) => {
                    const on = examSubjectId === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        className={`chip ${on ? 'on' : 'off'}`}
                        style={{
                          borderColor: on ? sub.color : undefined,
                          background: on ? `color-mix(in srgb, ${sub.color} 22%, var(--surface))` : undefined,
                        }}
                        onClick={() => setExamSubjectId(on ? '' : sub.id)}
                      >
                        <span className="sx-dot" style={{ background: sub.color }} />
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="field-row">
                <label className="field" style={{ flex: 2 }}>
                  <span>{t('schoolExtras.topicTitleLabel')}</span>
                  <input
                    type="text"
                    autoFocus
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder={
                      examKind === 'presentation' ? t('schoolExtras.presTitlePlaceholder') : t('schoolExtras.examTitlePlaceholder')
                    }
                  />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  <span>{t('schoolExtras.examDateLabel')}</span>
                  <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
                </label>
              </div>
              <label className="field">
                <span>{t('schoolExtras.examNotesLabel')}</span>
                <input
                  type="text"
                  value={examNotes}
                  onChange={(e) => setExamNotes(e.target.value)}
                  placeholder={t('schoolExtras.examNotesPlaceholder')}
                />
              </label>

              {/* Built-in Study Plan configurator */}
              <div className="sx-plan-config-box">
                <label className="sx-plan-toggle">
                  <input type="checkbox" checked={withPlan} onChange={(e) => setWithPlan(e.target.checked)} />
                  <span>📖 {t('schoolExtras.withStudyPlanLabel')}</span>
                </label>
                {withPlan && (
                  <div className="sx-plan-grid">
                    <div className="field">
                      <span>{t('schoolExtras.planStartLabel')}</span>
                      <div className="segmented small">
                        {[3, 5, 7, 10].map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={planDaysBefore === d ? 'active' : ''}
                            onClick={() => setPlanDaysBefore(d)}
                          >
                            {d}d
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span>{t('schoolExtras.planSessionsLabel')}</span>
                      <div className="segmented small">
                        {[2, 3, 4, 5].map((n) => (
                          <button key={n} type="button" className={planSessions === n ? 'active' : ''} onClick={() => setPlanSessions(n)}>
                            {n}×
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span>{t('schoolExtras.planDurationLabel')}</span>
                      <div className="segmented small">
                        {[20, 30, 45, 60].map((m) => (
                          <button key={m} type="button" className={planDuration === m ? 'active' : ''} onClick={() => setPlanDuration(m)}>
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="field">
                      <span>{t('schoolExtras.planTimeLabel')}</span>
                      <input type="time" value={planTime} onChange={(e) => setPlanTime(e.target.value || '16:00')} />
                    </label>
                  </div>
                )}
              </div>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={() => setCreatingExam(false)}>
                {t('common.cancel')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="submit" className="btn primary" disabled={!examTitle.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* New Homework Modal */}
      {creatingHw && (
        <Modal onClose={() => setCreatingHw(false)} label={t('schoolExtras.newHomeworkTitle')}>
          <form className="modal event-editor" onSubmit={submitHw}>
            <div className="event-editor-head">
              <h2>📚 {t('schoolExtras.newHomeworkTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setCreatingHw(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              {kids.length > 0 && (
                <div className="field">
                  <span>{t('timetable.kids')}</span>
                  <KidSelectPills kids={kids} value={hwMemberId} onChange={setHwMemberId} />
                </div>
              )}
              <div className="field">
                <span>{t('schoolExtras.subjectLabel')}</span>
                <div className="sx-sub-pills">
                  {visibleSubjectsFor(hwMemberId).map((sub) => {
                    const on = hwSubjectId === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        className={`chip ${on ? 'on' : 'off'}`}
                        style={{
                          borderColor: on ? sub.color : undefined,
                          background: on ? `color-mix(in srgb, ${sub.color} 22%, var(--surface))` : undefined,
                        }}
                        onClick={() => setHwSubjectId(on ? '' : sub.id)}
                      >
                        <span className="sx-dot" style={{ background: sub.color }} />
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="field-row">
                <label className="field" style={{ flex: 2 }}>
                  <span>{t('schoolExtras.homeworkTaskLabel')}</span>
                  <input
                    type="text"
                    autoFocus
                    value={hwTitle}
                    onChange={(e) => setHwTitle(e.target.value)}
                    placeholder={t('schoolExtras.homeworkPlaceholder')}
                  />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  <span>{t('schoolExtras.dueDateLabel')}</span>
                  <input type="date" value={hwDue} onChange={(e) => setHwDue(e.target.value)} />
                </label>
              </div>
              <label className="sx-plan-toggle">
                <input type="checkbox" checked={hwCalendar} onChange={(e) => setHwCalendar(e.target.checked)} />
                <span>📅 {t('schoolExtras.showHwInCalendar')}</span>
              </label>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={() => setCreatingHw(false)}>
                {t('common.cancel')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="submit" className="btn primary" disabled={!hwTitle.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Standalone Study Plan Editor Modal */}
      {planModalExam && (
        <Modal onClose={() => setPlanModalExam(null)} label={t('schoolExtras.studyPlanTitle')}>
          <form className="modal event-editor" onSubmit={savePlanConfig}>
            <div className="event-editor-head">
              <h2>📖 {t('schoolExtras.studyPlanTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setPlanModalExam(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <p className="muted small" style={{ margin: 0 }}>
                {planModalExam.title} · {t('schoolExtras.studyPlanCalendarHint')}
              </p>
              <div className="sx-plan-grid">
                <div className="field">
                  <span>{t('schoolExtras.planStartLabel')}</span>
                  <div className="segmented small">
                    {[3, 5, 7, 10].map((d) => (
                      <button key={d} type="button" className={planDaysBefore === d ? 'active' : ''} onClick={() => setPlanDaysBefore(d)}>
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>{t('schoolExtras.planSessionsLabel')}</span>
                  <div className="segmented small">
                    {[2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" className={planSessions === n ? 'active' : ''} onClick={() => setPlanSessions(n)}>
                        {n}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>{t('schoolExtras.planDurationLabel')}</span>
                  <div className="segmented small">
                    {[20, 30, 45, 60].map((m) => (
                      <button key={m} type="button" className={planDuration === m ? 'active' : ''} onClick={() => setPlanDuration(m)}>
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
                <label className="field">
                  <span>{t('schoolExtras.planTimeLabel')}</span>
                  <input type="time" value={planTime} onChange={(e) => setPlanTime(e.target.value || '16:00')} />
                </label>
              </div>
            </div>
            <div className="event-editor-foot">
              {planModalExam.studyPlan && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    updateExam(planModalExam.id, { studyPlan: undefined });
                    setPlanModalExam(null);
                  }}
                >
                  {t('common.delete')}
                </button>
              )}
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => setPlanModalExam(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn primary">
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Quick Grade Entry Modal for an Exam / Presentation */}
      {gradeModalExam && (
        <Modal onClose={() => setGradeModalExam(null)} label={t('schoolExtras.enterGradeShort')}>
          <div className="modal event-editor">
            <div className="event-editor-head">
              <h2>★ {gradeModalExam.title}</h2>
              <button type="button" className="icon-btn" onClick={() => setGradeModalExam(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <div className="sx-grade-picker-grid">
                {GRADE_PILLS.map((g) => {
                  const on = gradeModalExam.grade != null && Math.abs(gradeModalExam.grade - g.value) < 0.04;
                  return (
                    <button
                      key={g.label}
                      type="button"
                      className={`sx-grade-pick ${on ? 'on' : ''}`}
                      style={{ '--g-c': gradeColor(g.value) } as CSSProperties}
                      onClick={() => {
                        setExamGrade(gradeModalExam.id, g.value);
                        playSound(g.value <= 2.3 ? 'gameWin' : 'eventSaved');
                        haptic('match');
                        setGradeModalExam(null);
                      }}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="event-editor-foot">
              {gradeModalExam.grade != null && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setExamGrade(gradeModalExam.id, undefined);
                    setGradeModalExam(null);
                  }}
                >
                  {t('schoolExtras.clearGrade')}
                </button>
              )}
              <div style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => setGradeModalExam(null)}>
                {t('common.close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
