import { useEffect, useMemo, useRef, useState } from 'react';
import { AvatarStack } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlyphIcon } from '../components/Icon';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar, type ViewTabOption } from '../components/ViewTabs';
import { softly } from '../lib/transition';
import type { Member } from '../types';
import { useStore } from '../store';
import { startOfDay } from '../lib/dates';
import {
  isPinboardCategory,
  newPinboardFact,
  newPinboardNote,
  PINBOARD_CATEGORIES,
  returningPinboardNote,
  usePinboardFacts,
  usePinboardNotes,
  type NotePosition,
  type PinboardCategory,
  type PinboardFact,
  type PinboardNote,
} from '../lib/pinboard';
import { haptic } from '../lib/haptics';
import { useSessionState, useSessionTab } from '../lib/hooks';
import { reportCheckFailure, useCheckOff } from '../lib/useCheckOff';
import './pinboard.css';
import { noteStyle } from '../lib/noteStyle';
import { useBoard } from './useBoard';
import { Canvas } from './Canvas';
import { PinboardNoteEditor } from './PinboardNoteEditor';
import { FactEditor } from './FactEditor';
import { HistoryModal } from './HistoryModal';
import { useToday } from '../lib/clock';
import { t } from '../i18n';

type Tab = 'open' | PinboardCategory;
const TAB_ORDER: readonly Tab[] = ['open', ...PINBOARD_CATEGORIES];

export function PinboardModule() {
  const now = useToday();
  const { memberById, selectedIds, showAll } = useStore();
  const { notes: todos, upsert, remove, setDone, clearDone } = usePinboardNotes();
  const { facts, upsert: upsertFact, remove: removeFact } = usePinboardFacts();
  const [rawTab, setTab] = useSessionTab<Tab>('pinboard', 'open');
  const tab: Tab = rawTab === 'open' || isPinboardCategory(rawTab) ? rawTab : 'open';
  const [editing, setEditing] = useState<PinboardNote | null>(null);
  const [editingFact, setEditingFact] = useState<PinboardFact | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState<{ ids: Set<string>; name: string; shared: boolean } | null>(null);
  const [reveal, setReveal] = useState<{ id: string }>();
  const [factQuery, setFactQuery] = useSessionState('pinboard:factQuery', '');
  const [revealedFacts, setRevealedFacts] = useState<ReadonlySet<string>>(() => new Set());
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const { trigger: triggerCheckOff, completing: completingIds } = useCheckOff();
  const today = startOfDay(now);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const switchTab = (next: Tab) => {
    const dir = TAB_ORDER.indexOf(next) >= TAB_ORDER.indexOf(tab) ? 1 : -1;
    setRevealedFacts(new Set());
    softly(() => setTab(next), { dir, axis: 'x' });
  };

  const membersOfIds = (ids: readonly string[]) => ids.map((id) => memberById.get(id)).filter((m): m is Member => !!m);
  const membersOf = (item: PinboardNote) => membersOfIds(item.memberIds);

  const visible = useMemo(
    () => todos.filter((item) => !selectedIds.size || item.memberIds.length === 0 || item.memberIds.some((id) => selectedIds.has(id))),
    [todos, selectedIds],
  );
  const openVisible = useMemo(() => visible.filter((item) => !item.done), [visible]);
  const done = useMemo(() => visible.filter((item) => item.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)), [visible]);
  const { ref, width, scope, positions, save, tidy } = useBoard(openVisible, selectedIds, tab === 'open');

  const trimmedQuery = factQuery.trim().toLowerCase();
  const factsMatchingFilter = useMemo(
    () => facts.filter((item) => !selectedIds.size || item.memberIds.length === 0 || item.memberIds.some((id) => selectedIds.has(id))),
    [facts, selectedIds],
  );

  const visibleFacts = useMemo(() => {
    if (tab === 'open') return [];
    const base = trimmedQuery ? factsMatchingFilter : factsMatchingFilter.filter((item) => item.category === tab);
    const filtered = trimmedQuery
      ? base.filter((item) => {
          const hay = [item.title, item.note ?? '', ...(item.masked ? [] : [item.value])].join(' ').toLowerCase();
          return hay.includes(trimmedQuery);
        })
      : base;
    return [...filtered].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  }, [tab, factsMatchingFilter, trimmedQuery]);

  const notify = (text: string, undo: () => void) => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), 5200);
  };

  const showNote = (item: PinboardNote) => {
    if (selectedIds.size && item.memberIds.length > 0 && !item.memberIds.some((id) => selectedIds.has(id))) showAll();
    setTab('open');
    setReveal({ id: item.id });
  };

  const handleToggle = (item: PinboardNote) => {
    if (!item.done) {
      triggerCheckOff(item.id, () => {
        softly(
          () => {
            if (!setDone(item.id, true)) return reportCheckFailure();
            notify(t('pinboard.doneToast', { text: item.text }), () => {
              if (setDone(item.id, false)) showNote(item);
            });
          },
          { items: true },
        );
      });
      return;
    }
    haptic('tap');
    softly(
      () => {
        if (!setDone(item.id, false)) return;
        showNote(item);
        notify(t('pinboard.reopenToast', { text: item.text }), () => {
          setDone(item.id, true);
        });
      },
      { items: true },
    );
  };

  const saveNote = (item: PinboardNote, position?: NotePosition) => {
    const original = todos.find((x) => x.id === item.id);
    upsert(original ? { ...original, text: item.text, memberIds: item.memberIds, due: item.due } : item);
    if (position && original && !item.done) save({ [item.id]: position });
    setEditing(null);
    if (!item.done) showNote(item);
  };

  const startNewNote = () => {
    const pre = selectedIds.size > 0 ? [...selectedIds] : [];
    setEditing(newPinboardNote(pre));
  };

  const startNewFact = () => {
    const cat: PinboardCategory = tab === 'open' ? 'misc' : tab;
    const pre = selectedIds.size > 0 ? [...selectedIds] : [];
    setEditingFact(newPinboardFact(cat, pre));
  };

  const saveFact = (next: PinboardFact) => {
    upsertFact(next);
    setEditingFact(null);
    if (tab !== next.category && !trimmedQuery) setTab(next.category);
  };

  const toggleRevealFact = (id: string) => {
    haptic('tap');
    setRevealedFacts((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const tabOptions: ViewTabOption<Tab>[] = [
    { id: 'open', label: t('pinboard.tabs.active') },
    ...PINBOARD_CATEGORIES.map((id) => ({
      id,
      label: t(`pinboard.tabs.${id}`),
    })),
  ];

  const secondaryAction =
    tab === 'open' ? (
      <>
        {openVisible.length > 1 && (
          <button
            type="button"
            className="btn todo-secondary-btn"
            title={t('pinboard.tidyHint')}
            onClick={() =>
              softly(
                () => {
                  tidy();
                  setReveal(undefined);
                  notify(t('pinboard.tidied'), () => save(positions));
                },
                { items: true },
              )
            }
          >
            {t('pinboard.tidy')}
          </button>
        )}
        <button
          type="button"
          className="btn todo-secondary-btn todo-history-btn"
          title={t('pinboard.historyTitle')}
          onClick={() => {
            haptic('tap');
            setHistoryOpen(true);
          }}
        >
          <GlyphIcon glyph="↺" name="history" />
          <span>{t('pinboard.history')}</span>
          {done.length > 0 && <span className="todo-history-pill">{done.length}</span>}
        </button>
      </>
    ) : null;

  return (
    <>
      <WappToolbar
        tabs={tabOptions}
        value={tab}
        ariaLabel={t('titles.pinboard')}
        onChange={switchTab}
        secondary={secondaryAction}
        primary={
          tab === 'open'
            ? {
                label: t('pinboard.newNote'),
                ariaLabel: t('pinboard.newTitle'),
                icon: 'wappPlus',
                onClick: startNewNote,
              }
            : {
                label: t('pinboard.facts.newBtn'),
                ariaLabel: t('pinboard.facts.newTitle'),
                icon: 'wappPlus',
                onClick: startNewFact,
              }
        }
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
        {tab === 'open' ? (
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
              completingIds={completingIds}
              patchMany={save}
            />
          )
        ) : (
          <div className="fact-board">
            {facts.length > 0 && (
              <div className="fact-search-bar">
                <span className="fact-search-icon" aria-hidden>
                  <GlyphIcon glyph="🔍" name="wappSearch" />
                </span>
                <input
                  type="search"
                  className="fact-search-input"
                  value={factQuery}
                  placeholder={t('pinboard.facts.searchPlaceholder')}
                  aria-label={t('pinboard.facts.searchPlaceholder')}
                  onChange={(e) => setFactQuery(e.target.value)}
                />
                {factQuery && (
                  <button
                    type="button"
                    className="icon-btn fact-search-clear"
                    aria-label={t('pinboard.facts.resetSearch')}
                    onClick={() => setFactQuery('')}
                  >
                    <GlyphIcon glyph="✕" name="wappClose" />
                  </button>
                )}
              </div>
            )}
            {visibleFacts.length === 0 ? (
              <div className="fact-empty">
                <div className="todo-empty-card">
                  <span className="todo-empty-orb" aria-hidden>
                    📌
                  </span>
                  <strong>{trimmedQuery ? t('pinboard.facts.noSearchMatch') : t('pinboard.facts.emptyTitle')}</strong>
                  <span className="muted">
                    {trimmedQuery
                      ? t('pinboard.facts.noSearchHint')
                      : selectedIds.size > 0
                        ? t('pinboard.facts.emptyFiltered')
                        : t(`pinboard.facts.emptyHints.${tab}`)}
                  </span>
                  {trimmedQuery ? (
                    <button type="button" className="btn" onClick={() => setFactQuery('')}>
                      {t('pinboard.facts.resetSearch')}
                    </button>
                  ) : selectedIds.size > 0 ? (
                    <button type="button" className="btn" onClick={showAll}>
                      {t('pinboard.showAll')}
                    </button>
                  ) : (
                    <button type="button" className="btn primary" onClick={startNewFact}>
                      {t('pinboard.facts.newBtn')}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="fact-grid">
                {visibleFacts.map((fact) => {
                  const ms = membersOfIds(fact.memberIds);
                  const isHidden = Boolean(fact.masked) && !revealedFacts.has(fact.id);
                  return (
                    <article key={fact.id} className="fact-card" style={noteStyle(ms)}>
                      <button
                        type="button"
                        className="fact-card-hit"
                        aria-label={t('pinboard.editNote', { text: fact.title })}
                        onClick={() => setEditingFact(fact)}
                      />
                      <div className="fact-card-head">
                        <span className="fact-card-title">{fact.title}</span>
                        <div className="fact-card-who">
                          {trimmedQuery && <span className="fact-cat-badge">{t(`pinboard.tabs.${fact.category}`)}</span>}
                          {ms.length > 0 ? (
                            <AvatarStack members={ms} size={24} />
                          ) : (
                            <span className="fact-household-badge">{t('common.all')}</span>
                          )}
                        </div>
                      </div>
                      <div className={`fact-card-value-row ${fact.masked ? 'is-masked' : ''}`}>
                        <span className={`fact-card-value ${isHidden ? 'masked' : ''}`}>{isHidden ? '••••••' : fact.value}</span>
                        {fact.masked && (
                          <button
                            type="button"
                            className="icon-btn fact-reveal-btn"
                            aria-label={isHidden ? t('pinboard.facts.reveal') : t('pinboard.facts.hide')}
                            aria-pressed={!isHidden}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleRevealFact(fact.id);
                            }}
                          >
                            <GlyphIcon glyph={isHidden ? '👁' : '🙈'} name={isHidden ? 'eye' : 'eyeOff'} />
                          </button>
                        )}
                      </div>
                      {fact.note && <p className="fact-card-note">{fact.note}</p>}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
      {editing && (
        <PinboardNoteEditor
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
                notify(t('pinboard.deleted', { text: editing.text }), () => {
                  upsert(returningPinboardNote(editing));
                  if (!editing.done) showNote(editing);
                });
              },
              { items: true },
            );
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {editingFact && (
        <FactEditor
          fact={editingFact}
          isNew={!facts.some((x) => x.id === editingFact.id)}
          onSave={saveFact}
          onDelete={() => {
            const removed = editingFact;
            softly(
              () => {
                removeFact(removed.id);
                setEditingFact(null);
                notify(t('pinboard.deleted', { text: removed.title }), () => {
                  upsertFact(removed);
                });
              },
              { items: true },
            );
          }}
          onClose={() => setEditingFact(null)}
        />
      )}
      {historyOpen && (
        <HistoryModal
          done={done}
          filtered={selectedIds.size > 0}
          membersOf={membersOf}
          onRestore={(item) => {
            handleToggle(item);
            if (done.length <= 1) setHistoryOpen(false);
          }}
          onClearAll={() => {
            setHistoryOpen(false);
            setConfirmClear({
              ids: new Set(done.map((x) => x.id)),
              name: selectedIds.size ? [...selectedIds].map((id) => memberById.get(id)?.name).join(', ') : t('common.all'),
              shared: done.some((x) => x.memberIds.length > 1),
            });
          }}
          onShowAll={showAll}
          onClose={() => setHistoryOpen(false)}
        />
      )}
      {confirmClear && (
        <ConfirmDialog
          title={t('pinboard.clear')}
          confirmLabel={t('common.delete')}
          onConfirm={() => {
            softly(() => clearDone(confirmClear.ids), { items: true });
            setConfirmClear(null);
          }}
          onClose={() => setConfirmClear(null)}
        >
          <p>{t('pinboard.confirmClear', { name: confirmClear.name, n: confirmClear.ids.size })}</p>
          {confirmClear.shared && <p>{t('pinboard.sharedClear')}</p>}
        </ConfirmDialog>
      )}
    </>
  );
}
