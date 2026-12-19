import { useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import {
  CLEANING_FREQUENCIES,
  CLEANING_ICONS,
  CLEANING_ICON_COLORS,
  CLEANING_TASK_ASSIGN_MODES,
  nextDateForWeekday,
  supportsWeekday,
  type CleaningFrequency,
  type CleaningIconId,
  type CleaningTask,
  type CleaningTaskAssignMode,
} from '../lib/cleaning';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { CleaningIcon } from './CleaningIcon';

const SWATCHES = ['#0ea5e9', '#f97316', '#8b5cf6', '#10b981', '#06b6d4', '#f59e0b', '#ec4899', '#22c55e', '#6366f1', '#64748b'];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const; // Mon..Sun

export function CleaningTaskEditor({
  initial,
  isNew,
  members,
  fairnessEnabled,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  initial: CleaningTask;
  isNew: boolean;
  members: readonly Member[];
  fairnessEnabled: boolean;
  today: Date;
  onSave: (task: CleaningTask) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [icon, setIcon] = useState<CleaningIconId>(initial.icon);
  const [color, setColor] = useState(initial.color);
  const [points, setPoints] = useState(initial.points);
  const [frequency, setFrequency] = useState<CleaningFrequency>(initial.frequency);
  const [weekday, setWeekday] = useState<number | undefined>(initial.weekday);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [taskAssign, setTaskAssign] = useState<CleaningTaskAssignMode>(members.length === 0 ? 'open' : initial.taskAssign);
  const [assigneeId, setAssigneeId] = useState(initial.assigneeId ?? members[0]?.id ?? '');
  const [rotationOrder, setRotationOrder] = useState<string[]>(
    initial.rotationOrder.length > 0 ? initial.rotationOrder : members.map((m) => m.id),
  );
  const [stepsText, setStepsText] = useState(initial.steps.join('\n'));
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [confirmDel, setConfirmDel] = useState(false);

  const toggleInRotation = (id: string) => {
    setRotationOrder((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const handleFrequency = (next: CleaningFrequency) => {
    setFrequency(next);
    if (!supportsWeekday(next)) setWeekday(undefined);
    haptic('tap');
  };

  const handleWeekday = (wd: number | undefined) => {
    setWeekday(wd);
    if (wd !== undefined) setDueDate(nextDateForWeekday(wd, today, true));
    haptic('tap');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const steps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    onSave({
      ...initial,
      title: title.trim(),
      icon,
      color,
      points,
      frequency,
      weekday: supportsWeekday(frequency) ? weekday : undefined,
      dueDate,
      taskAssign,
      assigneeId: taskAssign === 'open' ? undefined : assigneeId || members[0]?.id || undefined,
      rotationOrder: taskAssign === 'rotation' ? rotationOrder : [],
      steps,
      stepsDone: initial.stepsDone.filter((i) => i < steps.length),
      notes: notes.trim() || undefined,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  const weekdayShort = (wd: number) => fmt(new Date(2024, 0, 7 + wd), { weekday: 'short' });

  return (
    <>
      <Modal onClose={onClose} label={isNew ? t('cleaning.newTaskTitle') : t('cleaning.editTaskTitle')}>
        <form className="modal event-editor cl-editor" onSubmit={submit}>
          <div className="event-editor-head">
            <h2 className="cl-editor-title">
              <span className="cl-editor-ico" style={{ background: `color-mix(in srgb, ${color} 18%, var(--surface-2))`, color }}>
                <CleaningIcon icon={icon} size={22} />
              </span>
              {isNew ? t('cleaning.newTaskTitle') : t('cleaning.editTaskTitle')}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              ✕
            </button>
          </div>

          <div className="event-editor-body">
            <label className="field">
              <span>{t('cleaning.taskTitleLabel')}</span>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('cleaning.taskTitlePlaceholder')}
              />
            </label>

            <div className="field">
              <span>{t('cleaning.iconLabel')}</span>
              <div className="cl-icon-grid">
                {CLEANING_ICONS.map((ic) => {
                  const on = icon === ic;
                  const c = CLEANING_ICON_COLORS[ic];
                  return (
                    <button
                      key={ic}
                      type="button"
                      className={`cl-icon-pick ${on ? 'on' : ''}`}
                      style={{ '--ic-c': c } as CSSProperties}
                      aria-pressed={on}
                      title={t(`cleaning.icons.${ic}`)}
                      onClick={() => {
                        setIcon(ic);
                        setColor(c);
                        haptic('tap');
                      }}
                    >
                      <CleaningIcon icon={ic} size={22} />
                      <span>{t(`cleaning.icons.${ic}`)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field">
              <span>{t('cleaning.colorLabel')}</span>
              <div className="cl-swatches">
                {SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    className={`cl-swatch ${color === sw ? 'on' : ''}`}
                    style={{ background: sw }}
                    aria-label={sw}
                    aria-pressed={color === sw}
                    onClick={() => setColor(sw)}
                  />
                ))}
              </div>
            </div>

            <div className="field">
              <span>{t('cleaning.frequencyLabel')}</span>
              <div className="segmented small">
                {CLEANING_FREQUENCIES.map((f) => (
                  <button key={f} type="button" className={frequency === f ? 'active' : ''} onClick={() => handleFrequency(f)}>
                    {t(`cleaning.freq.${f}`)}
                  </button>
                ))}
              </div>
            </div>

            {supportsWeekday(frequency) && (
              <div className="field">
                <span>{t('cleaning.weekdayLabel')}</span>
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${weekday === undefined ? 'on tinted' : 'off'}`}
                    aria-pressed={weekday === undefined}
                    onClick={() => handleWeekday(undefined)}
                  >
                    {t('cleaning.weekdayFlexible')}
                  </button>
                  {WEEKDAY_ORDER.map((wd) => {
                    const on = weekday === wd;
                    return (
                      <button
                        key={wd}
                        type="button"
                        className={`chip ${on ? 'on tinted' : 'off'}`}
                        aria-pressed={on}
                        onClick={() => handleWeekday(wd)}
                      >
                        {weekdayShort(wd)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="field">
              <span>{t('cleaning.nextDueLabel')}</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>

            {members.length > 0 && (
              <>
                <div className="field">
                  <span>{t('cleaning.responsibilityLabel')}</span>
                  <div className="segmented small">
                    {CLEANING_TASK_ASSIGN_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={taskAssign === mode ? 'active' : ''}
                        onClick={() => {
                          setTaskAssign(mode);
                          if (mode !== 'open' && !assigneeId && members[0]) setAssigneeId(members[0].id);
                          haptic('tap');
                        }}
                      >
                        {t(`cleaning.taskAssign.${mode}`)}
                      </button>
                    ))}
                  </div>
                </div>

                {taskAssign !== 'open' && (
                  <div className="field">
                    <span>{taskAssign === 'fixed' ? t('cleaning.fixedAssigneeLabel') : t('cleaning.currentAssigneeLabel')}</span>
                    <div className="chip-row">
                      {members.map((m) => {
                        const on = assigneeId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`chip ${on ? 'on' : 'off'}`}
                            style={
                              on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined
                            }
                            aria-pressed={on}
                            onClick={() => setAssigneeId(m.id)}
                          >
                            <Avatar member={m} size={22} ring={false} />
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {taskAssign === 'rotation' && (
                  <div className="field">
                    <span>{t('cleaning.participantsLabel')}</span>
                    <div className="chip-row">
                      {members.map((m) => {
                        const on = rotationOrder.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`chip ${on ? 'on' : 'off'}`}
                            style={
                              on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined
                            }
                            aria-pressed={on}
                            onClick={() => toggleInRotation(m.id)}
                          >
                            <Avatar member={m} size={22} ring={false} />
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {fairnessEnabled && (
              <div className="field">
                <span>{t('cleaning.pointsLabel')}</span>
                <div className="segmented small">
                  {[1, 2, 3, 4, 5].map((p) => (
                    <button key={p} type="button" className={points === p ? 'active' : ''} onClick={() => setPoints(p)}>
                      {p} ★
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="field">
              <span>{t('cleaning.stepsLabel')}</span>
              <textarea
                rows={3}
                value={stepsText}
                onChange={(e) => setStepsText(e.target.value)}
                placeholder={t('cleaning.stepsPlaceholder')}
              />
            </label>

            <label className="field">
              <span>{t('cleaning.notesLabel')}</span>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('cleaning.notesPlaceholder')} />
            </label>
          </div>

          <div className="event-editor-foot">
            {!isNew && onDelete && (
              <button type="button" className="btn danger" onClick={() => setConfirmDel(true)}>
                {t('common.delete')}
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="btn" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn primary" disabled={!title.trim()}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </Modal>

      {confirmDel && onDelete && (
        <ConfirmDialog
          title={t('cleaning.deleteTaskTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            onDelete(initial.id);
            playSound('shopPop');
            setConfirmDel(false);
            onClose();
          }}
          onClose={() => setConfirmDel(false)}
        >
          <p>{t('cleaning.deleteTaskConfirm', { title: title || initial.title })}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
