import { useRef } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { haptic } from '../lib/haptics';
import { useHops } from '../lib/hops';
import { playSound } from '../lib/sounds';
import type { Presence } from '../modules/dataSources';
import { PRESENCE_EMOJI, placeOf } from '../modules/presence';
import type { Member } from '../types';

const PLACES = ['in', 'out', null] as const;

/** Who is there: a tap on a head sends it through the door. The words below hold the finer answers. */
export function HomeHeads({
  residents,
  presence: { entries, set },
  onStatus,
}: {
  residents: readonly Member[];
  presence: Presence;
  onStatus: (member: Member) => void;
}) {
  const root = useRef<HTMLElement>(null);
  const place = residents.map((m) => placeOf(entries[m.id]?.status) ?? '-').join();

  useHops(root, place);

  return (
    <section ref={root} className="wg-card wg-home" aria-label={t('flatshare.presenceTitle')}>
      {PLACES.map((where) => {
        const here = residents.filter((m) => placeOf(entries[m.id]?.status) === where);
        if (!where && !here.length) return null;
        return (
          <div key={where ?? 'none'} className={`wg-place is-${where ?? 'none'}`}>
            <h3>{t(where === 'in' ? 'flatshare.placeIn' : where === 'out' ? 'flatshare.placeOut' : 'flatshare.placeNone')}</h3>
            <div className="wg-heads">
              {here.map((m) => {
                const status = entries[m.id]?.status;
                return (
                  <div key={m.id} className="wg-head" data-head={m.id}>
                    <button
                      type="button"
                      className="wg-head-face"
                      aria-label={t(where === 'in' ? 'flatshare.goOut' : 'flatshare.comeHome', { name: m.name })}
                      onClick={() => {
                        haptic('tap');
                        playSound('shopPop');
                        set(m.id, where === 'in' ? 'away' : 'home');
                      }}
                    >
                      <Avatar member={m} size={48} ring={false} />
                    </button>
                    <button type="button" className="wg-presence-card" aria-haspopup="dialog" onClick={() => onStatus(m)}>
                      <strong>{m.name}</strong>
                      <span className="wg-presence-cur">
                        {status ? (
                          <>
                            <span aria-hidden>{PRESENCE_EMOJI[status]}</span> {t(`presence.status.${status}`)}
                          </>
                        ) : (
                          t('flatshare.noStatus')
                        )}
                      </span>
                    </button>
                  </div>
                );
              })}
              {!here.length && <span className="muted wg-nobody">{t(where === 'in' ? 'flatshare.nobodyIn' : 'flatshare.nobodyOut')}</span>}
            </div>
          </div>
        );
      })}
    </section>
  );
}
