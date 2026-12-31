import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ModuleHeader } from '../components/Header';
import { GlyphIcon, Icon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import type { ModuleId } from '../components/ModuleNav';
import { OverlayToast } from '../components/OverlayToast';
import { t, useLanguage } from '../i18n';
import { useMinute } from '../lib/clock';
import { addDays, startOfDay } from '../lib/dates';
import {
  FLATSHARE_PRESENCES,
  boardNotes,
  deleteBoardItem,
  flatshareResidents,
  flatshareShoppingItemId,
  isAnnouncement,
  seedFlatshareStarter,
  upsertFlatshareNote,
  useFlatshare,
  type FlatshareAnnouncement,
  type FlatshareNote,
  type FlatshareSupply,
} from '../lib/flatshare';
import { HOUR, announcements, boardNow, pulledSpan, restSpans } from '../lib/flatshareLevel';
import { onFlatshareViewRequest, type BoardView } from '../lib/flatshareNav';
import { haptic } from '../lib/haptics';
import { useSessionScroll } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { useSourceData } from '../modules/dataSources';
import { useMiniApps } from '../modules/miniAppsStore';
import { PRESENCE_EMOJI, type PresenceStatus } from '../modules/presence';
import '../modules/registerDataSources';
import { addToShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import type { Member } from '../types';
import { BoardManager } from './BoardManager';
import { ForAll } from './ForAll';
import { HomeHeads } from './HomeHeads';
import { LevelLine, type Draft } from './LevelLine';
import { NoteEditor } from './NoteEditor';
import { DraftCard, TalkCard } from './TalkCard';
import { clock, dayName } from './when';
import './flatshare.css';

type Panel = { kind: 'note'; note?: FlatshareNote; draft?: Draft } | { kind: 'presence'; member: Member } | { kind: BoardView };
type Notice = { text: string; undo?: () => void };

/** The evening is when it usually matters: today's, or tomorrow's once it has begun. */
function nextEvening(now: number): Draft {
  const today = new Date(now);
  const day = today.getHours() < 19 ? today : addDays(today, 1);
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 20).getTime();
  return { from, to: from + 3 * HOUR, level: 'quiet' };
}

export function FlatshareModule({ onSettings, onOpenModule }: { onSettings: () => void; onOpenModule?: (id: ModuleId) => void }) {
  const lang = useLanguage();
  const { members, memberById } = useStore();
  const now = useMinute().getTime();
  const miniApps = useMiniApps();
  const allowed = miniApps.builtInMembers?.flatshare;
  const residents = useMemo(() => flatshareResidents(members, allowed), [members, allowed]);
  const hasShopping = useHasShoppingSink(true);
  const { data: cleaningBridge, feed: cleaningFeed } = useSourceData('cleaning');
  const { data: financeBridge, feed: financeFeed } = useSourceData('finance');
  const { data: presence, feed: presenceFeed } = useSourceData('presence');
  const { state } = useFlatshare();
  const notes = useMemo(() => boardNotes(state.notes.filter((note) => !isAnnouncement(note))), [state.notes]);
  const coming = useMemo(() => announcements(state.notes, now), [state.notes, now]);
  const today = startOfDay(new Date(now)).getTime();
  const end = addDays(new Date(today), 7).getTime();
  const rests = useMemo(() => restSpans(state.rules, today - 24 * HOUR, end), [state.rules, today, end]);
  const at = useMemo(() => boardNow(state.notes, state.rules, now), [state.notes, state.rules, now]);
  const [chosen, setChosen] = useState<string>();
  const [draft, setDraft] = useState<Draft | null>(null);
  const selected = coming.find((note) => note.id === chosen) ?? at.current ?? coming[0];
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

  /** `quiet`: the check-off has already been heard */
  const remove = (kind: 'notes' | 'rules' | 'supplies', id: string, quiet = false) => {
    const undo = deleteBoardItem(kind, id);
    if (!undo) return;
    if (!quiet) {
      haptic('tap');
      playSound('shopPop');
    }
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
  const choose = (id: string) => {
    setDraft(null);
    setChosen(id);
  };
  const addNoteLabel = t('flatshare.addNoteBtn').replace(/^\+\s*/, '');
  const isEmpty = !state.supplies.length && !state.rules.length && !state.notes.length;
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
        {presenceFeed}
        {onOpenModule && cleaningFeed}
        {onOpenModule && financeFeed}
        <div className="wg-scroll" ref={scrollRef}>
          <div className="wg-section">
            <section className="wg-card wg-stage" aria-label={t('flatshare.levelLabel')}>
              <Now at={at} memberById={memberById} now={now} />
              <LevelLine
                now={now}
                notes={coming}
                rests={rests}
                memberById={memberById}
                selected={draft ? undefined : selected?.id}
                draft={draft}
                onSelect={choose}
                onPull={setDraft}
                spanAt={(centre, pointer) => pulledSpan(centre, pointer, now, end)}
              />
              <p className="wg-level-how">{t('flatshare.levelHow')}</p>
            </section>
            {draft ? (
              <DraftCard
                draft={draft}
                now={now}
                all={coming}
                rules={state.rules}
                residents={residents}
                memberById={memberById}
                onChange={setDraft}
                onCancel={() => setDraft(null)}
                onOwnText={() => {
                  setPanel({ kind: 'note', draft });
                  setDraft(null);
                }}
                onSave={(text, authorId) => {
                  const id = upsertFlatshareNote({ ...draft, text, authorId, color: 'amber' });
                  playSound('eventSaved');
                  haptic('match');
                  if (id) choose(id);
                }}
              />
            ) : (
              <TalkCard
                all={coming}
                selected={selected}
                state={state}
                now={now}
                residents={residents}
                memberById={memberById}
                onSelect={choose}
                onEdit={(note: FlatshareAnnouncement) => setPanel({ kind: 'note', note })}
              />
            )}
            {presence && residents.length > 0 && (
              <HomeHeads residents={residents} presence={presence} onStatus={(member) => setPanel({ kind: 'presence', member })} />
            )}
            <ForAll
              state={state}
              notes={notes}
              residents={residents}
              memberById={memberById}
              cleaning={cleaningBridge}
              finance={financeBridge}
              onShop={shop}
              onOpenModule={onOpenModule}
              onEdit={(note) => setPanel({ kind: 'note', note })}
              onDone={(id) => remove('notes', id, true)}
              onView={(kind) => setPanel({ kind })}
              empty={
                isEmpty && (
                  <button
                    type="button"
                    className="btn wg-starter"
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
                )
              }
            />
          </div>
        </div>
        {panel && (panel.kind === 'supplies' || panel.kind === 'rules') && (
          <BoardManager kind={panel.kind} state={state} onClose={close} onShop={shop} onDelete={remove} onDialog={setDialog} />
        )}
        {presence && panel?.kind === 'presence' && (
          <Modal label={panel.member.name} onClose={close}>
            <Status
              member={panel.member}
              current={presence.entries[panel.member.id]?.status ?? null}
              onPick={(status) => presence.set(panel.member.id, status)}
              onClose={close}
            />
          </Modal>
        )}
        {panel?.kind === 'note' && (
          <Modal onClose={close} label={t(panel.note ? 'flatshare.editNoteTitle' : 'flatshare.newNoteTitle')}>
            <NoteEditor
              initial={panel.note}
              draft={panel.draft ?? nextEvening(now)}
              residents={residents}
              onClose={close}
              onDelete={(id) => remove('notes', id)}
              onSaved={choose}
            />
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

/** The sentence for everyone who walks past: what holds now, and what comes next. */
function Now({ at, memberById, now }: { at: ReturnType<typeof boardNow>; memberById: ReadonlyMap<string, Member>; now: number }) {
  const { current, rest, next } = at;
  const who = (note: FlatshareNote) => {
    const name = memberById.get(note.authorId ?? '')?.name;
    return name ? `${name}: ${note.text}` : note.text;
  };
  return (
    <div className="wg-now" aria-live="polite">
      <strong>
        {current
          ? t(current.level === 'quiet' ? 'flatshare.nowQuiet' : 'flatshare.nowLoud', { time: clock(current.to) })
          : rest
            ? t('flatshare.nowRest', { time: clock(rest.to) })
            : t('flatshare.nowCalm')}
      </strong>
      <span>
        {current && who(current)}
        {current && next && ' · '}
        {next && t('flatshare.nextUp', { when: `${dayName(next.from, now)}, ${clock(next.from)}`, what: who(next) })}
        {!current && !next && t('flatshare.nothingComing')}
      </span>
    </div>
  );
}

function Status({
  member,
  current,
  onPick,
  onClose,
}: {
  member: Member;
  current: PresenceStatus | null;
  onPick: (status: PresenceStatus | null) => void;
  onClose: () => void;
}) {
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
          const active = current === st;
          return (
            <button
              type="button"
              key={st ?? 'none'}
              className="wg-pres-btn"
              aria-pressed={active}
              onClick={() => {
                onPick(st);
                haptic('tap');
                close();
              }}
            >
              <span aria-hidden>{st ? PRESENCE_EMOJI[st] : '–'}</span>
              {st ? t(`presence.status.${st}`) : t('flatshare.noStatus')}
              {active && <GlyphIcon name="wappCheck" glyph="✓" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
