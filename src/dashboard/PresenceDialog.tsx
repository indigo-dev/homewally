import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, fmt, fmtTime, isSameDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Presence } from '../modules/dataSources';
import { FAMILY_PRESENCES, PRESENCE_EMOJI, placeOf, type PresenceEntry } from '../modules/presence';
import type { Member } from '../types';

/** home and away are the big button, the others say where exactly */
const WHERE = FAMILY_PRESENCES.filter((s) => s !== 'home' && s !== 'away');

interface Props {
  members: readonly Member[];
  presence: Presence;
  /** the person of this phone comes first */
  ownId: string | null;
  onClose: () => void;
}

export function PresenceDialog(props: Props) {
  return (
    <Modal label={t('dashboard.widgets.presence.title')} onClose={props.onClose}>
      <WhoIsWhere {...props} />
    </Modal>
  );
}

function WhoIsWhere({ members, presence: { entries, set }, ownId, onClose }: Props) {
  const close = useModalClose(onClose);
  const today = useToday();
  const own = members.find((m) => m.id === ownId);
  const [pickedId, setPicked] = useState(own?.id ?? null);
  const sorted = own ? [own, ...members.filter((m) => m !== own)] : members;

  const saying = (entry: PresenceEntry | undefined) => {
    if (!entry) return t('presence.unsaid');
    const what = t(`presence.status.${entry.status}`);
    if (!entry.since) return what;
    const since = new Date(entry.since);
    const time = isSameDay(since, today)
      ? fmtTime(since)
      : isSameDay(since, addDays(today, -1))
        ? t('presence.yesterday')
        : fmt(since, { day: 'numeric', month: 'short' });
    return t('presence.since', { what, time });
  };

  return (
    <div className="modal w-prd">
      <header>
        <h2>{t('dashboard.widgets.presence.title')}</h2>
        <button className="icon-btn" type="button" onClick={close} aria-label={t('common.close')}>
          <GlyphIcon name="wappClose" glyph="×" />
        </button>
      </header>
      <ul>
        {sorted.map((m) => {
          const entry = entries[m.id];
          const place = placeOf(entry?.status);
          const picked = pickedId === m.id;
          const say = (status: PresenceEntry['status'] | null) => {
            haptic('tap');
            playSound('shopPop');
            set(m.id, status);
          };
          return (
            <li key={m.id} className={`w-prd-person is-${place ?? 'none'}`}>
              <button type="button" className="w-prd-row" aria-expanded={picked} onClick={() => setPicked(picked ? null : m.id)}>
                <Avatar member={m} size={40} ring={false} />
                <span className="w-prd-says">
                  <strong>{m.name}</strong>
                  <span>{saying(entry)}</span>
                </span>
                <span className="w-prd-emoji" aria-hidden>
                  {entry ? PRESENCE_EMOJI[entry.status] : '?'}
                </span>
              </button>
              {picked && (
                <div className="w-prd-choose">
                  <button type="button" className="btn primary w-prd-go" onClick={() => say(place === 'in' ? 'away' : 'home')}>
                    {m === own
                      ? t(place === 'in' ? 'presence.leave' : 'presence.back')
                      : t(place === 'in' ? 'presence.goes' : 'presence.comes', { name: m.name })}
                  </button>
                  {place === 'out' && (
                    <div className="w-prd-where" role="group" aria-label={t('presence.where', { name: m.name })}>
                      {WHERE.map((status) => (
                        <button
                          key={status}
                          type="button"
                          className="w-prd-chip"
                          aria-pressed={entry?.status === status}
                          onClick={() => say(entry?.status === status ? 'away' : status)}
                        >
                          <span aria-hidden>{PRESENCE_EMOJI[status]}</span> {t(`presence.status.${status}`)}
                        </button>
                      ))}
                    </div>
                  )}
                  {entry && (
                    <button type="button" className="w-prd-clear" onClick={() => say(null)}>
                      {t('presence.clear')}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
