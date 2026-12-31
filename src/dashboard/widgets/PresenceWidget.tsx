import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../../components/Avatar';
import { t } from '../../i18n';
import { calm } from '../../lib/flight';
import { haptic } from '../../lib/haptics';
import { useSize } from '../../lib/hooks';
import { useHops } from '../../lib/hops';
import { playSound } from '../../lib/sounds';
import { useSourceData } from '../../modules/dataSources';
import { PRESENCE_EMOJI, placeOf, presenceSentence, type PresenceEntries, type PresenceStatus } from '../../modules/presence';
import { useStore } from '../../store';
import type { Member } from '../../types';
import { PresenceDialog } from '../PresenceDialog';
import { Empty, Head, stop, useDash, type WidgetProps } from './shared';

type SetPresence = (memberId: string, status: PresenceStatus | null) => void;

/** share of the picture that the house takes; the rest is outside */
const HOUSE = 0.64;
/** … and the part of its height below the roof */
const IN_HEIGHT = 0.66;

export function PresenceWidget({ size }: WidgetProps) {
  const { preview } = useDash();
  if (preview) return <House size={size} {...preview.presence} />;
  return <PresenceLive size={size} />;
}

function PresenceLive({ size }: WidgetProps) {
  const { openSettings } = useDash();
  const { members, deviceMemberId } = useStore();
  const { data, feed } = useSourceData('presence');
  const [open, setOpen] = useState(false);
  if (!members.length) {
    return (
      <div className="w-pr">
        <Head title={t('dashboard.widgets.presence.title')} />
        <Empty action={t('dashboard.setUp')} onAction={() => openSettings('family')}>
          {t('dashboard.noMembers')}
        </Empty>
      </div>
    );
  }
  return (
    <>
      {feed}
      {data && (
        <House
          size={size}
          members={members}
          entries={data.entries}
          onSet={data.set}
          own={members.find((m) => m.id === deviceMemberId)}
          onOpen={() => setOpen(true)}
        />
      )}
      {open &&
        data &&
        createPortal(
          <div onClick={stop} onPointerDown={stop}>
            <PresenceDialog members={members} presence={data} ownId={deviceMemberId} onClose={() => setOpen(false)} />
          </div>,
          document.body,
        )}
    </>
  );
}

/** The light is on as long as somebody is at home. A tap on a head sends it through the door. */
function House({
  size,
  members,
  entries,
  own,
  onSet,
  onOpen,
}: {
  size: WidgetProps['size'];
  members: readonly Member[];
  entries: PresenceEntries;
  own?: Member;
  onSet?: SetPresence;
  onOpen?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [stage, area] = useSize<HTMLDivElement>();
  const placed = members.map((member) => ({ member, place: placeOf(entries[member.id]?.status) }));
  const inside = placed.filter((p) => p.place === 'in');
  const outside = placed.filter((p) => p.place !== 'in');
  const everyone = inside.length === members.length;
  const small = size === 's';

  useHops(stage, placed.map((p) => p.place ?? '-').join());

  // the last one comes home: everybody jumps for joy, once
  const together = useRef(everyone);
  useEffect(() => {
    const now = everyone && !together.current && members.length > 1;
    together.current = everyone;
    if (!now || calm()) return;
    root.current?.querySelectorAll<HTMLElement>('[data-head] > .avatar').forEach((head, i) => {
      head.animate([{ transform: 'none' }, { transform: 'translateY(-12px) rotate(-6deg)' }, { transform: 'none' }], {
        duration: 420,
        delay: 560 + i * 90,
        easing: 'ease-in-out',
      });
    });
  }, [everyone, members.length]);

  const go = (id: string, place: 'in' | 'out' | null) => {
    haptic('tap');
    playSound('shopPop');
    onSet?.(id, place === 'in' ? 'away' : 'home');
  };

  /** how many heads fit into the house or beside it (sizes and gaps as in the CSS) */
  const room = (share: number, height: number, roomy: boolean) => {
    if (!area.width) return members.length;
    const [w, h] = roomy ? [72, 84] : [44, 44];
    const fit = (space: number, head: number, gap: number) => Math.max(1, Math.floor((space + gap) / (head + gap)));
    return fit(area.width * share * 0.9, w, 4) * fit(area.height * height, h, 2);
  };
  // a full house: smaller heads without names, before anybody is left out
  const roomy = size === 'l' && inside.length <= room(HOUSE, IN_HEIGHT, true) && outside.length <= room(1 - HOUSE, 1, true);
  const heads = (group: typeof placed, limit: number) => {
    const shown = group.length > limit ? group.slice(0, Math.max(1, limit - 1)) : group;
    return (
      <>
        {shown.map(({ member, place }) => {
          const status = entries[member.id]?.status;
          return (
            <button
              key={member.id}
              type="button"
              className={`w-pr-head ${place ? '' : 'is-unsaid'}`}
              data-head={member.id}
              data-place={place ?? ''}
              aria-label={t(place === 'in' ? 'presence.goes' : 'presence.comes', { name: member.name })}
              onClick={(e) => {
                stop(e);
                go(member.id, place);
              }}
            >
              <Avatar member={member} size={roomy ? 60 : 38} ring={false} />
              {status !== 'home' && status !== 'away' && (
                <span className="w-pr-badge" aria-hidden>
                  {status ? PRESENCE_EMOJI[status] : '?'}
                </span>
              )}
              {roomy && <span className="w-pr-name">{member.name}</span>}
            </button>
          );
        })}
        {group.length > shown.length && <span className="w-pr-rest">+{group.length - shown.length}</span>}
      </>
    );
  };

  const sentence = presenceSentence(members, entries);
  const ownPlace = own ? placeOf(entries[own.id]?.status) : null;
  return (
    <div ref={root} className={`w-pr ${size} ${inside.length ? 'is-lit' : ''} ${roomy ? 'is-roomy' : ''}`}>
      <button
        type="button"
        className="w-pr-open"
        aria-haspopup="dialog"
        aria-label={`${t('dashboard.widgets.presence.title')} ${sentence}`}
        onClick={onOpen}
      />
      <p className="w-pr-says" aria-live="polite">
        {sentence}
      </p>
      <div ref={stage} className="w-pr-stage">
        <svg className="w-pr-scene" viewBox={small ? '0 0 64 100' : '0 0 100 100'} preserveAspectRatio="none" aria-hidden>
          <path className="w-pr-house" d="M5 36 32 7 59 36V95H5Z" />
        </svg>
        <span className="w-pr-way" data-door aria-hidden />
        {small ? (
          <div className="w-pr-in">
            {inside.slice(0, inside.length > 4 ? 3 : 4).map(({ member }) => (
              <Avatar key={member.id} member={member} size={28} ring={false} />
            ))}
            {inside.length > 4 && <span className="w-pr-rest">+{inside.length - 3}</span>}
          </div>
        ) : (
          <>
            <div className="w-pr-in">{heads(inside, room(HOUSE, IN_HEIGHT, roomy))}</div>
            <div className="w-pr-out">{heads(outside, room(1 - HOUSE, 1, roomy))}</div>
          </>
        )}
      </div>
      {size === 'l' && own && (
        <button
          type="button"
          className="btn primary w-pr-own"
          onClick={(e) => {
            stop(e);
            go(own.id, ownPlace);
          }}
        >
          {t(ownPlace === 'in' ? 'presence.leave' : 'presence.back')}
        </button>
      )}
    </div>
  );
}
