import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { softly } from '../lib/transition';
import type { Member } from '../types';
import { useStore } from '../store';
import { startOfDay } from '../lib/dates';
import { newTodo, useTodos, type Todo } from '../lib/todos';
import { haptic } from '../lib/haptics';
import { useSessionTab } from '../lib/hooks';
import './todos.css';
import { Canvas } from './Canvas';
import { Note } from './Note';
import { TodoEditor } from './TodoEditor';
import { useToday } from '../lib/clock';
import { t } from '../i18n';

type Tab = 'open' | 'done';

export function TodoBoard() {
  const now = useToday();
  const { members, memberById, selectedIds, deviceMemberId, showAll } = useStore();
  const { todos, upsert, remove, toggleDone, clearDone, patchMany } = useTodos();
  const [tab, setTab] = useSessionTab<Tab>('todos', 'open');
  const [editing, setEditing] = useState<Todo | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState<{ id: string; text: string; wasDone: boolean } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const today = startOfDay(now);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const membersOf = (item: Todo) => item.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => !!m);
  const visibleFor = (item: Todo) => selectedIds.size === 0 || item.memberIds.some((id) => selectedIds.has(id));

  const open = useMemo(() => todos.filter((x) => !x.done), [todos]);
  const done = useMemo(
    () => todos.filter((x) => x.done && visibleFor(x)).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todos, selectedIds],
  );
  const openVisible = open.filter(visibleFor);

  const handleToggle = (item: Todo) => {
    haptic('tap');
    softly(() => toggleDone(item.id), { items: true });
    window.clearTimeout(toastTimer.current);
    setToast({ id: item.id, text: item.text, wasDone: item.done });
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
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
          softly(() => patchMany(Object.fromEntries(open.map((x) => [x.id, { x: undefined, y: undefined }]))), { items: true })
        }
      >
        {t('todos.tidy')}
      </button>
    ) : tab === 'done' && done.length > 0 ? (
      <button type="button" className="btn danger todo-secondary-btn" onClick={() => setConfirmClear(true)}>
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
        <OverlayToast tone="ok">
          <span>{t(toast.wasDone ? 'todos.reopenToast' : 'todos.doneToast', { text: toast.text })}</span>
          <button
            type="button"
            className="link"
            onClick={() => {
              window.clearTimeout(toastTimer.current);
              softly(() => toggleDone(toast.id), { items: true });
              setToast(null);
            }}
          >
            {t('dashboard.undo')}
          </button>
        </OverlayToast>
      )}
      <main className="view todo-view" data-vt-section>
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
          <Canvas
            all={open}
            visible={openVisible}
            membersOf={membersOf}
            today={today}
            filtered={selectedIds.size > 0}
            onShowAll={showAll}
            onOpen={setEditing}
            onToggle={handleToggle}
            patchMany={patchMany}
          />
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
          onSave={(x) => {
            upsert(x);
            setEditing(null);
          }}
          onDelete={() => {
            softly(() => remove(editing.id), { items: true });
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {confirmClear && (
        <ConfirmDialog
          title={t('todos.clear')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            softly(clearDone, { items: true });
            setConfirmClear(false);
          }}
          onClose={() => setConfirmClear(false)}
        >
          <p>{t('todos.confirmClear')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
