import { useState, type CSSProperties, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import type { ModuleId } from '../components/ModuleNav';
import { t } from '../i18n';
import {
  claimFlatshareSupply,
  toggleFlatshareSupply,
  type FlatshareNote,
  type FlatshareState,
  type FlatshareSupply,
} from '../lib/flatshare';
import type { BoardView } from '../lib/flatshareNav';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
import type { CleaningDue, SharedMoney } from '../modules/dataSources';
import type { Member } from '../types';
import { AskWho, useKnownPerson } from './AskWho';
import { ShoppingButton } from './BoardManager';
import { Replies } from './Replies';

/** Everything that concerns the whole flat and has no time: what is missing, notes, and the way to other Wapps. */
export function ForAll({
  state,
  notes,
  residents,
  memberById,
  cleaning,
  finance,
  onShop,
  onOpenModule,
  onEdit,
  onDone,
  onView,
  empty,
}: {
  state: FlatshareState;
  notes: readonly FlatshareNote[];
  residents: readonly Member[];
  memberById: ReadonlyMap<string, Member>;
  cleaning: CleaningDue | null;
  finance: SharedMoney | null;
  onShop?: (item: FlatshareSupply) => void;
  onOpenModule?: (id: ModuleId) => void;
  onEdit: (note: FlatshareNote) => void;
  onDone: (id: string) => void;
  onView: (view: BoardView) => void;
  /** offered while nothing has been entered yet */
  empty?: ReactNode;
}) {
  const { isCompleting, trigger } = useCheckOff();
  const known = useKnownPerson(residents);
  const [asking, setAsking] = useState<string | null>(null);
  const low = state.supplies.filter((s) => s.status === 'low');
  const claim = (id: string, memberId: string | null) => {
    haptic('tap');
    playSound('shopPop');
    claimFlatshareSupply(id, memberId);
    setAsking(null);
  };
  const cleaningText =
    cleaning &&
    (cleaning.next.length
      ? cleaning.next.map((task) => task.title).join(', ')
      : t(cleaning.total > 0 ? 'flatshare.bridgeCleaningOk' : 'flatshare.bridgeCleaningEmpty'));
  const financeText =
    finance &&
    t(
      finance.openTransfers > 0
        ? 'flatshare.bridgeFinanceHint'
        : finance.hasEntries
          ? 'flatshare.bridgeFinanceSettled'
          : 'flatshare.bridgeFinanceEmpty',
    );

  return (
    <section className="wg-card wg-all-of-us" aria-label={t('flatshare.forAll')}>
      <h3>{t('flatshare.forAll')}</h3>
      {empty}
      {low.map((s) => {
        const by = memberById.get(s.claimedBy ?? '');
        const done = isCompleting(s.id);
        return (
          <div key={s.id} className={`wg-item${done ? ' hw-completing' : ''}`}>
            <div className="wg-item-row">
              <span className="wg-item-icon" aria-hidden>
                {s.emoji}
              </span>
              <span className="wg-item-main">
                <strong>{s.name}</strong>
                <small>{by ? t('flatshare.claimedBy', { name: by.name }) : t('flatshare.supplyLow')}</small>
              </span>
              {onShop && <ShoppingButton item={s} onShop={onShop} />}
              {by && (
                <button
                  type="button"
                  className="wg-face-btn"
                  aria-label={t('flatshare.unclaim', { name: by.name, what: s.name })}
                  title={t('flatshare.unclaim', { name: by.name, what: s.name })}
                  onClick={() => claim(s.id, null)}
                >
                  <Avatar member={by} size={30} ring={false} />
                </button>
              )}
              <CheckButton
                label={t('flatshare.gotIt', { what: s.name })}
                done={done}
                onClick={() => trigger(s.id, () => toggleFlatshareSupply(s.id, s.claimedBy ?? known))}
              />
            </div>
            {asking === s.id ? (
              <AskWho residents={residents} onPick={(id) => claim(s.id, id)} onCancel={() => setAsking(null)} />
            ) : (
              !by &&
              residents.length > 0 && (
                <div className="wg-replies">
                  <button type="button" className="wg-reply" onClick={() => (known ? claim(s.id, known) : setAsking(s.id))}>
                    {t('flatshare.bringIt')}
                  </button>
                </div>
              )
            )}
          </div>
        );
      })}
      {notes.map((note) => {
        const author = memberById.get(note.authorId ?? '');
        const done = isCompleting(note.id);
        return (
          <div
            key={note.id}
            className={`wg-item is-note${note.pinned ? ' pinned' : ''}${done ? ' hw-completing' : ''}`}
            style={{ '--c': author?.color } as CSSProperties}
          >
            <div className="wg-item-row">
              <button type="button" className="wg-item-main" aria-haspopup="dialog" onClick={() => onEdit(note)}>
                <strong className="wg-note-text">{note.text}</strong>
                <small>
                  {author && <Avatar member={author} size={20} ring={false} />}
                  {[
                    author?.name ?? t('common.all'),
                    fmt(new Date(note.createdAt), { day: 'numeric', month: 'short' }),
                    note.pinned && t('flatshare.pinned'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </button>
              <CheckButton
                label={t('flatshare.takeDown', { what: note.text })}
                done={done}
                onClick={() => trigger(note.id, () => onDone(note.id))}
              />
            </div>
            <Replies noteId={note.id} options={['mine', 'join']} answers={state.replies[note.id]} residents={residents} />
          </div>
        );
      })}
      {onOpenModule && cleaningText && (
        <BridgeRow
          title={t('nav.cleaning')}
          text={cleaningText}
          label={t('flatshare.bridgeOpenCleaning')}
          onClick={() => onOpenModule('cleaning')}
        />
      )}
      {onOpenModule && financeText && (
        <BridgeRow
          title={t('nav.finance')}
          text={financeText}
          label={t('flatshare.bridgeOpenFinance')}
          onClick={() => onOpenModule('finance')}
        />
      )}
      <div className="wg-more">
        <button type="button" className="wg-more-btn wg-more-supplies" aria-haspopup="dialog" onClick={() => onView('supplies')}>
          <strong>{t('flatshare.suppliesTitle')}</strong>
          <small>
            {low.length
              ? t('flatshare.lowCount', { n: low.length })
              : t(state.supplies.length ? 'flatshare.stockOk' : 'flatshare.emptySupplies')}
          </small>
        </button>
        <button type="button" className="wg-more-btn wg-more-rules" aria-haspopup="dialog" onClick={() => onView('rules')}>
          <strong>{t('flatshare.rulesTitle')}</strong>
          <small>{state.rules.length ? state.rules.map((r) => r.title).join(', ') : t('flatshare.emptyRules')}</small>
        </button>
      </div>
    </section>
  );
}

function CheckButton({ label, done, onClick }: { label: string; done: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`wg-check${done ? ' on' : ''}`} aria-label={label} title={label} onClick={onClick}>
      <GlyphIcon name="wappCheck" glyph="✓" />
    </button>
  );
}

function BridgeRow({ title, text, label, onClick }: { title: string; text: string; label: string; onClick: () => void }) {
  return (
    <button type="button" className="wg-bridge" aria-label={`${label}. ${text}`} onClick={onClick}>
      <span className="wg-item-main">
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <GlyphIcon name="wappRight" glyph="›" />
    </button>
  );
}
