import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { Switch } from '../settings/controls';
import { useStore } from '../store';
import { PINBOARD_CATEGORIES, type PinboardCategory, type PinboardFact } from '../lib/todos';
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

  return (
    <Modal onClose={onClose} label={isNew ? t('todos.facts.newTitle') : t('todos.facts.editTitle')}>
      <div className="modal fact-editor">
        <div className="fact-editor-head">
          <h2>{isNew ? t('todos.facts.newTitle') : t('todos.facts.editTitle')}</h2>
        </div>

        <label className="fact-field">
          <span className="muted small">{t('todos.facts.titleLabel')}</span>
          <input
            ref={titleRef}
            type="text"
            className="fact-input"
            value={title}
            maxLength={120}
            placeholder={t('todos.facts.titlePlaceholder')}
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
          <span className="muted small">{t('todos.facts.valueLabel')}</span>
          <input
            type="text"
            className="fact-input fact-input-value"
            value={value}
            maxLength={200}
            placeholder={t('todos.facts.valuePlaceholder')}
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
          <div className="muted small">{t('todos.facts.categoryLabel')}</div>
          <OptionGroup<PinboardCategory>
            label={t('todos.facts.categoryLabel')}
            value={category}
            onChange={(next) => {
              setCategory(next);
              if (isNew && next === 'codes') setMasked(true);
            }}
            options={PINBOARD_CATEGORIES.map((id) => ({
              value: id,
              label: t(`todos.tabs.${id}`),
            }))}
          />
        </div>

        <label className="fact-field">
          <span className="muted small">{t('todos.facts.noteLabel')}</span>
          <textarea
            className="fact-textarea"
            value={note}
            maxLength={400}
            rows={2}
            placeholder={t('todos.facts.notePlaceholder')}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        {members.length > 0 && (
          <div className="todo-editor-section">
            <div className="muted small">{t('todos.forWhom')}</div>
            <div className="todo-editor-members">
              <button
                type="button"
                className={`chip ${isHousehold ? 'on' : 'off'}`}
                aria-pressed={isHousehold}
                onClick={() => setMemberIds([])}
              >
                {t('todos.facts.household')}
              </button>
              {members.map((m) => {
                const on = memberIds.includes(m.id);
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
            <strong>{t('todos.facts.maskedLabel')}</strong>
            <span className="muted small">{t('todos.facts.maskedHint')}</span>
          </div>
          <Switch checked={masked} onChange={setMasked} label={t('todos.facts.maskedLabel')} />
        </div>

        <div className="modal-actions todo-editor-actions">
          {!isNew && (
            <button type="button" className="btn danger" onClick={onDelete}>
              {t('common.delete')}
            </button>
          )}
          <span className="board-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" onClick={handleSave} disabled={!valid}>
            {isNew ? t('todos.add') : t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
