import { useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import {
  FLATSHARE_FREQUENCIES,
  FLATSHARE_ICONS,
  FLATSHARE_ICON_COLORS,
  type FlatshareFrequency,
  type FlatshareIconId,
  type FlatshareTask,
} from '../lib/flatshare';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';
import { FlatshareIcon } from './FlatshareIcon';

const SWATCHES = ['#0ea5e9', '#f97316', '#8b5cf6', '#10b981', '#06b6d4', '#f59e0b', '#ec4899', '#22c55e', '#6366f1', '#64748b'];

export function FlatshareTaskEditor({
  initial,
  isNew,
  residents,
  onSave,
  onDelete,
  onClose,
}: {
  initial: FlatshareTask;
  isNew: boolean;
  residents: readonly Member[];
  onSave: (task: FlatshareTask) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [icon, setIcon] = useState<FlatshareIconId>(initial.icon);
  const [color, setColor] = useState(initial.color);
  const [points, setPoints] = useState(initial.points);
  const [frequency, setFrequency] = useState<FlatshareFrequency>(initial.frequency);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [assigneeId, setAssigneeId] = useState(initial.assigneeId ?? residents[0]?.id ?? '');
  const [rotationOrder, setRotationOrder] = useState<string[]>(
    initial.rotationOrder.length > 0 ? initial.rotationOrder : residents.map((r) => r.id),
  );
  const [stepsText, setStepsText] = useState(initial.steps.join('\n'));
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [confirmDel, setConfirmDel] = useState(false);

  const toggleInRotation = (id: string) => {
    setRotationOrder((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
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
      dueDate,
      assigneeId: assigneeId || undefined,
      rotationOrder,
      steps,
      stepsDone: initial.stepsDone.filter((i) => i < steps.length),
      notes: notes.trim() || undefined,
    });
    playSound('eventSaved');
    haptic('tap');
    onClose();
  };

  return (
    <>
      <Modal onClose={onClose} label={isNew ? t('flatshare.newTaskTitle') : t('flatshare.editTaskTitle')}>
        <form className="modal event-editor wg-editor" onSubmit={submit}>
          <div className="event-editor-head">
            <h2 className="wg-editor-title">
              <span className="wg-editor-ico" style={{ background: `color-mix(in srgb, ${color} 18%, var(--surface-2))`, color }}>
                <FlatshareIcon icon={icon} size={22} />
              </span>
              {isNew ? t('flatshare.newTaskTitle') : t('flatshare.editTaskTitle')}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              ✕
            </button>
          </div>

          <div className="event-editor-body">
            <label className="field">
              <span>{t('flatshare.taskTitleLabel')}</span>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('flatshare.taskTitlePlaceholder')}
              />
            </label>

            <div className="field">
              <span>{t('flatshare.iconLabel')}</span>
              <div className="wg-icon-grid">
                {FLATSHARE_ICONS.map((ic) => {
                  const on = icon === ic;
                  const c = FLATSHARE_ICON_COLORS[ic];
                  return (
                    <button
                      key={ic}
                      type="button"
                      className={`wg-icon-pick ${on ? 'on' : ''}`}
                      style={{ '--ic-c': c } as CSSProperties}
                      aria-pressed={on}
                      title={t(`flatshare.icons.${ic}`)}
                      onClick={() => {
                        setIcon(ic);
                        setColor(c);
                        haptic('tap');
                      }}
                    >
                      <FlatshareIcon icon={ic} size={22} />
                      <span>{t(`flatshare.icons.${ic}`)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field">
              <span>{t('flatshare.colorLabel')}</span>
              <div className="wg-swatches">
                {SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    className={`wg-swatch ${color === sw ? 'on' : ''}`}
                    style={{ background: sw }}
                    aria-label={sw}
                    aria-pressed={color === sw}
                    onClick={() => setColor(sw)}
                  />
                ))}
              </div>
            </div>

            <div className="field-row">
              <div className="field" style={{ flex: 1 }}>
                <span>{t('flatshare.pointsLabel')}</span>
                <div className="segmented small">
                  {[1, 2, 3, 4, 5].map((p) => (
                    <button key={p} type="button" className={points === p ? 'active' : ''} onClick={() => setPoints(p)}>
                      {p} ★
                    </button>
                  ))}
                </div>
              </div>
              <label className="field" style={{ flex: 1 }}>
                <span>{t('flatshare.nextDueLabel')}</span>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </label>
            </div>

            <div className="field">
              <span>{t('flatshare.frequencyLabel')}</span>
              <div className="segmented small">
                {FLATSHARE_FREQUENCIES.map((f) => (
                  <button key={f} type="button" className={frequency === f ? 'active' : ''} onClick={() => setFrequency(f)}>
                    {t(`flatshare.freq.${f}`)}
                  </button>
                ))}
              </div>
            </div>

            {residents.length > 0 && (
              <>
                <div className="field">
                  <span>{t('flatshare.currentAssigneeLabel')}</span>
                  <div className="chip-row">
                    {residents.map((m) => {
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

                <div className="field">
                  <span>{t('flatshare.participantsLabel')}</span>
                  <div className="chip-row">
                    {residents.map((m) => {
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
              </>
            )}

            <label className="field">
              <span>{t('flatshare.stepsLabel')}</span>
              <textarea
                rows={3}
                value={stepsText}
                onChange={(e) => setStepsText(e.target.value)}
                placeholder={t('flatshare.stepsPlaceholder')}
              />
            </label>

            <label className="field">
              <span>{t('flatshare.notesLabel')}</span>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('flatshare.notesPlaceholder')} />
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
          title={t('flatshare.deleteTaskTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            onDelete(initial.id);
            playSound('shopPop');
            setConfirmDel(false);
            onClose();
          }}
          onClose={() => setConfirmDel(false)}
        >
          <p>{t('flatshare.deleteTaskConfirm', { title: title || initial.title })}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
