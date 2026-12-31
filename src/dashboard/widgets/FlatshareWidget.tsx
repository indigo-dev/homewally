import { useMemo, type CSSProperties } from 'react';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { dayName, clock } from '../../flatshare/when';
import { useMinute } from '../../lib/clock';
import {
  boardNotes,
  flatshareResidents,
  flatshareStore,
  isAnnouncement,
  type FlatshareAnnouncement,
  type FlatshareState,
} from '../../lib/flatshare';
import { HOUR, announcements, boardNow, levelAt, pathOf, restSpans, strength } from '../../lib/flatshareLevel';
import { usePersisted } from '../../lib/persisted';
import { useSourceData } from '../../modules/dataSources';
import { useMiniApps } from '../../modules/miniAppsStore';
import { PRESENCE_EMOJI, placeOf, type PresenceEntries } from '../../modules/presence';
import { noteStyle } from '../../lib/noteStyle';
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
        presence={preview.presence.entries}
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
  const { data: presence, feed } = useSourceData('presence');

  const residents = useMemo(() => flatshareResidents(members, miniApps.builtInMembers?.flatshare), [members, miniApps.builtInMembers]);

  return (
    <>
      {feed}
      <FlatshareView
        size={size}
        state={state}
        members={residents}
        presence={presence?.entries ?? {}}
        onOpen={() => openModule('flatshare')}
      />
    </>
  );
}

function FlatshareView({
  size,
  state,
  members,
  presence,
  onOpen,
}: {
  size: WidgetProps['size'];
  state: FlatshareState;
  members: Member[];
  presence: PresenceEntries;
  onOpen: () => void;
}) {
  const sortedNotes = useMemo(() => boardNotes(state.notes.filter((n) => !isAnnouncement(n))), [state.notes]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const noteColorsOf = (authorId?: string) => {
    const author = authorId ? memberById.get(authorId) : undefined;
    return noteStyle(author ? [author] : []);
  };
  const lowSupplies = useMemo(() => state.supplies.filter((s) => s.status === 'low'), [state.supplies]);
  const now = useMinute().getTime();
  const at = boardNow(state.notes, state.rules, now);
  const talk = (note: FlatshareAnnouncement) => {
    const name = memberById.get(note.authorId ?? '')?.name;
    return name ? `${name}: ${note.text}` : note.text;
  };
  const holds = at.current
    ? t(at.current.level === 'quiet' ? 'flatshare.nowQuiet' : 'flatshare.nowLoud', { time: clock(at.current.to) })
    : at.rest
      ? t('flatshare.nowRest', { time: clock(at.rest.to) })
      : t('flatshare.nowCalm');
  const comes = at.current
    ? talk(at.current)
    : at.next
      ? t('flatshare.nextUp', { when: `${dayName(at.next.from, now)}, ${clock(at.next.from)}`, what: talk(at.next) })
      : t('flatshare.nothingComing');
  const level = (
    <>
      <MiniLevel state={state} members={memberById} now={now} />
      <p className="w-wg-now">
        <strong>{holds}</strong>
        <span>{comes}</span>
      </p>
    </>
  );
  const reported = members.some((m) => presence[m.id]);
  const atHome = members.filter((m) => placeOf(presence[m.id]?.status) === 'in');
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
          const status = presence[m.id]?.status;
          const label = m.name + ' · ' + (status ? t(`presence.status.${status}`) : t('flatshare.noStatus'));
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
  const isEmpty = members.length === 0 && state.notes.length === 0 && state.supplies.length === 0 && state.rules.length === 0;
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
          {level}
          <div className="w-wg-foot">
            {summary}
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
    return (
      <div className="w-wg w-wg-m">
        <Head icon="🔑" iconName="flatshare" title={t('nav.flatshare')} meta={summary} />
        <div className="w-wg-board-m">
          {people(4)}
          {level}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-wg w-wg-${size}`}>
      <Head icon="🔑" iconName="flatshare" title={t('nav.flatshare')} meta={summary} />
      <div className="w-wg-board-body">
        {level}
        {people(size === 't' ? 2 : 4)}
        <ul className="w-wg-list">
          {!sortedNotes.length && !lowSupplies.length && <li className="muted small">{t('flatshare.noNotes')}</li>}
          {sortedNotes.slice(0, 2).map((n) => (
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

/** The line of the board for the next two days. */
function MiniLevel({ state, members, now }: { state: FlatshareState; members: ReadonlyMap<string, Member>; now: number }) {
  const from = Math.floor(now / HOUR) * HOUR;
  const { areas, line } = useMemo(() => {
    const to = from + 48 * HOUR;
    const notes = announcements(state.notes, from).filter((note) => note.from < to);
    const bends = notes.map((note) => ({ from: note.from, to: note.to, amount: strength(note.level) }));
    const rests = restSpans(state.rules, from, to);
    const x = (time: number) => ((time - from) / HOUR) * 5;
    const path = (value: (time: number) => number) => pathOf(from, to, HOUR / 2, x, (time) => 25 - value(time) * 21);
    return {
      line: path((time) => levelAt(time, bends, rests)),
      areas: notes.map((note, i) => ({
        id: note.id,
        color: members.get(note.authorId ?? '')?.color,
        d: `${path((time) => levelAt(time, [bends[i]], []))}L240 25L0 25Z`,
      })),
    };
  }, [from, members, state.notes, state.rules]);
  return (
    <svg className="w-wg-level" viewBox="0 0 240 50" preserveAspectRatio="none" aria-hidden>
      {areas.map((area) => (
        <path key={area.id} className="w-wg-level-area" style={{ '--c': area.color } as CSSProperties} d={area.d} />
      ))}
      <path className="w-wg-level-line" d={line} />
    </svg>
  );
}
