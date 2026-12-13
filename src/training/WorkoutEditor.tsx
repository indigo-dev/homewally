import { useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { CATEGORY_META, WORKOUT_CATEGORIES, type WorkoutCategory, type WorkoutPlanItem } from '../lib/training';
import { useStore } from '../store';
import { scopedMiniAppMembers, useMiniApps } from '../modules/miniAppsStore';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
const DURATION_PRESETS = [20, 30, 45, 60, 90] as const;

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
  const miniApps = useMiniApps();
  const members = scopedMiniAppMembers(miniApps, 'training', allMembers);
  const [title, setTitle] = useState(initial.title);
  const [category, setCategory] = useState<WorkoutCategory>(initial.category);
  const [weekday, setWeekday] = useState(initial.weekday);
  const [durationMin, setDurationMin] = useState(String(initial.durationMin));
  const [active, setActive] = useState(initial.active);
  const [memberId, setMemberId] = useState(initial.memberId ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [askDelete, setAskDelete] = useState(false);

  const canSave = title.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    onSave({
      ...initial,
      title: title.trim(),
      category,
      weekday,
      durationMin: Math.max(5, Math.min(300, Math.round(Number(durationMin) || 45))),
      active,
      memberId: memberId || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Modal onClose={onClose} label={isNew ? t('training.newWorkoutTitle') : t('training.editWorkoutTitle')}>
      <div className="modal event-editor trn-editor">
        <div className="event-editor-head">
          <h2>
            {CATEGORY_META[category].icon} {isNew ? t('training.newWorkoutTitle') : t('training.editWorkoutTitle')}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="event-editor-body">
          <div className="event-field">
            <span>{t('training.categoryLabel')}</span>
            <div className="trn-cat-grid">
              {WORKOUT_CATEGORIES.map((c) => {
                const on = category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    className={`trn-cat-btn ${on ? 'on' : ''}`}
                    style={{ '--cat-c': CATEGORY_META[c].color } as CSSProperties}
                    aria-pressed={on}
                    onClick={() => setCategory(c)}
                  >
                    <span aria-hidden>{CATEGORY_META[c].icon}</span>
                    <span>{t(`training.categories.${c}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="event-field">
            <span>{t('training.titleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('training.titlePlaceholder')}
              autoFocus
            />
          </label>

          <div className="event-field">
            <span>{t('training.weekdayLabel')}</span>
            <div className="trn-days-row">
              {WEEKDAYS.map((d) => (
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

          <div className="event-field">
            <span>{t('training.durationLabel')}</span>
            <div className="trn-dur-row">
              {DURATION_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`chip small ${Number(durationMin) === m ? 'on' : ''}`}
                  onClick={() => setDurationMin(String(m))}
                >
                  {m} min
                </button>
              ))}
              <input
                type="number"
                className="trn-dur-input"
                min={5}
                max={300}
                step={5}
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
              />
            </div>
          </div>

          {/* Member assignment via Avatar Pills only */}
          {members.length > 0 && (
            <div className="event-field">
              <span>{t('training.personLabel')}</span>
              <div className="trn-member-pills" role="group" aria-label={t('training.personLabel')}>
                <button
                  type="button"
                  className={`chip ${memberId === '' ? 'on' : 'off'}`}
                  aria-pressed={memberId === ''}
                  onClick={() => setMemberId('')}
                >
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
                      aria-pressed={on}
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
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('training.notesPlaceholder')} />
          </label>

          {!isNew && (
            <div className="event-field">
              <span>{t('training.statusLabel')}</span>
              <div className="trn-dur-row">
                <button type="button" className={`chip ${active ? 'on' : ''}`} aria-pressed={active} onClick={() => setActive(true)}>
                  {t('training.statusActive')}
                </button>
                <button type="button" className={`chip ${!active ? 'on' : ''}`} aria-pressed={!active} onClick={() => setActive(false)}>
                  {t('meds.pause')}
                </button>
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
          title={t('training.deleteTitle')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            setAskDelete(false);
            onDelete();
          }}
          onClose={() => setAskDelete(false)}
        >
          <p>{t('training.deleteConfirm', { name: title || initial.title })}</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}
