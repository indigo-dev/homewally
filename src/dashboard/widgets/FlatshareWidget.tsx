import { useMemo } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { boardNotes, flatshareResidents, presenceSummary, flatshareStore, PRESENCE_EMOJI, type FlatshareState } from '../../lib/flatshare';
import { usePersisted } from '../../lib/persisted';
import { useMiniApps } from '../../modules/miniAppsStore';
import { noteStyle } from '../../pinboard/layout';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { Empty, Head, useDash, type WidgetProps } from './shared';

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

  const residents = useMemo(() => flatshareResidents(members, miniApps.builtInMembers?.flatshare), [members, miniApps.builtInMembers]);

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
  const sortedNotes = useMemo(() => boardNotes(state.notes), [state.notes]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const noteColorsOf = (authorId?: string) => {
    const author = authorId ? memberById.get(authorId) : undefined;
    return noteStyle(author ? [author] : []);
  };
  const lowSupplies = useMemo(() => state.supplies.filter((s) => s.status === 'low'), [state.supplies]);
  const { atHome, reported } = presenceSummary(members, state.presence);
  const home = atHome.length;
  const homeText = reported ? t('flatshare.homeReported', { n: home }) : t('flatshare.noStatus');
  const summary = lowSupplies.length ? (
    <span title={t('flatshare.lowCount', { n: lowSupplies.length })}>
      {lowSupplies[0].emoji} {lowSupplies.length}
    </span>
  ) : (
    <span aria-label={homeText} title={homeText}>
      🏠 {reported ? home : '–'}
    </span>
  );
  const people = (limit: number) =>
    members.length > 0 && (
      <div className="w-wg-pres-strip">
        {members.slice(0, limit).map((m) => {
          const status = state.presence[m.id];
          const label = m.name + ' · ' + (status ? t(`flatshare.presence.${status}`) : t('flatshare.noStatus'));
          return (
            <span key={m.id} role="img" className="w-wg-pres-chip" aria-label={label} title={label}>
              <Avatar member={m} size={20} ring={false} />
              {size !== 'm' && <span className="w-wg-pres-name">{m.name}</span>}
              <span aria-hidden>{status ? PRESENCE_EMOJI[status] : '–'}</span>
            </span>
          );
        })}
        {members.length > limit && <span className="muted small">+{members.length - limit}</span>}
      </div>
    );
  const isEmpty = members.length === 0 && sortedNotes.length === 0 && state.supplies.length === 0 && state.rules.length === 0;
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
            <span className={`w-wg-big ${home ? 'ok' : ''}`}>{reported ? home : '–'}</span>
            <span className="w-wg-sub">{t(reported ? 'flatshare.widgetHomeShort' : 'flatshare.noStatus')}</span>
          </div>
          <div className="w-wg-foot">
            <span>
              📌 {sortedNotes.length}
              {lowSupplies.length > 0 ? ` · ${lowSupplies[0].emoji} ${lowSupplies.length}` : ''}
            </span>
            <span className="w-wg-avatars">
              {atHome.slice(0, 3).map((m) => (
                <Avatar key={m.id} member={m} size={18} ring={false} />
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
        <Head icon="🔑" iconName="flatshare" title={t('nav.flatshare')} meta={summary} />
        <div className="w-wg-board-m">
          {people(4)}
          {topNote ? (
            <p className="w-wg-note-line w-wg-pinned" style={noteColorsOf(topNote.authorId)}>
              <span>{topNote.text}</span>
            </p>
          ) : lowSupplies.length > 0 ? (
            <p className="w-wg-note-line">
              {lowSupplies[0].emoji} {lowSupplies.map((s) => s.name).join(', ')}
            </p>
          ) : (
            <p className="w-wg-note-line muted">{t('flatshare.noNotes')}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head icon="🔑" iconName="flatshare" title={t('nav.flatshare')} meta={summary} />
      <div className="w-wg-board-body">
        {people(size === 't' ? 2 : 4)}
        <ul className="w-wg-list">
          {!sortedNotes.length && !lowSupplies.length && <li className="muted small">{t('flatshare.noNotes')}</li>}
          {sortedNotes.slice(0, size === 't' ? 2 : 3).map((n) => (
            <li key={n.id} className="w-wg-row w-wg-pinned" style={noteColorsOf(n.authorId)}>
              <span className="w-wg-row-name">{n.text}</span>
            </li>
          ))}
          {lowSupplies.slice(0, 2).map((s) => (
            <li key={s.id} className="w-wg-row">
              <span aria-hidden>{s.emoji}</span>
              <span className="w-wg-row-name">{s.name}</span>
              <span className="w-wg-row-badge warn">
                {size === 't' ? <span aria-label={t('flatshare.supplyLow')}>↓</span> : t('flatshare.supplyLow')}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
