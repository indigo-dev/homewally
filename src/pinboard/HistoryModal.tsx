import { AvatarStack } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { fmt } from '../lib/dates';
import type { PinboardNote as Todo } from '../lib/pinboard';
import type { Member } from '../types';
import { noteStyle } from './layout';
import { t } from '../i18n';

export function HistoryModal({
  done,
  filtered,
  membersOf,
  onRestore,
  onClearAll,
  onShowAll,
  onClose,
}: {
  done: Todo[];
  filtered: boolean;
  membersOf: (item: Todo) => Member[];
  onRestore: (item: Todo) => void;
  onClearAll: () => void;
  onShowAll: () => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} label={t('pinboard.historyTitle')}>
      <div className="modal todo-history-modal">
        <div className="todo-history-head">
          <div className="todo-history-title">
            <h2>{t('pinboard.historyTitle')}</h2>
            {done.length > 0 && <span className="todo-history-count">{done.length}</span>}
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
            <GlyphIcon glyph="✕" name="wappClose" />
          </button>
        </div>

        {done.length === 0 ? (
          <div className="todo-history-empty">
            <strong>{t('pinboard.nothingDone')}</strong>
            {filtered && (
              <button type="button" className="btn" onClick={onShowAll}>
                {t('pinboard.showAll')}
              </button>
            )}
          </div>
        ) : (
          <div className="todo-history-list">
            {done.map((item) => {
              const ms = membersOf(item);
              const doneDate = item.doneAt ? fmt(new Date(item.doneAt), { day: 'numeric', month: 'short' }) : '';
              return (
                <div key={item.id} className="todo-history-item" style={noteStyle(ms)}>
                  <div className="todo-history-item-main">
                    <span className="todo-history-item-text">{item.text}</span>
                    <div className="todo-history-item-meta">
                      {ms.length > 0 ? <AvatarStack members={ms} size={22} /> : <span className="note-all-badge">{t('common.all')}</span>}
                      {doneDate && <span className="muted small">{t('pinboard.doneOn', { date: doneDate })}</span>}
                    </div>
                  </div>
                  <button type="button" className="btn todo-history-restore" onClick={() => onRestore(item)}>
                    <GlyphIcon glyph="↺" name="history" />
                    <span>{t('pinboard.restore')}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="modal-actions todo-history-actions">
          {done.length > 0 && (
            <button type="button" className="btn danger" onClick={onClearAll}>
              {t('pinboard.clear')}
            </button>
          )}
          <span className="board-spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
