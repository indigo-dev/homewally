import { useLayoutEffect, useRef } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { PRESENCE_EMOJI, placeOf, setMemberPresence, type FlatshareState } from '../lib/flatshare';
import { calm } from '../lib/flight';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import type { Member } from '../types';

const PLACES = ['in', 'out', null] as const;

/** Who is there: a tap on a head sends it through the door. The words below hold the finer answers. */
export function HomeHeads({
  residents,
  presence,
  onStatus,
}: {
  residents: readonly Member[];
  presence: FlatshareState['presence'];
  onStatus: (member: Member) => void;
}) {
  const root = useRef<HTMLElement>(null);
  const before = useRef(new Map<string, { x: number; y: number }>());
  const place = residents.map((m) => placeOf(presence[m.id]) ?? '-').join();

  // a head hops from where it was to where it is now
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const next = new Map<string, { x: number; y: number }>();
    for (const head of el.querySelectorAll<HTMLElement>('[data-head]')) {
      const id = head.dataset.head!;
      const at = { x: head.offsetLeft, y: head.offsetTop };
      const from = before.current.get(id);
      next.set(id, at);
      const dx = from ? from.x - at.x : 0;
      const dy = from ? from.y - at.y : 0;
      if ((!dx && !dy) || calm()) continue;
      head.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - (dy ? 20 : 0)}px)`, offset: 0.5 },
          { transform: 'none' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)' },
      );
    }
    before.current = next;
  }, [place]);

  return (
    <section ref={root} className="wg-card wg-home" aria-label={t('flatshare.presenceTitle')}>
      {PLACES.map((where) => {
        const here = residents.filter((m) => placeOf(presence[m.id]) === where);
        if (!where && !here.length) return null;
        return (
          <div key={where ?? 'none'} className={`wg-place is-${where ?? 'none'}`}>
            <h3>{t(where === 'in' ? 'flatshare.placeIn' : where === 'out' ? 'flatshare.placeOut' : 'flatshare.placeNone')}</h3>
            <div className="wg-heads">
              {here.map((m) => {
                const status = presence[m.id];
                return (
                  <div key={m.id} className="wg-head" data-head={m.id}>
                    <button
                      type="button"
                      className="wg-head-face"
                      aria-label={t(where === 'in' ? 'flatshare.goOut' : 'flatshare.comeHome', { name: m.name })}
                      onClick={() => {
                        haptic('tap');
                        playSound('shopPop');
                        setMemberPresence(m.id, where === 'in' ? 'away' : 'home');
                      }}
                    >
                      <Avatar member={m} size={48} ring={false} />
                    </button>
                    <button type="button" className="wg-presence-card" aria-haspopup="dialog" onClick={() => onStatus(m)}>
                      <strong>{m.name}</strong>
                      <span className="wg-presence-cur">
                        {status ? (
                          <>
                            <span aria-hidden>{PRESENCE_EMOJI[status]}</span> {t(`flatshare.presence.${status}`)}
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
