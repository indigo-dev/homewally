import { useState, type CSSProperties } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { fmt } from '../lib/dates';
import {
  CLEANING_FREQUENCIES,
  CLEANING_ICONS,
  CLEANING_ICON_COLORS,
  CLEANING_TASK_ASSIGN_MODES,
  nextDateForWeekday,
  retainedSteps,
  validCleaningDate,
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
  stale,
  members,
  fairnessEnabled,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  initial: CleaningTask;
  isNew: boolean;
  stale: boolean;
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
  const [taskAssign, setTaskAssign] = useState<CleaningTaskAssignMode>(initial.taskAssign);
  const [assigneeId, setAssigneeId] = useState(initial.assigneeId ?? '');
  const [rotationOrder, setRotationOrder] = useState<string[]>(initial.rotationOrder);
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

  const validPerson =
    taskAssign === 'open' ||
    (members.some((m) => m.id === assigneeId) &&
      (taskAssign !== 'rotation' || !rotationOrder.length || rotationOrder.includes(assigneeId)));
  const canSave = !stale && !!title.trim() && validCleaningDate(dueDate) && validPerson;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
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
      stepsDone: retainedSteps(initial, steps),
      substituteId:
        taskAssign === initial.taskAssign && (taskAssign === 'open' || assigneeId === initial.assigneeId)
          ? initial.substituteId
          : undefined,
      notes: notes.trim() || undefined,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  const weekdayShort = (wd: number) => fmt(new Date(2024, 0, 7 + wd), { weekday: 'short' });

  if (confirmDel && onDelete)
    return (
      <ConfirmDialog
        title={t('cleaning.deleteTaskTitle')}
        confirmLabel={t('common.delete')}
        confirmDisabled={stale}
        onConfirm={() => {
          onDelete(initial.id);
          playSound('shopPop');
          onClose();
        }}
        onClose={() => setConfirmDel(false)}
      >
        <p>{stale ? t('cleaning.changed') : t('cleaning.deleteTaskConfirm', { title: initial.title })}</p>
      </ConfirmDialog>
    );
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
                autoFocus={isNew}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('cleaning.taskTitlePlaceholder')}
              />
            </label>

            <details className="cl-design">
              <summary>
                {t('cleaning.iconLabel')} · {t('cleaning.colorLabel')}
              </summary>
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
            </details>
            <div className="field">
              <span>{t('cleaning.frequencyLabel')}</span>
              <OptionGroup
                label={t('cleaning.frequencyLabel')}
                value={frequency}
                onChange={handleFrequency}
                options={CLEANING_FREQUENCIES.map((f) => ({ value: f, label: t(`cleaning.freq.${f}`) }))}
              />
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
              <input required type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>

            {(members.length > 0 || initial.taskAssign !== 'open') && (
              <>
                <div className="field">
                  <span>{t('cleaning.responsibilityLabel')}</span>
                  <OptionGroup
                    label={t('cleaning.responsibilityLabel')}
                    value={taskAssign}
                    onChange={(mode) => {
                      setTaskAssign(mode);
                      if (mode !== 'open' && !assigneeId && members[0]) setAssigneeId(members[0].id);
                      haptic('tap');
                    }}
                    options={CLEANING_TASK_ASSIGN_MODES.map((mode) => ({ value: mode, label: t(`cleaning.taskAssign.${mode}`) }))}
                  />
                </div>

                {taskAssign !== 'open' && (
                  <div className="field">
                    <span>{taskAssign === 'fixed' ? t('cleaning.fixedAssigneeLabel') : t('cleaning.currentAssigneeLabel')}</span>
                    <PersonPicker
                      mode="single"
                      members={members}
                      label={t('cleaning.currentAssigneeLabel')}
                      value={assigneeId}
                      onChange={(id) => setAssigneeId(id ?? '')}
                    />
                  </div>
                )}

                {taskAssign === 'rotation' && (
                  <div className="field">
                    <span>{t('cleaning.participantsLabel')}</span>
                    <PersonPicker
                      mode="multi"
                      members={members}
                      label={t('cleaning.participantsLabel')}
                      selectedIds={rotationOrder}
                      allOption={{ label: t('common.all'), onSelectAll: () => setRotationOrder([]) }}
                      onToggle={(m) => toggleInRotation(m.id)}
                    />
                    <small>
                      {(rotationOrder.length
                        ? rotationOrder.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean)
                        : members.map((m) => m.name)
                      ).join(' → ')}
                    </small>
                  </div>
                )}
              </>
            )}

            {!validPerson && <p role="alert">{t('cleaning.invalidPerson')}</p>}
            {fairnessEnabled && (
              <div className="field">
                <span>{t('cleaning.pointsLabel')}</span>
                <OptionGroup
                  label={t('cleaning.pointsLabel')}
                  value={points}
                  onChange={setPoints}
                  options={[1, 2, 3, 4, 5].map((p) => ({ value: p, label: `${p} ★` }))}
                />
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

          {stale && <p role="alert">{t('cleaning.changed')}</p>}
          <div className="event-editor-foot">
            {!isNew && onDelete && (
              <button type="button" disabled={stale} className="btn danger" onClick={() => setConfirmDel(true)}>
                {t('common.delete')}
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" className="btn" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn primary" disabled={!canSave}>
              {t('common.save')}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
