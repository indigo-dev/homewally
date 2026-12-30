import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { addDays } from '../lib/dates';
import { dayKey, type PinboardNote as Todo, type NotePosition } from '../lib/pinboard';
import { Avatar } from '../components/Avatar';

import { adjustPosition } from './layout';
import { noteStyle } from '../lib/noteStyle';
import { Modal } from '../components/Modal';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';

type DueChoice = 'none' | 'today' | 'tomorrow' | 'date';

export function PinboardNoteEditor({
  todo,
  isNew,
  today,
  onSave,
  position,
  width,
  onDelete,
  onClose,
}: {
  todo: Todo;
  isNew: boolean;
  today: Date;
  position?: NotePosition;
  width: number;
  onSave: (t: Todo, position?: NotePosition) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { members } = useStore();
  const [move, setMove] = useState<{ base: NotePosition; next: NotePosition }>();
  const draft = move?.base === position ? move?.next : undefined;
  const [text, setText] = useState(todo.text);
  const [memberIds, setMemberIds] = useState(todo.memberIds);
  const [due, setDue] = useState(todo.due ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);

  const todayKey = dayKey(today);
  const tomorrowKey = dayKey(addDays(today, 1));
  const choice: DueChoice = !due ? 'none' : due === todayKey ? 'today' : due === tomorrowKey ? 'tomorrow' : 'date';
  const isAll = memberIds.length === 0;
  const valid = text.trim().length > 0;
  const toggle = (id: string) => setMemberIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const save = () =>
    valid &&
    onSave(
      {
        ...todo,
        text: text.trim(),
        memberIds: memberIds.filter((id) => members.some((m) => m.id === id)),
        due: due || undefined,
      },
      draft,
    );
  const preview = members.filter((m) => memberIds.includes(m.id));

  return (
    <Modal onClose={onClose} label={isNew ? t('pinboard.newTitle') : t('pinboard.editTitle')}>
      <div className="modal todo-editor">
        <div className="editor-scroll">
          <div className="todo-editor-paper" style={noteStyle(preview)}>
            <textarea
              ref={ref}
              value={text}
              maxLength={200}
              rows={3}
              placeholder={t('pinboard.placeholder')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  save();
                }
              }}
            />
          </div>
          {members.length > 0 && (
            <div className="todo-editor-section">
              <div className="muted small">{t('pinboard.forWhom')}</div>
              <div className="todo-editor-members">
                <button type="button" className={`chip ${isAll ? 'on' : 'off'}`} aria-pressed={isAll} onClick={() => setMemberIds([])}>
                  {t('common.all')}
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
                      onClick={() => toggle(m.id)}
                    >
                      <Avatar member={m} size={30} ring={false} />
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="todo-editor-section">
            <div className="muted small">{t('pinboard.byWhen')}</div>
            <div className="todo-editor-due">
              <OptionGroup<'none' | 'today' | 'tomorrow' | 'date'>
                label={t('pinboard.byWhen')}
                value={choice}
                onChange={(id) => {
                  if (id === 'date') return;
                  setDue(id === 'none' ? '' : id === 'today' ? todayKey : tomorrowKey);
                }}
                options={[
                  { value: 'none', label: t('pinboard.noDue') },
                  { value: 'today', label: t('common.today') },
                  { value: 'tomorrow', label: t('common.tomorrow') },
                ]}
              />
              <input
                type="date"
                className={`todo-date ${choice === 'date' ? 'active' : ''}`}
                value={due}
                onChange={(e) => setDue(e.target.value)}
                aria-label={t('pinboard.date')}
              />
            </div>
          </div>
          {position && (
            <details className="todo-position">
              <summary>{t('pinboard.position')}</summary>
              <div>
                {(
                  [
                    ['ArrowLeft', '←', 'left'],
                    ['ArrowUp', '↑', 'up'],
                    ['ArrowDown', '↓', 'down'],
                    ['ArrowRight', '→', 'right'],
                    ['-', '−', 'smaller'],
                    ['+', '+', 'larger'],
                  ] as const
                ).map(([key, glyph, label]) => (
                  <button
                    type="button"
                    className="icon-btn"
                    key={key}
                    aria-label={t(`pinboard.${label}`)}
                    title={t(`pinboard.${label}`)}
                    onClick={() => {
                      const next = adjustPosition(draft ?? position, key, width);
                      if (next) setMove({ base: position, next });
                    }}
                  >
                    {glyph}
                  </button>
                ))}
              </div>
              <output>
                {t('pinboard.placement', {
                  x: (draft ?? position).x,
                  y: (draft ?? position).y,
                  n: Math.round((draft ?? position).size * 100),
                })}
              </output>
            </details>
          )}
        </div>
        <div className="modal-actions todo-editor-actions">
          {!isNew && (
            <button className="btn danger" onClick={onDelete}>
              {t('common.delete')}
            </button>
          )}
          <span className="board-spacer" />
          <button className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" onClick={save} disabled={!valid}>
            {isNew ? t('pinboard.add') : t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
