import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, daysBetweenYmd, fmt, parseYmd } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap } from '../lib/school';
import {
  buildStudyPlan,
  useSchoolExtras,
  type PresentationSteps,
  type SchoolExam,
  type SchoolHomework,
  type SchoolStudyPlan,
} from '../lib/schoolExtras';
import type { AgendaEntry } from '../lib/schoolOverview';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';

const PRES_STEPS: (keyof PresentationSteps)[] = ['topic', 'research', 'slides', 'practiced'];
const longDate = (ymd: string) => fmt(parseYmd(ymd), { weekday: 'long', day: 'numeric', month: 'long' });

export function Dialog({
  title,
  onClose,
  onSubmit,
  foot,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit?: (event: FormEvent) => void;
  foot: ReactNode;
  children: ReactNode;
}) {
  const body = (
    <>
      <div className="event-editor-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
          ✕
        </button>
      </div>
      <div className="event-editor-body">{children}</div>
      <div className="event-editor-foot">{foot}</div>
    </>
  );
  return (
    <Modal onClose={onClose} label={title}>
      {onSubmit ? (
        <form className="modal event-editor so-dialog" onSubmit={onSubmit}>
          {body}
        </form>
      ) : (
        <div className="modal event-editor so-dialog">{body}</div>
      )}
    </Modal>
  );
}

interface PlanDraft {
  daysBefore: number;
  sessions: number;
  duration: number;
  time: string;
}
const planDraft = (plan?: SchoolStudyPlan): PlanDraft => ({
  daysBefore: plan?.daysBefore ?? 5,
  sessions: plan?.sessions.length || 3,
  duration: plan?.durationMin ?? 30,
  time: plan?.time ?? '16:00',
});

function PlanFields({ value, onChange }: { value: PlanDraft; onChange: (next: PlanDraft) => void }) {
  const set = (patch: Partial<PlanDraft>) => onChange({ ...value, ...patch });
  return (
    <div className="sx-plan-grid">
      <div className="field">
        <span>{t('schoolExtras.planStartLabel')}</span>
        <OptionGroup
          label={t('schoolExtras.planStartLabel')}
          value={value.daysBefore}
          onChange={(daysBefore) => set({ daysBefore })}
          options={[3, 5, 7, 10].map((d) => ({ value: d, label: `${d}d` }))}
        />
      </div>
      <div className="field">
        <span>{t('schoolExtras.planSessionsLabel')}</span>
        <OptionGroup
          label={t('schoolExtras.planSessionsLabel')}
          value={value.sessions}
          onChange={(sessions) => set({ sessions })}
          options={[2, 3, 4, 5].map((n) => ({ value: n, label: `${n}×` }))}
        />
      </div>
      <div className="field">
        <span>{t('schoolExtras.planDurationLabel')}</span>
        <OptionGroup
          label={t('schoolExtras.planDurationLabel')}
          value={value.duration}
          onChange={(duration) => set({ duration })}
          options={[20, 30, 45, 60].map((m) => ({ value: m, label: `${m}m` }))}
        />
      </div>
      <label className="field">
        <span>{t('schoolExtras.planTimeLabel')}</span>
        <input type="time" value={value.time} onChange={(e) => set({ time: e.target.value || '16:00' })} />
      </label>
    </div>
  );
}

export type SchoolEntryKind = 'homework' | 'exam' | 'presentation';

export interface EntryDraft {
  kind?: SchoolEntryKind;
  memberId?: string;
  subjectId?: string;
  date?: string;
}

/** "Tomorrow", "Monday" or a short date */
export function dayLabel(ymd: string, today: string) {
  const days = daysBetweenYmd(today, ymd);
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  if (days === -1) return t('common.yesterday');
  return fmt(parseYmd(ymd), days > 1 && days < 7 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
}

function EntryMeta({ item, date }: { item: SchoolHomework | SchoolExam; date: string }) {
  const { school, paint, memberById } = useStore();
  const kid = item.memberId ? memberById.get(item.memberId) : undefined;
  const subject = item.subjectId ? subjectMap(school, paint).get(item.subjectId) : undefined;
  return (
    <div className="so-meta">
      {subject && (
        <span className="so-meta-item">
          <span className="sx-dot" style={{ background: subject.color }} />
          {subject.name}
        </span>
      )}
      <span className="so-meta-item">{longDate(date)}</span>
      {kid && (
        <span className="so-meta-item">
          <Avatar member={kid} size={22} ring={false} />
          {kid.name}
        </span>
      )}
    </div>
  );
}

/** Details of one entry: study plan, presentation steps and removal. */
export function SchoolEntryDetail({ entry, onClose }: { entry: Pick<AgendaEntry, 'type' | 'id'>; onClose: () => void }) {
  const today = useToday();
  const { exams, homework, updateExam, toggleStudySession, togglePresentationStep, removeExam, removeHomework, toggleHomework } =
    useSchoolExtras();
  const [plan, setPlan] = useState<PlanDraft | null>(null);
  const [removing, setRemoving] = useState(false);
  const exam = entry.type === 'exam' ? exams.find((e) => e.id === entry.id) : undefined;
  const hw = entry.type === 'homework' ? homework.find((h) => h.id === entry.id) : undefined;
  const item = exam ?? hw;
  if (!item) return null;

  if (removing)
    return (
      <ConfirmDialog
        title={t('common.delete')}
        confirmLabel={t('common.delete')}
        onClose={() => setRemoving(false)}
        onConfirm={() => {
          if (exam) removeExam(exam.id);
          else removeHomework(item.id);
          onClose();
        }}
      >
        <p>{t('schoolExtras.removeNamed', { name: item.title })}</p>
        {exam && <p>{t('schoolExtras.removeExamHint')}</p>}
      </ConfirmDialog>
    );

  if (exam && plan)
    return (
      <Dialog
        title={t('schoolExtras.studyPlanTitle')}
        onClose={() => setPlan(null)}
        onSubmit={(event) => {
          event.preventDefault();
          updateExam(exam.id, {
            studyPlan: buildStudyPlan(exam.date, plan.daysBefore, plan.sessions, plan.duration, plan.time, today),
          });
          playSound('eventSaved');
          haptic('tap');
          setPlan(null);
        }}
        foot={
          <>
            {exam.studyPlan && (
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  updateExam(exam.id, { studyPlan: undefined });
                  setPlan(null);
                }}
              >
                {t('common.delete')}
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="btn" onClick={() => setPlan(null)}>
              {t('common.back')}
            </button>
            <button type="submit" className="btn primary">
              {t('common.save')}
            </button>
          </>
        }
      >
        <p className="muted small" style={{ margin: 0 }}>
          {exam.title} · {t('schoolExtras.studyPlanCalendarHint')}
        </p>
        <PlanFields value={plan} onChange={setPlan} />
      </Dialog>
    );

  const sessions = exam?.studyPlan?.sessions ?? [];
  return (
    <Dialog
      title={item.title}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="btn danger" onClick={() => setRemoving(true)}>
            {t('common.delete')}
          </button>
          <div style={{ flex: 1 }} />
          {hw ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                const done = toggleHomework(hw.id);
                playSound(done ? 'todoDone' : 'shopPop');
                haptic(done ? 'match' : 'tap');
                onClose();
              }}
            >
              {hw.done ? t('schoolOverview.reopen') : t('schoolOverview.markDone')}
            </button>
          ) : (
            <button type="button" className="btn" onClick={onClose}>
              {t('common.close')}
            </button>
          )}
        </>
      }
    >
      <EntryMeta item={item} date={exam ? exam.date : hw!.dueDate} />
      {hw?.notes && <p className="so-notes">{hw.notes}</p>}
      {exam?.kind === 'presentation' && (
        <div className="sx-pres-steps">
          {PRES_STEPS.map((step) => {
            const on = Boolean(exam.presentationSteps?.[step]);
            return (
              <button
                key={step}
                type="button"
                className={`sx-step-pill ${on ? 'done' : ''}`}
                aria-pressed={on}
                onClick={() => {
                  playSound(togglePresentationStep(exam.id, step) ? 'todoDone' : 'shopPop');
                  haptic('tap');
                }}
              >
                {on ? '✓' : '○'} {t(`schoolExtras.presSteps.${step}`)}
              </button>
            );
          })}
        </div>
      )}
      {exam && (
        <label className="field">
          <span>{t('schoolExtras.examNotesLabel')}</span>
          <input
            type="text"
            value={exam.notes ?? ''}
            onChange={(e) => updateExam(exam.id, { notes: e.target.value || undefined })}
            placeholder={t('schoolExtras.examNotesPlaceholder')}
          />
        </label>
      )}
      {exam && (
        <div className="sx-study-box">
          {sessions.length > 0 && exam.studyPlan ? (
            <>
              <div className="sx-study-head">
                <span>
                  <strong>{t('schoolExtras.studyPlanTitle')}</strong> · {exam.studyPlan.durationMin} {t('common.minutesShort')}
                </span>
                <button type="button" className="btn small ghost" onClick={() => setPlan(planDraft(exam.studyPlan))}>
                  {t('schoolExtras.editPlanBtn')}
                </button>
              </div>
              <div className="sx-study-slots">
                {sessions.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    className={`sx-slot-chip ${slot.done ? 'done' : ''}`}
                    aria-pressed={slot.done}
                    onClick={() => {
                      const done = toggleStudySession(exam.id, slot.id);
                      playSound(done ? 'todoDone' : 'shopPop');
                      haptic(done ? 'match' : 'tap');
                    }}
                  >
                    <span aria-hidden>{slot.done ? '✓' : '○'}</span>
                    <span>
                      {fmt(parseYmd(slot.date), { weekday: 'short', day: 'numeric', month: 'numeric' })} · {slot.time}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button type="button" className="sx-add-plan-btn" onClick={() => setPlan(planDraft())}>
              + {t('schoolExtras.createStudyPlanBtn')}
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** Done homework and past exams. Opening an entry replaces the list, going back returns to it. */
export function SchoolHistory({ kids, onClose }: { kids: Member[]; onClose: () => void }) {
  const today = dayKey(useToday());
  const { memberById, school, paint } = useStore();
  const { exams, homework } = useSchoolExtras();
  const [open, setOpen] = useState<Pick<AgendaEntry, 'type' | 'id'> | null>(null);
  const subjects = subjectMap(school, paint);
  const mine = (memberId?: string) => !memberId || kids.some((k) => k.id === memberId);
  const rows = [
    ...exams.filter((e) => e.date < today && mine(e.memberId)).map((item) => ({ type: 'exam' as const, date: item.date, item })),
    ...homework.filter((h) => h.done && mine(h.memberId)).map((item) => ({ type: 'homework' as const, date: item.dueDate, item })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  if (open) return <SchoolEntryDetail entry={open} onClose={() => setOpen(null)} />;
  return (
    <Dialog
      title={t('schoolOverview.history')}
      onClose={onClose}
      foot={
        <>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.close')}
          </button>
        </>
      }
    >
      {rows.length === 0 && <p className="muted">{t('schoolOverview.historyEmpty')}</p>}
      <div className="so-history">
        {rows.map(({ type, date, item }) => {
          const kid = item.memberId ? memberById.get(item.memberId) : undefined;
          const subject = item.subjectId ? subjects.get(item.subjectId) : undefined;
          return (
            <button
              key={item.id}
              type="button"
              className="so-history-row"
              style={{ '--c': subject?.color ?? 'var(--line-strong)' } as CSSProperties}
              onClick={() => setOpen({ type, id: item.id })}
            >
              <span className="so-dot" aria-hidden />
              <span className="so-row-text">
                <strong>{item.title}</strong>
                <span className="muted small">
                  {fmt(parseYmd(date), { weekday: 'short', day: 'numeric', month: 'short' })}
                  {subject && ` · ${subject.name}`}
                </span>
              </span>
              {kid && kids.length > 1 && <Avatar member={kid} size={24} ring={false} />}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
