import { useState } from 'react';
import { PersonPicker } from '../components/PersonPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { planDays, trainingParticipants, type WorkoutCategory, type WorkoutPlanItem } from '../lib/training';
import { useStore } from '../store';
import { useMiniApps } from '../modules/miniAppsStore';
import { CategoryPicker, DialogHead } from './TrainingDialogs';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
const DURATIONS = [5, 10, 20, 30, 45, 60] as const;
const TIMES = [1, 2, 3, 4, 5, 7] as const;

/** What someone sets out to do: on fixed days or simply a few times a week. */
export function WorkoutEditor({
  initial,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  initial: WorkoutPlanItem;
  isNew: boolean;
  onSave: (item: WorkoutPlanItem) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { members: allMembers } = useStore();
  const allowed = useMiniApps().builtInMembers?.training;
  const members = trainingParticipants(allMembers, allowed);
  const allowGeneral = !allowed?.length;
  const [title, setTitle] = useState(initial.title);
  const [category, setCategory] = useState<WorkoutCategory>(initial.category);
  const [mode, setMode] = useState<'any' | 'days'>(initial.perWeek || isNew ? 'any' : 'days');
  const [perWeek, setPerWeek] = useState(initial.perWeek ?? 2);
  const [days, setDays] = useState<number[]>(planDays(initial));
  const [duration, setDuration] = useState(String(initial.durationMin));
  const [remindAt, setRemindAt] = useState(initial.remindAt ?? '');
  const [active, setActive] = useState(initial.active);
  const [memberId, setMemberId] = useState<string | null>(initial.memberId ?? (isNew && members.length ? '' : null));
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const canSave =
    title.trim() !== '' &&
    (mode === 'any' || days.length > 0) &&
    (memberId === null ? allowGeneral : members.some((m) => m.id === memberId));

  if (askDelete && onDelete)
    return (
      <ConfirmDialog
        title={t('training.deleteTitle')}
        confirmLabel={t('common.delete')}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>{t('training.deleteConfirm', { name: title || initial.title })}</p>
      </ConfirmDialog>
    );
  return (
    <Modal onClose={onClose} label={isNew ? t('training.newWorkoutTitle') : t('training.editWorkoutTitle')}>
      <form
        className="modal event-editor trn-dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSave) return;
          onSave({
            id: initial.id,
            title: title.trim(),
            category,
            weekday: days[0] ?? initial.weekday,
            weekdays: mode === 'days' ? days : undefined,
            perWeek: mode === 'any' ? perWeek : undefined,
            remindAt: remindAt || undefined,
            durationMin: Math.max(5, Math.min(300, Math.round(Number(duration) || 10))),
            active,
            memberId: memberId || undefined,
            notes: notes.trim() || undefined,
          });
        }}
      >
        <DialogHead title={isNew ? t('training.newWorkoutTitle') : t('training.editWorkoutTitle')} onClose={onClose} />
        <div className="event-editor-body">
          <label className="event-field">
            <span>{t('training.whatLabel')}</span>
            <input
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('training.titlePlaceholder')}
              autoFocus={isNew}
            />
          </label>
          <CategoryPicker value={category} onChange={setCategory} />
          {members.length > 0 && (
            <div className="event-field">
              <span>{t('training.personLabel')}</span>
              <PersonPicker
                mode="single"
                members={members}
                label={t('training.personLabel')}
                value={memberId}
                onChange={setMemberId}
                allOption={allowGeneral ? { label: t('training.personNone') } : undefined}
              />
            </div>
          )}
          <div className="event-field">
            <span>{t('training.rhythmLabel')}</span>
            <OptionGroup<'any' | 'days'>
              label={t('training.rhythmLabel')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'any', label: t('training.rhythmAny') },
                { value: 'days', label: t('training.rhythmDays') },
              ]}
            />
            <div className="chip-row">
              {mode === 'any'
                ? TIMES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`chip ${perWeek === n ? 'on' : ''}`}
                      aria-pressed={perWeek === n}
                      onClick={() => setPerWeek(n)}
                    >
                      {n === 7 ? t('training.daily') : t('training.timesShort', { n })}
                    </button>
                  ))
                : WEEKDAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`chip ${days.includes(d) ? 'on' : ''}`}
                      aria-pressed={days.includes(d)}
                      onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
                    >
                      {t(`meds.weekdays.d${d}`)}
                    </button>
                  ))}
            </div>
          </div>
          <div className="event-field">
            <span>{t('training.durationLabel')}</span>
            <div className="chip-row">
              {DURATIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`chip ${Number(duration) === m ? 'on' : ''}`}
                  aria-pressed={Number(duration) === m}
                  onClick={() => setDuration(String(m))}
                >
                  {m}
                </button>
              ))}
              <input
                type="number"
                className="trn-num"
                aria-label={t('training.durationLabel')}
                min={5}
                max={300}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          </div>
          <div className="event-field">
            <span>{t('training.remindLabel')}</span>
            <div className="chip-row">
              <button type="button" className={`chip ${remindAt ? '' : 'on'}`} aria-pressed={!remindAt} onClick={() => setRemindAt('')}>
                {t('training.remindOff')}
              </button>
              {!remindAt ? (
                <button type="button" className="chip" aria-pressed={false} onClick={() => setRemindAt('18:00')}>
                  {t('training.remindOn')}
                </button>
              ) : (
                <input
                  type="time"
                  className="trn-num"
                  aria-label={t('training.remindLabel')}
                  value={remindAt}
                  onChange={(e) => e.target.value && setRemindAt(e.target.value)}
                />
              )}
            </div>
            {remindAt && <small className="muted">{t('training.remindHint')}</small>}
          </div>
          <label className="event-field">
            <span>{t('training.notesLabel')}</span>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('training.notesPlaceholder')} />
          </label>
          {!isNew && (
            <div className="event-field">
              <span>{t('training.statusLabel')}</span>
              <OptionGroup<'on' | 'off'>
                label={t('training.statusLabel')}
                value={active ? 'on' : 'off'}
                onChange={(v) => setActive(v === 'on')}
                options={[
                  { value: 'on', label: t('training.statusActive') },
                  { value: 'off', label: t('training.itemPaused') },
                ]}
              />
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
          <button type="submit" className="btn primary" disabled={!canSave}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
