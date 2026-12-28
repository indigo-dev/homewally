import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon, Icon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import type { ModuleId } from '../components/ModuleNav';
import { OverlayToast } from '../components/OverlayToast';
import { PersonPicker } from '../components/PersonPicker';
import { t, useLanguage } from '../i18n';
import { useToday } from '../lib/clock';
import { cleaningStore, computeCleaningMetrics, daysUntilDue } from '../lib/cleaning';
import { fmt } from '../lib/dates';
import { financeStore, groupLedgers } from '../lib/finance';
import {
  FLATSHARE_PRESENCES,
  PRESENCE_EMOJI,
  boardNotes,
  deleteBoardItem,
  flatshareResidents,
  flatshareShoppingItemId,
  initialNoteAuthor,
  seedFlatshareStarter,
  setMemberPresence,
  upsertFlatshareNote,
  useFlatshare,
  type FlatshareNote,
  type FlatshareSupply,
  type FlatshareState,
} from '../lib/flatshare';
import { noteStyle } from '../pinboard/layout';
import { onFlatshareViewRequest, type BoardView } from '../lib/flatshareNav';
import { haptic } from '../lib/haptics';
import { useSessionScroll } from '../lib/hooks';
import { usePersisted } from '../lib/persisted';
import { playSound } from '../lib/sounds';
import { isBuiltInMiniAppEnabled, useMiniApps } from '../modules/miniAppsStore';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import type { Member } from '../types';
import { BoardManager, ShoppingButton } from './BoardManager';
import './flatshare.css';

type Panel = { kind: 'note'; note?: FlatshareNote } | { kind: 'presence'; member: Member } | { kind: BoardView };
type Notice = { text: string; undo?: () => void };

export function FlatshareModule({ onSettings, onOpenModule }: { onSettings: () => void; onOpenModule?: (id: ModuleId) => void }) {
  const lang = useLanguage();
  const { members, memberById, settings } = useStore();
  const miniApps = useMiniApps();
  const allowed = miniApps.builtInMembers?.flatshare;
  const residents = useMemo(() => flatshareResidents(members, allowed), [members, allowed]);
  const hasShopping = useHasShoppingSink(true);
  const cleaningEnabled = Boolean(onOpenModule && isBuiltInMiniAppEnabled('cleaning', miniApps, settings.schoolEnabled, true));
  const financeEnabled = Boolean(onOpenModule && isBuiltInMiniAppEnabled('finance', miniApps, settings.schoolEnabled, true));
  const today = useToday();
  const cleaningState = usePersisted(cleaningStore);
  const financeState = usePersisted(financeStore);
  const cleaningBridge = useMemo(() => {
    if (!cleaningEnabled) return null;
    const active = cleaningState.tasks.filter((task) => task.active);
    const metrics = computeCleaningMetrics(
      active,
      residents.map((r) => r.id),
      today,
    );
    const dueTasks = active
      .filter((task) => daysUntilDue(task.dueDate, today) <= 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 2);
    return { dueCount: metrics.overdueCount + metrics.dueTodayCount, total: metrics.total, dueTasks };
  }, [cleaningEnabled, cleaningState.tasks, residents, today]);
  const financeBridge = useMemo(() => {
    if (!financeEnabled) return null;
    const ledgers = groupLedgers(financeState);
    const openTransfers = ledgers.reduce((sum, l) => sum + l.transfers.length, 0);
    return { openTransfers, hasEntries: financeState.expenses.length > 0 };
  }, [financeEnabled, financeState]);
  const { state, toggleNotePin } = useFlatshare();
  const notes = useMemo(() => boardNotes(state.notes), [state.notes]);
  const low = useMemo(() => state.supplies.filter((s) => s.status === 'low'), [state.supplies]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const scrollRef = useSessionScroll<HTMLDivElement>('flatshare:scroll');
  useEffect(() => onFlatshareViewRequest((kind) => setPanel((current) => current ?? { kind })), []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 7000 : 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const remove = (kind: 'notes' | 'rules' | 'supplies', id: string) => {
    const undo = deleteBoardItem(kind, id);
    if (!undo) return;
    haptic('tap');
    playSound('shopPop');
    setNotice({ text: t(`flatshare.deleted.${kind}`), undo });
  };
  const shop = hasShopping
    ? (s: FlatshareSupply) => {
        if (!addToShoppingSink(flatshareShoppingItemId(s.id), 1)) return;
        playSound('shopPop');
        haptic('tap');
        setNotice({ text: t('flatshare.addedToShopping', { name: s.name }) });
      }
    : undefined;
  const close = () => setPanel(null);
  const addNoteLabel = t('flatshare.addNoteBtn').replace(/^\+\s*/, '');
  return (
    <>
      <ModuleHeader
        title={t('titles.flatshare')}
        onSettings={onSettings}
        actions={
          <button
            type="button"
            className="btn primary wapp-primary-btn"
            aria-label={addNoteLabel}
            onClick={() => {
              haptic('tap');
              setPanel({ kind: 'note' });
            }}
          >
            <Icon name="wappPlus" className="wapp-primary-icon" />
            <span className="wapp-primary-label">{addNoteLabel}</span>
          </button>
        }
      />
      <div className="wg-mod">
        <div className="wg-scroll" ref={scrollRef}>
          <div className="wg-section">
            {residents.length > 0 && (
              <section
                className={`wg-card wg-presence-hub ${residents.length > 3 ? 'many' : ''}`}
                aria-label={t('flatshare.presenceTitle')}
              >
                {residents.map((m) => {
                  const current = state.presence[m.id];
                  return (
                    <button
                      type="button"
                      key={m.id}
                      className="wg-presence-card"
                      aria-haspopup="dialog"
                      onClick={() => setPanel({ kind: 'presence', member: m })}
                    >
                      <Avatar member={m} size={36} ring={false} />
                      <strong>{m.name}</strong>
                      <span className="wg-presence-cur">
                        {current ? (
                          <>
                            <span aria-hidden>{PRESENCE_EMOJI[current]}</span> {t(`flatshare.presence.${current}`)}
                          </>
                        ) : (
                          t('flatshare.noStatus')
                        )}
                      </span>
                      <GlyphIcon name="wappDown" glyph="⌄" />
                    </button>
                  );
                })}
              </section>
            )}
            <section className="wg-pinboard" aria-label={t('flatshare.pinboardTitle')}>
              {notes.length === 0 && (
                <div className="wg-card wg-empty">
                  <strong>{t('flatshare.pinboardTitle')}</strong>
                  <span className="muted">{t('flatshare.pinboardEmpty')}</span>
                  {!state.supplies.length && !state.rules.length && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        seedFlatshareStarter(
                          residents.map((m) => m.id),
                          lang,
                        );
                        playSound('eventSaved');
                        haptic('match');
                      }}
                    >
                      {t('flatshare.seedStarterBtn')}
                    </button>
                  )}
                </div>
              )}
              {notes.map((note) => {
                const author = note.authorId ? memberById.get(note.authorId) : undefined;
                return (
                  <article key={note.id} className={`wg-postit ${note.pinned ? 'pinned' : ''}`} style={noteStyle(author ? [author] : [])}>
                    <button
                      type="button"
                      className="wg-postit-body"
                      aria-haspopup="dialog"
                      onClick={() => setPanel({ kind: 'note', note })}
                    >
                      <span className="wg-note-text">{note.text}</span>
                      <span className="wg-postit-author">
                        {author && <Avatar member={author} size={22} ring={false} />}
                        <span>{author?.name ?? t('common.all')}</span>
                        <span className="wg-postit-date">{fmt(new Date(note.createdAt), { day: 'numeric', month: 'short' })}</span>
                      </span>
                    </button>
                    <button
                      className="wg-postit-pin"
                      type="button"
                      aria-label={t('flatshare.notePinLabel') + ' · ' + note.text}
                      aria-pressed={!!note.pinned}
                      onClick={() => {
                        toggleNotePin(note.id);
                        haptic('tap');
                      }}
                    >
                      📌
                    </button>
                  </article>
                );
              })}
            </section>
            <aside className="wg-extras">
              <section className="wg-card wg-stock">
                <h3>
                  {t('flatshare.suppliesTitle')}
                  {low.length > 0 && <small>{t('flatshare.lowCount', { n: low.length })}</small>}
                </h3>
                {!low.length && <span className="muted">{t(state.supplies.length ? 'flatshare.stockOk' : 'flatshare.emptySupplies')}</span>}
                {low.slice(0, 3).map((s) => (
                  <div className="wg-extra-row" key={s.id}>
                    <span aria-hidden>{s.emoji}</span>
                    <strong>{s.name}</strong>
                    {shop && <ShoppingButton item={s} onShop={shop} />}
                  </div>
                ))}
                <button type="button" className="wg-all" aria-haspopup="dialog" onClick={() => setPanel({ kind: 'supplies' })}>
                  {t('flatshare.allSupplies')}
                  <GlyphIcon name="wappRight" glyph="›" />
                </button>
              </section>
              <section className="wg-card wg-rules">
                <h3>{t('flatshare.rulesTitle')}</h3>
                {!state.rules.length && <span className="muted">{t('flatshare.emptyRules')}</span>}
                {state.rules.slice(0, 2).map((r) => (
                  <div className="wg-extra-row" key={r.id}>
                    <span aria-hidden>{r.emoji}</span>
                    <strong>{r.title}</strong>
                  </div>
                ))}
                <button type="button" className="wg-all" aria-haspopup="dialog" onClick={() => setPanel({ kind: 'rules' })}>
                  {t('flatshare.allRules')}
                  <GlyphIcon name="wappRight" glyph="›" />
                </button>
              </section>
              {cleaningBridge && onOpenModule && (
                <section className="wg-card wg-bridge">
                  <h3>
                    {t('nav.cleaning')}
                    {cleaningBridge.dueCount > 0 && <small>{t('flatshare.bridgeCleaningDue', { n: cleaningBridge.dueCount })}</small>}
                  </h3>
                  {cleaningBridge.dueTasks.length > 0 ? (
                    cleaningBridge.dueTasks.map((task) => (
                      <div className="wg-extra-row" key={task.id}>
                        <span aria-hidden>🧹</span>
                        <strong>{task.title}</strong>
                      </div>
                    ))
                  ) : (
                    <span className="muted">
                      {t(cleaningBridge.total > 0 ? 'flatshare.bridgeCleaningOk' : 'flatshare.bridgeCleaningEmpty')}
                    </span>
                  )}
                  <button type="button" className="wg-all" onClick={() => onOpenModule('cleaning')}>
                    {t('flatshare.bridgeOpenCleaning')}
                    <GlyphIcon name="wappRight" glyph="›" />
                  </button>
                </section>
              )}
              {financeBridge && onOpenModule && (
                <section className="wg-card wg-bridge">
                  <h3>
                    {t('nav.finance')}
                    {financeBridge.openTransfers > 0 && (
                      <small>{t('flatshare.bridgeFinanceOpen', { n: financeBridge.openTransfers })}</small>
                    )}
                  </h3>
                  <span className="muted">
                    {financeBridge.openTransfers > 0
                      ? t('flatshare.bridgeFinanceHint')
                      : t(financeBridge.hasEntries ? 'flatshare.bridgeFinanceSettled' : 'flatshare.bridgeFinanceEmpty')}
                  </span>
                  <button type="button" className="wg-all" onClick={() => onOpenModule('finance')}>
                    {t('flatshare.bridgeOpenFinance')}
                    <GlyphIcon name="wappRight" glyph="›" />
                  </button>
                </section>
              )}
            </aside>
          </div>
        </div>
        {panel && (panel.kind === 'supplies' || panel.kind === 'rules') && (
          <BoardManager kind={panel.kind} state={state} onClose={close} onShop={shop} onDelete={remove} onDialog={setDialog} />
        )}
        {panel?.kind === 'presence' && (
          <Modal label={panel.member.name} onClose={close}>
            <Presence member={panel.member} state={state} onClose={close} />
          </Modal>
        )}
        {panel?.kind === 'note' && (
          <Modal onClose={close} label={t(panel.note ? 'flatshare.editNoteTitle' : 'flatshare.newNoteTitle')}>
            <NoteEditor initial={panel.note} residents={residents} onClose={close} onDelete={(id) => remove('notes', id)} />
          </Modal>
        )}
        {notice && (
          <OverlayToast
            portalTarget={dialog}
            onClose={() => setNotice(null)}
            action={
              notice.undo && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    notice.undo?.();
                    haptic('tap');
                    setNotice(null);
                  }}
                >
                  {t('common.undo')}
                </button>
              )
            }
          >
            {notice.text}
          </OverlayToast>
        )}
      </div>
    </>
  );
}

function Presence({ member, state, onClose }: { member: Member; state: FlatshareState; onClose: () => void }) {
  const close = useModalClose(onClose);

  return (
    <div className="modal wg-dialog wg-status">
      <header>
        <Avatar member={member} size={36} ring={false} />
        <h2>{member.name}</h2>
        <button className="icon-btn" type="button" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </header>
      <div className="wg-dialog-body">
        {[...FLATSHARE_PRESENCES, null].map((st) => {
          const active = (state.presence[member.id] ?? null) === st;
          return (
            <button
              type="button"
              key={st ?? 'none'}
              className="wg-pres-btn"
              aria-pressed={active}
              onClick={() => {
                setMemberPresence(member.id, st);
                haptic('tap');
                close();
              }}
            >
              <span aria-hidden>{st ? PRESENCE_EMOJI[st] : '–'}</span>
              {st ? t(`flatshare.presence.${st}`) : t('flatshare.noStatus')}
              {active && <GlyphIcon name="wappCheck" glyph="✓" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NoteEditor({
  initial,
  residents,
  onClose,
  onDelete,
}: {
  initial?: FlatshareNote;
  residents: Member[];
  onClose: () => void;
  onDelete: (id: string) => void;
}) {
  const close = useModalClose(onClose);
  const { deviceMemberId } = useStore();

  const [authorId, setAuthorId] = useState(() => initialNoteAuthor(initial, deviceMemberId, residents));
  const [text, setText] = useState(initial?.text ?? '');
  const [pinned, setPinned] = useState(!!initial?.pinned);
  return (
    <div className="modal event-editor wg-editor">
      <div className="event-editor-head">
        <h2>{t(initial ? 'flatshare.editNoteTitle' : 'flatshare.newNoteTitle')}</h2>
        <button type="button" className="icon-btn" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </div>
      <div className="event-editor-body">
        <label className="event-field">
          <span>{t('flatshare.noteTextLabel')}</span>
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('flatshare.noteTextPlaceholder')}
            autoFocus={!initial}
          />
        </label>
        {residents.length > 0 && (
          <div className="event-field">
            <span>{t('flatshare.noteAuthorLabel')}</span>
            <PersonPicker
              mode="single"
              label={t('flatshare.noteAuthorLabel')}
              members={residents}
              value={authorId}
              onChange={setAuthorId}
              allOption={{ label: t('common.all') }}
            />
          </div>
        )}
        <label className="wg-pin-check">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          {t('flatshare.notePinLabel')}
        </label>
      </div>
      <div className="event-editor-foot">
        {initial && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              onDelete(initial.id);
              close();
            }}
          >
            {t('common.delete')}
          </button>
        )}
        <button type="button" className="btn" onClick={close}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!text.trim()}
          onClick={() => {
            upsertFlatshareNote({
              id: initial?.id,
              createdAt: initial?.createdAt,
              text,
              color: initial?.color ?? 'amber',
              authorId: authorId ?? undefined,
              pinned,
            });
            playSound('eventSaved');
            haptic('tap');
            close();
          }}
        >
          {t('common.save')}
        </button>
      </div>
    </div>
  );
}
