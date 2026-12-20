import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { fmt } from '../lib/dates';
import {
  FLATSHARE_NOTE_COLORS,
  FLATSHARE_PRESENCES,
  flatshareShoppingItemId,
  seedFlatshareStarter,
  useFlatshare,
  type FlatshareNote,
  type FlatshareNoteColor,
  type FlatsharePresence,
} from '../lib/flatshare';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useMiniApps } from '../modules/miniAppsStore';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import type { Member } from '../types';
import './flatshare.css';

const PRESENCE_EMOJI: Record<FlatsharePresence, string> = {
  home: '🏠',
  uni: '📚',
  focus: '🤫',
  away: '✈️',
  guests: '🎉',
};

const NOTE_COLOR_HEX: Record<FlatshareNoteColor, string> = {
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#0ea5e9',
  emerald: '#10b981',
  violet: '#8b5cf6',
};

const RULE_EMOJIS = ['📌', '🌙', '🍳', '🔄', '📶', '🎵', '🪴', '🔑'];

export function FlatshareModule({ onSettings }: { onSettings: () => void }) {
  const lang = useLanguage();
  const { members, memberById } = useStore();
  const miniApps = useMiniApps();
  const hasShopping = useHasShoppingSink(true);
  const { state, setPresence, toggleSupply, addSupply, removeSupply, upsertRule, removeRule, upsertNote, toggleNotePin, removeNote } =
    useFlatshare();

  // Respect Wapp member scoping (`builtInMembers.flatshare`)
  const residents = useMemo(() => {
    const allowed = miniApps.builtInMembers?.flatshare;
    if (!allowed || allowed.length === 0) return members;
    const filtered = members.filter((m) => allowed.includes(m.id));
    return filtered.length > 0 ? filtered : members;
  }, [members, miniApps.builtInMembers?.flatshare]);

  const residentIds = useMemo(() => residents.map((r) => r.id), [residents]);

  const [editingNote, setEditingNote] = useState<FlatshareNote | 'new' | null>(null);
  const [newSupplyName, setNewSupplyName] = useState('');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleBody, setNewRuleBody] = useState('');
  const [newRuleEmoji, setNewRuleEmoji] = useState('📌');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const sortedNotes = useMemo(
    () => [...state.notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt - a.createdAt),
    [state.notes],
  );

  const isBoardEmpty = state.notes.length === 0 && state.supplies.length === 0 && state.rules.length === 0;

  const sendSupplyToShopping = (supplyId: string, name: string) => {
    if (!hasShopping) return;
    if (!addToShoppingSink(flatshareShoppingItemId(supplyId), 1)) return;
    playSound('shopPop');
    haptic('tap');
    showToast(t('flatshare.addedToShopping', { name }));
  };

  const addNoteLabel = t('flatshare.addNoteBtn').replace(/^\+\s*/, '');

  return (
    <>
      <ModuleHeader
        title={t('titles.flatshare')}
        onSettings={onSettings}
        actions={
          <>
            {isBoardEmpty && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  seedFlatshareStarter(residentIds, lang);
                  playSound('eventSaved');
                  haptic('match');
                }}
              >
                ✨ {t('flatshare.seedStarterBtn')}
              </button>
            )}
            <button
              type="button"
              className="btn primary wapp-primary-btn"
              aria-label={addNoteLabel}
              onClick={() => {
                haptic('tap');
                setEditingNote('new');
              }}
            >
              <Icon name="wappPlus" className="wapp-primary-icon" />
              <span className="wapp-primary-label">{addNoteLabel}</span>
            </button>
          </>
        }
      />
      <div className="wg-mod">
        {toast && <OverlayToast tone="ok">{toast}</OverlayToast>}

        <div className="wg-scroll">
          <div className="wg-section">
            {/* Presence Hub ("Wer ist gerade da?") */}
            {residents.length > 0 && (
              <section className="wg-card wg-presence-hub">
                <div className="wg-card-head">
                  <div>
                    <h3>🚪 {t('flatshare.presenceTitle')}</h3>
                    <span className="muted small">{t('flatshare.presenceHint')}</span>
                  </div>
                </div>
                <div className="wg-presence-grid">
                  {residents.map((m) => {
                    const cur = state.presence[m.id] ?? 'home';
                    return (
                      <div key={m.id} className="wg-presence-card" style={{ '--m-c': m.color } as CSSProperties}>
                        <div className="wg-presence-who">
                          <Avatar member={m} size={36} ring={false} />
                          <div>
                            <strong>{m.name}</strong>
                            <span className="wg-presence-cur">
                              {PRESENCE_EMOJI[cur]} {t(`flatshare.presence.${cur}`)}
                            </span>
                          </div>
                        </div>
                        <div className="wg-presence-pills">
                          {FLATSHARE_PRESENCES.map((st) => (
                            <button
                              key={st}
                              type="button"
                              className={`wg-pres-btn ${cur === st ? 'on' : ''}`}
                              title={t(`flatshare.presence.${st}`)}
                              aria-pressed={cur === st}
                              onClick={() => {
                                setPresence(m.id, st);
                                haptic('tap');
                              }}
                            >
                              {PRESENCE_EMOJI[st]}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Post-it Pinboard */}
            <section className="wg-card wg-pinboard-sec">
              <div className="wg-card-head">
                <div>
                  <h3>📌 {t('flatshare.pinboardTitle')}</h3>
                  <span className="muted small">{t('flatshare.pinboardHint')}</span>
                </div>
              </div>

              {sortedNotes.length === 0 ? (
                <div className="wg-empty compact">
                  <span aria-hidden>📝</span>
                  <span>{t('flatshare.pinboardEmpty')}</span>
                </div>
              ) : (
                <div className="wg-pinboard">
                  {sortedNotes.map((note, idx) => {
                    const author = note.authorId ? memberById.get(note.authorId) : undefined;
                    const hex = NOTE_COLOR_HEX[note.color];
                    return (
                      <article
                        key={note.id}
                        className={`wg-postit ${note.pinned ? 'pinned' : ''} tilt-${idx % 3}`}
                        style={{ '--note-c': hex } as CSSProperties}
                      >
                        <div className="wg-postit-top">
                          <button
                            type="button"
                            className={`wg-postit-pin ${note.pinned ? 'on' : ''}`}
                            aria-label={t('flatshare.notePinLabel')}
                            aria-pressed={Boolean(note.pinned)}
                            onClick={() => {
                              toggleNotePin(note.id);
                              haptic('tap');
                            }}
                          >
                            📌
                          </button>
                          <span className="wg-postit-date muted small">
                            {fmt(new Date(note.createdAt), { day: 'numeric', month: 'short' })}
                          </span>
                          <button
                            type="button"
                            className="icon-btn small wg-postit-del"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              removeNote(note.id);
                              playSound('shopPop');
                              haptic('tap');
                            }}
                          >
                            ✕
                          </button>
                        </div>

                        <button
                          type="button"
                          className="wg-postit-body"
                          onClick={() => {
                            haptic('tap');
                            setEditingNote(note);
                          }}
                        >
                          {note.text}
                        </button>

                        {author && (
                          <div className="wg-postit-author">
                            <Avatar member={author} size={22} ring={false} />
                            <span>{author.name}</span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Shared Basics & House Rules */}
            <div className="wg-board-split">
              <section className="wg-card">
                <div className="wg-card-head">
                  <div>
                    <h3>🧻 {t('flatshare.suppliesTitle')}</h3>
                    <span className="muted small">{t('flatshare.suppliesHint')}</span>
                  </div>
                </div>

                <div className="wg-supply-grid">
                  {state.supplies.map((s) => (
                    <div key={s.id} className={`wg-supply-tile ${s.status}`}>
                      <button
                        type="button"
                        className="wg-supply-main"
                        onClick={() => {
                          const next = toggleSupply(s.id);
                          playSound(next === 'ok' ? 'todoDone' : 'shopPop');
                          haptic('tap');
                        }}
                      >
                        <span className="wg-supply-emoji" aria-hidden>
                          {s.emoji}
                        </span>
                        <div className="wg-supply-text">
                          <strong>{s.name}</strong>
                          <span className={`wg-supply-status ${s.status}`}>
                            {s.status === 'low' ? `⚠ ${t('flatshare.supplyLow')}` : `✓ ${t('flatshare.supplyOk')}`}
                          </span>
                        </div>
                      </button>
                      <div className="wg-supply-btns">
                        {s.status === 'low' && hasShopping && (
                          <button
                            type="button"
                            className="btn small"
                            title={t('flatshare.toShoppingBtn')}
                            onClick={() => sendSupplyToShopping(s.id, s.name)}
                          >
                            🛒
                          </button>
                        )}
                        <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeSupply(s.id)}>
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  className="wg-inline-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newSupplyName.trim()) return;
                    addSupply(newSupplyName, '🧴');
                    setNewSupplyName('');
                    playSound('eventSaved');
                    haptic('tap');
                  }}
                >
                  <input
                    type="text"
                    value={newSupplyName}
                    onChange={(e) => setNewSupplyName(e.target.value)}
                    placeholder={t('flatshare.addSupplyPlaceholder')}
                  />
                  <button type="submit" className="btn" disabled={!newSupplyName.trim()}>
                    {t('common.add')}
                  </button>
                </form>
              </section>

              <section className="wg-card">
                <div className="wg-card-head">
                  <div>
                    <h3>📋 {t('flatshare.rulesTitle')}</h3>
                    <span className="muted small">{t('flatshare.rulesHint')}</span>
                  </div>
                </div>

                {state.rules.length > 0 && (
                  <div className="wg-rules-grid">
                    {state.rules.map((r) => (
                      <article key={r.id} className="wg-rule-card">
                        <span className="wg-rule-emoji" aria-hidden>
                          {r.emoji}
                        </span>
                        <div className="wg-rule-text">
                          <strong>{r.title}</strong>
                          {r.body && <p className="muted small">{r.body}</p>}
                        </div>
                        <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeRule(r.id)}>
                          ✕
                        </button>
                      </article>
                    ))}
                  </div>
                )}

                <form
                  className="wg-rule-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newRuleTitle.trim()) return;
                    upsertRule({ title: newRuleTitle, body: newRuleBody, emoji: newRuleEmoji });
                    setNewRuleTitle('');
                    setNewRuleBody('');
                    playSound('eventSaved');
                    haptic('tap');
                  }}
                >
                  <div className="wg-emoji-row">
                    {RULE_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className={`wg-emoji-btn ${newRuleEmoji === em ? 'on' : ''}`}
                        onClick={() => setNewRuleEmoji(em)}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <div className="wg-rule-inputs">
                    <input
                      type="text"
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder={t('flatshare.ruleTitlePlaceholder')}
                    />
                    <input
                      type="text"
                      value={newRuleBody}
                      onChange={(e) => setNewRuleBody(e.target.value)}
                      placeholder={t('flatshare.ruleBodyPlaceholder')}
                    />
                    <button type="submit" className="btn" disabled={!newRuleTitle.trim()}>
                      {t('common.add')}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          </div>
        </div>

        {editingNote && (
          <NoteDialog
            initial={editingNote === 'new' ? null : editingNote}
            residents={residents}
            onSave={(draft) => {
              upsertNote(draft);
              playSound('eventSaved');
              haptic('tap');
              setEditingNote(null);
            }}
            onDelete={
              editingNote !== 'new'
                ? () => {
                    removeNote(editingNote.id);
                    playSound('shopPop');
                    haptic('tap');
                    setEditingNote(null);
                  }
                : undefined
            }
            onClose={() => setEditingNote(null)}
          />
        )}
      </div>
    </>
  );
}

function NoteDialog({
  initial,
  residents,
  onSave,
  onDelete,
  onClose,
}: {
  initial: FlatshareNote | null;
  residents: readonly Member[];
  onSave: (draft: Omit<FlatshareNote, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { deviceMemberId } = useStore();
  const defaultAuthor = deviceMemberId && residents.some((r) => r.id === deviceMemberId) ? deviceMemberId : '';
  const [text, setText] = useState(initial?.text ?? '');
  const [color, setColor] = useState<FlatshareNoteColor>(initial?.color ?? 'amber');
  const [authorId, setAuthorId] = useState<string>(initial?.authorId ?? defaultAuthor);
  const [pinned, setPinned] = useState<boolean>(Boolean(initial?.pinned));

  const canSave = text.trim().length > 0;

  return (
    <Modal onClose={onClose} label={initial ? t('flatshare.editNoteTitle') : t('flatshare.newNoteTitle')}>
      <div className="modal event-editor wg-editor">
        <div className="event-editor-head">
          <h2>📌 {initial ? t('flatshare.editNoteTitle') : t('flatshare.newNoteTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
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
              autoFocus
            />
          </label>

          <div className="event-field">
            <span>{t('flatshare.noteColorLabel')}</span>
            <div className="wg-swatches" role="radiogroup" aria-label={t('flatshare.noteColorLabel')}>
              {FLATSHARE_NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  className={`wg-swatch ${color === c ? 'on' : ''}`}
                  style={{ background: NOTE_COLOR_HEX[c] }}
                  onClick={() => {
                    haptic('tap');
                    setColor(c);
                  }}
                />
              ))}
            </div>
          </div>

          {residents.length > 0 && (
            <div className="event-field">
              <span>{t('flatshare.noteAuthorLabel')}</span>
              <div className="chip-row">
                <button type="button" className={`chip small ${authorId === '' ? 'on' : 'off'}`} onClick={() => setAuthorId('')}>
                  {t('common.all')}
                </button>
                {residents.map((m) => {
                  const on = authorId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`chip small ${on ? 'on' : 'off'}`}
                      style={on ? { borderColor: m.color, background: `color-mix(in srgb, ${m.color} 22%, var(--surface))` } : undefined}
                      onClick={() => setAuthorId(m.id)}
                    >
                      <Avatar member={m} size={22} ring={false} />
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="wg-pin-check">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span>📌 {t('flatshare.notePinLabel')}</span>
          </label>
        </div>

        <div className="event-editor-foot">
          {onDelete && (
            <button type="button" className="btn danger" onClick={onDelete}>
              {t('common.delete')}
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!canSave}
            onClick={() =>
              onSave({
                id: initial?.id,
                createdAt: initial?.createdAt,
                text,
                color,
                authorId: authorId || undefined,
                pinned,
              })
            }
          >
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
