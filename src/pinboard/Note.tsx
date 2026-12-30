import type { Member } from '../types';
import { startOfDay } from '../lib/dates';
import { vtItem } from '../lib/transition';
import type { PinboardNote as Todo } from '../lib/pinboard';
import { AvatarStack } from '../components/Avatar';

import { dueInfo, noteHeight, noteWidth } from './layout';
import { noteStyle } from '../lib/noteStyle';
import { t } from '../i18n';

function noteAgeLabel(createdAt: number, today: Date): string | null {
  if (!Number.isFinite(createdAt) || createdAt <= 0) return null;
  const days = Math.floor((startOfDay(today).getTime() - startOfDay(new Date(createdAt)).getTime()) / 86_400_000);
  if (days <= 0) return t('common.today');
  if (days === 1) return t('common.yesterday');
  return t('meds.daysAgo', { n: days });
}

export function Note({
  todo,
  members,
  today,
  size = 1,
  completing = false,
  onToggle,
  onOpen,
  resizable,
  streak,
}: {
  todo: Todo;
  members: Member[];
  today: Date;
  size?: number;
  completing?: boolean;
  onToggle: () => void;
  onOpen?: () => void;
  resizable?: boolean;
  /** a strip of light runs once around the edge */
  streak?: boolean;
}) {
  const due = todo.done ? null : dueInfo(todo.due, today);
  const age = !due && !todo.done ? noteAgeLabel(todo.createdAt, today) : null;
  const checked = todo.done || completing;
  // long text or long German compound words -> smaller text
  const longestWord = Math.max(0, ...todo.text.split(/\s+/).map((w) => w.length));
  const len = Math.max(todo.text.length, longestWord > 15 ? 91 : longestWord > 11 ? 46 : 0);
  return (
    <div
      className={`note vt-item ${resizable && size < 0.76 ? 'compact' : ''} ${todo.done ? 'done' : ''} ${completing ? 'is-completing' : ''} ${due?.tone === 'late' ? 'late' : ''}`}
      style={{
        ...noteStyle(members),
        ...vtItem(`note-${todo.id}`),
        ...(resizable ? { width: noteWidth(size), height: noteHeight(size), fontSize: Math.max(15, Math.min(32, 18 * size)) } : {}),
      }}
    >
      <button
        type="button"
        className="note-edit"
        aria-label={t('pinboard.editNote', { text: todo.text })}
        aria-keyshortcuts={resizable ? 'ArrowUp ArrowDown ArrowLeft ArrowRight + -' : undefined}
        onClick={(event) => {
          if (!resizable || event.detail === 0) onOpen?.();
        }}
      />
      <div className="note-head">
        {members.length > 0 ? <AvatarStack members={members} size={24} /> : <span className="note-all-badge">{t('common.all')}</span>}
        <button
          className={`note-check ${checked ? 'on' : ''}`}
          disabled={completing}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-label={(checked ? t('pinboard.reopen') : t('pinboard.markDone')) + ' · ' + todo.text}
          aria-pressed={checked}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M6 12.5l4 4 8-9" />
          </svg>
        </button>
      </div>
      <p className={`note-text ${len > 90 ? 'xs' : len > 45 ? 'sm' : ''}`}>{todo.text}</p>
      {due && <span className={`note-due ${due.tone}`}>{due.label}</span>}
      {age && (
        <span className="note-due" style={{ opacity: 0.65 }}>
          {age}
        </span>
      )}
      {resizable && <span className="note-resize" aria-hidden />}
      {resizable && <span className="note-rim" aria-hidden />}
      {streak && (
        <svg className="note-streak" aria-hidden>
          <rect x="2" y="2" width={noteWidth(size) - 6} height={noteHeight(size) - 6} rx="15" pathLength="100" />
        </svg>
      )}
    </div>
  );
}
