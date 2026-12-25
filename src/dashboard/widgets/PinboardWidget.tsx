import { useMemo, useRef, useState } from 'react';
import { AvatarStack } from '../../components/Avatar';
import { softly, vtItem } from '../../lib/transition';
import { useStore } from '../../store';
import { addDays, dayKey, fmt } from '../../lib/dates';
import { noteStyle, sortOpen } from '../../pinboard/layout';
import type { PinboardNote } from '../../lib/pinboard';
import { Head, stop, useDash, useUndo, type WidgetProps } from './shared';
import { useToday } from '../../lib/clock';
import { t } from '../../i18n';

function dueLabel(due: string | undefined, now: Date): { text: string; cls: string } | null {
  if (!due) return null;
  const today = dayKey(now);
  if (due < today) return { text: t('dashboard.overdue'), cls: 'late' };
  if (due === today) return { text: t('dashboard.today'), cls: 'today' };
  if (due === dayKey(addDays(now, 1))) return { text: t('dashboard.tomorrow'), cls: '' };
  return { text: fmt(new Date(due + 'T12:00'), { day: 'numeric', month: 'numeric' }), cls: '' };
}

export function PinboardWidget({ size, widget }: WidgetProps) {
  const { pinboard, preview } = useDash();
  const today = useToday();
  const now = preview?.now ?? today;
  const { memberById, deviceMemberId } = useStore();
  const [setUndo, undoNode] = useUndo();
  const [leaving, setLeaving] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  const open = useMemo(
    () =>
      pinboard.notes
        .filter(
          (x) =>
            !x.done && x.text.trim() && (preview || !deviceMemberId || x.memberIds.length === 0 || x.memberIds.includes(deviceMemberId)),
        )
        .sort(sortOpen),
    [pinboard.notes, deviceMemberId, preview],
  );
  const dueToday = open.filter((x) => x.due && x.due <= dayKey(now)).length;

  const check = (note: PinboardNote) => {
    if (preview || pending.current.has(note.id)) return;
    pending.current.add(note.id);
    setLeaving((l) => [...l, note.id]);
    setTimeout(() => {
      softly(
        () => {
          pending.current.delete(note.id);
          if (pinboard.setDone(note.id, true)) {
            setUndo({ label: t('dashboard.todoDone', { text: note.text }), fn: () => pinboard.setDone(note.id, false) });
          }
          setLeaving((l) => l.filter((x) => x !== note.id));
        },
        { items: true },
      );
    }, 350);
  };

  if (size === 's') {
    return (
      <div className="dw-count dw-todo-count">
        <Head icon="📌" iconName="pinboard" title={t('dashboard.widgets.pinboard.title')} />
        <div className="dw-count-num">{open.length}</div>
        <div className="dw-count-label">{t('dashboard.openTasks', { n: open.length })}</div>
        {dueToday > 0 && <div className="dw-count-hint">{t('dashboard.dueCount', { n: dueToday })}</div>}
        {undoNode}
      </div>
    );
  }

  return (
    <div className={`dw-pinboard ${size}`}>
      <Head icon="📌" iconName="pinboard" title={t('dashboard.widgets.pinboard.title')} meta={open.length || undefined} />
      <div className="dw-body dw-notes">
        {open.length === 0 && <div className="dw-none">{t('dashboard.allDone')}</div>}
        {open.slice(0, size === 't' ? 3 : size === 'm' ? 2 : 4).map((todo) => {
          const ms = todo.memberIds.map((id) => memberById.get(id)!).filter(Boolean);
          const due = dueLabel(todo.due, now);
          return (
            <div
              key={todo.id}
              className={`dw-todo vt-item ${leaving.includes(todo.id) ? 'leaving' : ''}`}
              style={{ ...noteStyle(ms), ...vtItem(`dw-todo-${widget?.id}-${todo.id}`) }}
            >
              <button
                className="dw-check"
                type="button"
                aria-disabled={leaving.includes(todo.id)}
                aria-label={t('dashboard.check', { name: todo.text })}
                onClick={(e) => {
                  stop(e);
                  check(todo);
                }}
              >
                <span className="dw-check-mark">✓</span>
              </button>
              <span title={todo.text} className="dw-todo-text">
                {todo.text}
              </span>
              {due && <span className={`dw-due ${due.cls}`}>{due.text}</span>}
              {ms.length > 0 && <AvatarStack members={ms} size={20} />}
            </div>
          );
        })}
      </div>
      {undoNode}
    </div>
  );
}
