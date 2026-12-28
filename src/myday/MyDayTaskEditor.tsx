import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { addDays, dayKey } from '../lib/dates';
import { personSegmentColors } from '../lib/colors';
import { DAY_TIME_BUCKETS, type DayTimeBucket } from '../modules/dayProviders';
import { MYDAY_RECURRENCES, type MyDayRecurrence, type MyDayTask } from '../lib/myday';
import { useStore } from '../store';
import { t } from '../i18n';

type DueChoice = 'none' | 'today' | 'tomorrow' | 'date';

export function MyDayTaskEditor({
  task,
  isNew,
  today,
  onSave,
  onDelete,
  onClose,
}: {
  task: MyDayTask;
  isNew: boolean;
  today: Date;
  onSave: (task: MyDayTask) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members, paint } = useStore();
  const [text, setText] = useState(task.text);
  const [note, setNote] = useState(task.note ?? '');
  const [memberIds, setMemberIds] = useState<string[]>(task.memberIds);
  const [due, setDue] = useState(task.due ?? '');
  const [recurrence, setRecurrence] = useState<MyDayRecurrence>(task.recurrence ?? 'none');
  const [bucket, setBucket] = useState<DayTimeBucket>(task.bucket);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const todayYmd = dayKey(today);
  const tomorrowYmd = dayKey(addDays(today, 1));
  const dueChoice: DueChoice = !due ? 'none' : due === todayYmd ? 'today' : due === tomorrowYmd ? 'tomorrow' : 'date';
  const valid = text.trim().length > 0;

  const toggleMember = (id: string) => {
    setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const handleSave = () => {
    if (!valid) return;
    const rec = recurrence === 'none' ? undefined : recurrence;
    onSave({
      ...task,
      text: text.trim(),
      note: note.trim() || undefined,
      memberIds,
      recurrence: rec,
      due: rec ? undefined : due || undefined,
      bucket,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('myday.editor.newTitle') : t('myday.editor.editTitle')}>
      <div className="modal myday-editor">
        <div className="myday-modal-head">
          <h2>{isNew ? t('myday.editor.newTitle') : t('myday.editor.editTitle')}</h2>
        </div>
        <div className="myday-modal-body">
          <div className="myday-field">
            <label htmlFor="myday-task-text" className="muted small">
              {t('myday.editor.taskLabel')}
            </label>
            <input
              id="myday-task-text"
              ref={inputRef}
              type="text"
              maxLength={160}
              value={text}
              placeholder={t('myday.editor.taskPlaceholder')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                }
              }}
            />
          </div>

          <div className="myday-field">
            <label htmlFor="myday-task-note" className="muted small">
              {t('myday.editor.noteLabel')}
            </label>
            <textarea
              id="myday-task-note"
              rows={2}
              maxLength={280}
              value={note}
              placeholder={t('myday.editor.notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="myday-field">
            <div className="muted small">{t('myday.editor.repeatLabel')}</div>
            <OptionGroup<MyDayRecurrence>
              label={t('myday.editor.repeatLabel')}
              value={recurrence}
              onChange={setRecurrence}
              options={MYDAY_RECURRENCES.map((r) => ({ value: r, label: t(`myday.recurrences.${r}`) }))}
            />
          </div>

          {recurrence === 'none' && (
            <div className="myday-field">
              <div className="muted small">{t('myday.editor.when')}</div>
              <div className="myday-due-row">
                <OptionGroup<DueChoice>
                  label={t('myday.editor.when')}
                  value={dueChoice}
                  onChange={(id) => {
                    if (id === 'date') return;
                    setDue(id === 'none' ? '' : id === 'today' ? todayYmd : tomorrowYmd);
                  }}
                  options={[
                    { value: 'today', label: t('common.today') },
                    { value: 'tomorrow', label: t('common.tomorrow') },
                    { value: 'none', label: t('myday.editor.noDue') },
                  ]}
                />
                <input
                  type="date"
                  className={`myday-date-input ${dueChoice === 'date' ? 'active' : ''}`}
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                  aria-label={t('myday.editor.pickDate')}
                />
              </div>
            </div>
          )}

          <div className="myday-field">
            <div className="muted small">{t('myday.editor.timeOfDay')}</div>
            <OptionGroup<DayTimeBucket>
              className="myday-bucket-seg"
              label={t('myday.editor.timeOfDay')}
              value={bucket}
              onChange={setBucket}
              options={DAY_TIME_BUCKETS.map((b) => ({ value: b, label: t(`myday.buckets.${b}`) }))}
            />
          </div>

          {members.length > 0 && (
            <div className="myday-field">
              <div className="muted small">{t('myday.editor.forWhom')}</div>
              <div className="myday-member-pills">
                <button
                  type="button"
                  className={`chip ${memberIds.length === 0 ? 'on' : 'off'}`}
                  aria-pressed={memberIds.length === 0}
                  onClick={() => setMemberIds([])}
                >
                  {t('myday.editor.everyone')}
                </button>
                {members.map((m) => {
                  const on = memberIds.includes(m.id);
                  const seg = on ? personSegmentColors(paint(m.color)) : undefined;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip ${on ? 'on' : 'off'}`}
                      style={seg ? { background: seg.bg, color: seg.fg, borderColor: seg.bg } : undefined}
                      aria-pressed={on}
                      onClick={() => toggleMember(m.id)}
                    >
                      <Avatar member={m} size={26} ring={false} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="modal-actions myday-modal-actions">
          {!isNew && onDelete && (
            <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <span className="myday-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" disabled={!valid} onClick={handleSave}>
            {isNew ? t('common.add') : t('common.save')}
          </button>
        </div>
      </div>

      {confirmDelete && onDelete && (
        <ConfirmDialog
          title={t('myday.editor.deleteTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setConfirmDelete(false);
            onDelete();
          }}
          onClose={() => setConfirmDelete(false)}
        >
          <p>{t('myday.editor.deleteConfirm', { title: task.text })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
