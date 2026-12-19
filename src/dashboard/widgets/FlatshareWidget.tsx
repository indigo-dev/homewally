import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { flatshareStore, type FlatsharePresence, type FlatshareState } from '../../lib/flatshare';
import { usePersisted } from '../../lib/persisted';
import { useMiniApps } from '../../modules/miniAppsStore';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

const PRESENCE_EMOJI: Record<FlatsharePresence, string> = {
  home: '🏠',
  uni: '📚',
  focus: '🤫',
  away: '✈️',
  guests: '🎉',
};

export function FlatshareWidget({ size }: WidgetProps) {
  const { preview, openModule } = useDash();
  if (preview) {
    return (
      <FlatshareView
        size={size}
        state={preview.flatshare.state}
        members={preview.flatshare.members}
        onOpen={() => openModule('flatshare')}
      />
    );
  }
  return <FlatshareLive size={size} />;
}

function FlatshareLive({ size }: { size: WidgetProps['size'] }) {
  const { openModule } = useDash();
  const { members } = useStore();
  const miniApps = useMiniApps();
  const state = usePersisted(flatshareStore);

  const residents = useMemo(() => {
    const scoped = miniApps.builtInMembers?.flatshare;
    if (scoped && scoped.length > 0) {
      const filtered = members.filter((m) => scoped.includes(m.id));
      if (filtered.length > 0) return filtered;
    }
    return members;
  }, [members, miniApps.builtInMembers]);

  return <FlatshareView size={size} state={state} members={residents} onOpen={() => openModule('flatshare')} />;
}

function FlatshareView({
  size,
  state,
  members,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: FlatshareState;
  members: Member[];
  onOpen: () => void;
}) {
  const sortedNotes = useMemo(
    () => [...state.notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt - a.createdAt),
    [state.notes],
  );
  const lowSupplies = useMemo(() => state.supplies.filter((s) => s.status === 'low'), [state.supplies]);
  const homeCount = useMemo(
    () => members.filter((m) => (state.presence[m.id] ?? 'home') === 'home' || state.presence[m.id] === 'guests').length,
    [members, state.presence],
  );

  const isEmpty = members.length === 0 && sortedNotes.length === 0 && state.supplies.length === 0;
  if (isEmpty) {
    return (
      <div className="w-wg">
        <Head icon="🔑" iconName="flatshare" title={t('nav.flatshare')} />
        <Empty action={t('flatshare.starterBtn')} onAction={onOpen}>
          {t('flatshare.widgetEmpty')}
        </Empty>
      </div>
    );
  }

  if (size === 's') {
    return (
      <div className="w-wg w-wg-s">
        <Head icon="🔑" iconName="flatshare" title={t('nav.flatshare')} />
        <div className="w-wg-body">
          <div className="w-wg-hero">
            <span className="w-wg-big ok">{homeCount}</span>
            <span className="w-wg-sub">{t('flatshare.widgetHomeShort')}</span>
          </div>
          <div className="w-wg-foot">
            <span>
              📌 {sortedNotes.length}
              {lowSupplies.length > 0 ? ` · 🧻 ${lowSupplies.length}` : ''}
            </span>
            <span className="w-wg-avatars">
              {members.slice(0, 3).map((m) => (
                <Avatar key={m.id} member={m} size={18} />
              ))}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (size === 'm') {
    const topNote = sortedNotes[0];
    return (
      <div className="w-wg w-wg-m">
        <Head
          icon="🔑"
          iconName="flatshare"
          title={t('nav.flatshare')}
          meta={
            lowSupplies.length > 0 ? (
              <span className="w-wg-pill warn">🧻 {lowSupplies.length}</span>
            ) : (
              <span className="w-wg-pill ok">🏠 {homeCount}</span>
            )
          }
        />
        <div className="w-wg-board-m">
          <div className="w-wg-pres-strip">
            {members.slice(0, 4).map((m) => {
              const st = state.presence[m.id] ?? 'home';
              return (
                <span key={m.id} className="w-wg-pres-chip" title={`${m.name}: ${t(`flatshare.presence.${st}`)}`}>
                  <Avatar member={m} size={20} />
                  <span aria-hidden>{PRESENCE_EMOJI[st]}</span>
                </span>
              );
            })}
          </div>
          {topNote ? (
            <p className="w-wg-note-line">📌 {topNote.text}</p>
          ) : lowSupplies.length > 0 ? (
            <p className="w-wg-note-line">🧻 {lowSupplies.map((s) => s.name).join(', ')}</p>
          ) : (
            <p className="w-wg-note-line muted">{t('flatshare.pinboardEmpty')}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head
        icon="🔑"
        iconName="flatshare"
        title={t('nav.flatshare')}
        meta={
          <span className={`w-wg-pill ${lowSupplies.length > 0 ? 'warn' : 'ok'}`}>
            🏠 {homeCount}
            {lowSupplies.length > 0 ? ` · 🧻 ${lowSupplies.length}` : ''}
          </span>
        }
      />
      <div className="w-wg-board-body">
        {members.length > 0 && (
          <div className="w-wg-pres-strip">
            {members.slice(0, 5).map((m) => {
              const st = state.presence[m.id] ?? 'home';
              return (
                <span key={m.id} className="w-wg-pres-chip">
                  <Avatar member={m} size={20} />
                  <span className="w-wg-pres-name">{m.name}</span>
                  <span aria-hidden>{PRESENCE_EMOJI[st]}</span>
                </span>
              );
            })}
          </div>
        )}
        <ul className="w-wg-list">
          {sortedNotes.slice(0, size === 't' ? 2 : 3).map((n) => (
            <li key={n.id} className="w-wg-row">
              <span aria-hidden>{n.pinned ? '📌' : '📝'}</span>
              <span className="w-wg-row-name">{n.text}</span>
            </li>
          ))}
          {lowSupplies.slice(0, 2).map((s) => (
            <li key={s.id} className="w-wg-row">
              <span aria-hidden>{s.emoji}</span>
              <span className="w-wg-row-name">{s.name}</span>
              <span className="w-wg-row-badge warn">{t('flatshare.supplyLow')}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
