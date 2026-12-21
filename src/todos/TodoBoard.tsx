import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { softly } from '../lib/transition';
import type { Member } from '../types';
import { useStore } from '../store';
import { startOfDay } from '../lib/dates';
import { newTodo, returningTodo, useTodos, type Todo, type NotePosition } from '../lib/todos';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import './todos.css';
import { useBoard } from './useBoard';
import { Canvas } from './Canvas';
import { Note } from './Note';
import { TodoEditor } from './TodoEditor';
import { useToday } from '../lib/clock';
import { t } from '../i18n';

type Tab = 'open' | 'done';

export function TodoBoard() {
  const now = useToday();
  const { members, memberById, selectedIds, deviceMemberId, showAll } = useStore();
  const { todos, upsert, remove, setDone, clearDone } = useTodos();
  const [tab, setTab] = useSessionTab<Tab>('todos', 'open');
  const [editing, setEditing] = useState<Todo | null>(null);
  const [confirmClear, setConfirmClear] = useState<{ ids: Set<string>; name: string; shared: boolean } | null>(null);
  const [reveal, setReveal] = useState<{ id: string }>();
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const today = startOfDay(now);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const membersOf = (item: Todo) => item.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => !!m);
  const visible = useMemo(
    () => todos.filter((item) => !selectedIds.size || item.memberIds.some((id) => selectedIds.has(id))),
    [todos, selectedIds],
  );
  const openVisible = useMemo(() => visible.filter((item) => !item.done), [visible]);
  const done = useMemo(() => visible.filter((item) => item.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)), [visible]);
  const { ref, width, scope, positions, save, tidy } = useBoard(openVisible, selectedIds, tab === 'open');
  const notify = (text: string, undo: () => void) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), 5200);
  };
  const showNote = (item: Todo) => {
    if (selectedIds.size && !item.memberIds.some((id) => selectedIds.has(id))) showAll();
    setTab('open');
    setReveal({ id: item.id });
  };
  const handleToggle = (item: Todo) => {
    haptic('tap');
    softly(
      () => {
        if (!setDone(item.id, !item.done)) return;
        if (item.done) showNote(item);
        notify(t(item.done ? 'todos.reopenToast' : 'todos.doneToast', { text: item.text }), () => {
          if (setDone(item.id, item.done) && !item.done) showNote(item);
        });
      },
      { items: true },
    );
  };
  const saveNote = (item: Todo, position?: NotePosition) => {
    const original = todos.find((x) => x.id === item.id);
    upsert(original ? { ...original, text: item.text, memberIds: item.memberIds, due: item.due } : item);
    if (position && original && !item.done) save({ [item.id]: position });
    setEditing(null);
    if (!item.done) showNote(item);
  };

  const startNew = () => {
    const pre = selectedIds.size > 0 ? [...selectedIds] : deviceMemberId ? [deviceMemberId] : members.length === 1 ? [members[0].id] : [];
    setEditing(newTodo(pre));
  };

  const tabOptions: ViewTabOption<Tab>[] = [
    { id: 'open', label: t('todos.open', { n: openVisible.length }) },
    { id: 'done', label: t('todos.done', { n: done.length }) },
  ];

  const secondaryAction =
    tab === 'open' && openVisible.length > 1 ? (
      <button
        type="button"
        className="btn todo-secondary-btn"
        title={t('todos.tidyHint')}
        onClick={() =>
          softly(
            () => {
              tidy();
              setReveal(undefined);
              notify(t('todos.tidied'), () => save(positions));
            },
            { items: true },
          )
        }
      >
        {t('todos.tidy')}
      </button>
    ) : tab === 'done' && done.length > 0 ? (
      <button
        type="button"
        className="btn danger todo-secondary-btn"
        onClick={() =>
          setConfirmClear({
            ids: new Set(done.map((x) => x.id)),
            name: selectedIds.size ? [...selectedIds].map((id) => memberById.get(id)?.name).join(', ') : t('common.all'),
            shared: done.some((x) => x.memberIds.length > 1),
          })
        }
      >
        {t('todos.clear')}
      </button>
    ) : null;

  return (
    <>
      <WappToolbar
        tabs={tabOptions}
        value={tab}
        ariaLabel={t('titles.todos')}
        onChange={(next) => softly(() => setTab(next), { dir: next === 'done' ? 1 : -1, axis: 'x' })}
        secondary={secondaryAction}
        primary={{
          label: t('todos.newNote'),
          ariaLabel: t('todos.newTitle'),
          icon: 'wappPlus',
          onClick: startNew,
          disabled: members.length === 0,
        }}
      />
      {toast && (
        <OverlayToast
          tone="ok"
          action={
            <button
              type="button"
              className="link todo-undo"
              onClick={() => {
                window.clearTimeout(toastTimer.current);
                softly(toast.undo, { items: true });
                setToast(null);
              }}
            >
              {t('dashboard.undo')}
            </button>
          }
        >
          {toast.text}
        </OverlayToast>
      )}
      <main ref={ref} className="view todo-view" data-vt-section>
        {members.length === 0 ? (
          <div className="todo-empty">
            <div className="todo-empty-card">
              <span className="todo-empty-orb" aria-hidden>
                📌
              </span>
              <strong>{t('titles.todos')}</strong>
              <span className="muted">{t('todos.noFamily')}</span>
            </div>
          </div>
        ) : tab === 'open' ? (
          width > 0 && (
            <Canvas
              key={scope}
              positions={positions}
              width={width}
              reveal={reveal}
              visible={openVisible}
              membersOf={membersOf}
              today={today}
              filtered={selectedIds.size > 0}
              onShowAll={showAll}
              onOpen={(item) => setEditing(todos.find((x) => x.id === item.id) ?? null)}
              onToggle={handleToggle}
              patchMany={save}
            />
          )
        ) : done.length === 0 ? (
          <div className="todo-empty">
            <div className="todo-empty-card">
              <span className="todo-empty-orb" aria-hidden>
                ✓
              </span>
              <strong>{t('todos.nothingDone')}</strong>
              {selectedIds.size > 0 && (
                <button type="button" className="btn" onClick={showAll}>
                  {t('todos.showAll')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="todo-done-grid">
            {done.map((x) => (
              <Note
                key={x.id}
                todo={x}
                members={membersOf(x)}
                today={today}
                onToggle={() => handleToggle(x)}
                onOpen={() => setEditing(x)}
              />
            ))}
          </div>
        )}
      </main>
      {editing && (
        <TodoEditor
          todo={editing}
          isNew={!todos.some((x) => x.id === editing.id)}
          today={today}
          position={positions[editing.id]}
          width={width}
          onSave={saveNote}
          onDelete={() => {
            softly(
              () => {
                remove(editing.id);
                setEditing(null);
                notify(t('todos.deleted', { text: editing.text }), () => {
                  upsert(returningTodo(editing));
                  if (!editing.done) showNote(editing);
                });
              },
              { items: true },
            );
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {confirmClear && (
        <ConfirmDialog
          title={t('todos.clear')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            softly(() => clearDone(confirmClear.ids), { items: true });
            setConfirmClear(null);
          }}
          onClose={() => setConfirmClear(null)}
        >
          <p>{t('todos.confirmClear', { name: confirmClear.name, n: confirmClear.ids.size })}</p>
          {confirmClear.shared && <p>{t('todos.sharedClear')}</p>}
        </ConfirmDialog>
      )}
    </>
  );
}
