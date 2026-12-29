import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { Switch } from '../settings/controls';
import { useStore } from '../store';
import { PINBOARD_CATEGORIES, type PinboardCategory, type PinboardFact } from '../lib/pinboard';
import { t } from '../i18n';

export function FactEditor({
  fact,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  fact: PinboardFact;
  isNew: boolean;
  onSave: (next: PinboardFact) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { members } = useStore();
  const [title, setTitle] = useState(fact.title);
  const [value, setValue] = useState(fact.value);
  const [note, setNote] = useState(fact.note ?? '');
  const [category, setCategory] = useState<PinboardCategory>(fact.category);
  const [memberIds, setMemberIds] = useState<string[]>(fact.memberIds);
  const [masked, setMasked] = useState(Boolean(fact.masked));
  const [askDelete, setAskDelete] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const valid = title.trim().length > 0 && value.trim().length > 0;
  const isHousehold = memberIds.length === 0;

  const toggleMember = (id: string) => setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const handleSave = () => {
    if (!valid) return;
    onSave({
      ...fact,
      category,
      title: title.trim(),
      value: value.trim(),
      note: note.trim() || undefined,
      memberIds: memberIds.filter((id) => members.some((m) => m.id === id)),
      masked: masked || undefined,
    });
  };

  if (askDelete) {
    return (
      <ConfirmDialog
        title={t('pinboard.facts.deleteTitle')}
        confirmLabel={t('common.delete')}
        onConfirm={onDelete}
        onClose={() => setAskDelete(false)}
      >
        <p>{t('pinboard.facts.deleteConfirm', { title: title.trim() || fact.title })}</p>
      </ConfirmDialog>
    );
  }

  return (
    <Modal onClose={onClose} label={isNew ? t('pinboard.facts.newTitle') : t('pinboard.facts.editTitle')}>
      <div className="modal fact-editor">
        <div className="fact-editor-head">
          <h2>{isNew ? t('pinboard.facts.newTitle') : t('pinboard.facts.editTitle')}</h2>
        </div>

        <div className="editor-scroll">
          <label className="fact-field">
            <span className="muted small">{t('pinboard.facts.titleLabel')}</span>
            <input
              ref={titleRef}
              type="text"
              className="fact-input"
              value={title}
              maxLength={120}
              placeholder={t('pinboard.facts.titlePlaceholder')}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                }
              }}
            />
          </label>

          <label className="fact-field">
            <span className="muted small">{t('pinboard.facts.valueLabel')}</span>
            <input
              type="text"
              className="fact-input fact-input-value"
              value={value}
              maxLength={200}
              placeholder={t('pinboard.facts.valuePlaceholder')}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                }
              }}
            />
          </label>

          <div className="todo-editor-section">
            <div className="muted small">{t('pinboard.facts.categoryLabel')}</div>
            <OptionGroup<PinboardCategory>
              label={t('pinboard.facts.categoryLabel')}
              value={category}
              onChange={(next) => {
                setCategory(next);
                if (isNew && next === 'codes') setMasked(true);
              }}
              options={PINBOARD_CATEGORIES.map((id) => ({
                value: id,
                label: t(`pinboard.tabs.${id}`),
              }))}
            />
          </div>

          <label className="fact-field">
            <span className="muted small">{t('pinboard.facts.noteLabel')}</span>
            <textarea
              className="fact-textarea"
              value={note}
              maxLength={400}
              rows={2}
              placeholder={t('pinboard.facts.notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {members.length > 0 && (
            <div className="todo-editor-section">
              <div className="muted small">{t('pinboard.forWhom')}</div>
              <div className="todo-editor-members">
                <button
                  type="button"
                  className={`chip ${isHousehold ? 'on' : 'off'}`}
                  aria-pressed={isHousehold}
                  onClick={() => setMemberIds([])}
                >
                  {t('common.all')}
                </button>
                {members.map((m) => {
                  const on = memberIds.includes(m.id);
                  if (askDelete) {
                    return (
                      <ConfirmDialog
                        title={t('pinboard.facts.deleteTitle')}
                        confirmLabel={t('common.delete')}
                        onConfirm={onDelete}
                        onClose={() => setAskDelete(false)}
                      >
                        <p>{t('pinboard.facts.deleteConfirm', { title: title.trim() || fact.title })}</p>
                      </ConfirmDialog>
                    );
                  }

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
                      onClick={() => toggleMember(m.id)}
                    >
                      <Avatar member={m} size={30} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="fact-mask-row">
            <div className="fact-mask-copy">
              <strong>{t('pinboard.facts.maskedLabel')}</strong>
              <span className="muted small">{t('pinboard.facts.maskedHint')}</span>
            </div>
            <Switch checked={masked} onChange={setMasked} label={t('pinboard.facts.maskedLabel')} />
          </div>
        </div>
        <div className="modal-actions todo-editor-actions">
          {!isNew && (
            <button type="button" className="btn danger" onClick={() => setAskDelete(true)}>
              {t('common.delete')}
            </button>
          )}
          <span className="board-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" onClick={handleSave} disabled={!valid}>
            {isNew ? t('pinboard.add') : t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
