import { Avatar } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import type { DayTaskItem } from '../modules/dayProviders';
import type { Member } from '../types';
import { t } from '../i18n';

/** Everybody's stack in small. A tap opens that person's day. */
export function PersonPiles({ members, items, onOpen }: { members: Member[]; items: DayTaskItem[]; onOpen: (id: string) => void }) {
  return (
    <div className="myday-piles">
      {members.map((member) => {
        const own = items.filter((item) => item.memberIds.includes(member.id));
        const top = own[0];
        return (
          <button
            key={member.id}
            type="button"
            className={`myday-mini ${top ? '' : 'is-free'}`}
            style={{ ['--edges' as string]: Math.min(2, Math.max(0, own.length - 1)) }}
            onClick={() => onOpen(member.id)}
          >
            <span className="myday-mini-head">
              <Avatar member={member} size={36} ring={false} />
              <strong>{member.name}</strong>
              {top && (
                <span className="myday-mini-count" aria-label={t('myday.left', { n: own.length })}>
                  {own.length}
                </span>
              )}
            </span>
            <span className="myday-mini-pile">
              <span className="myday-mini-card" key={top?.id ?? 'free'}>
                {top ? (
                  <>
                    <span className="myday-tile" aria-hidden="true">
                      <GlyphIcon glyph={top.emoji} name={top.iconName} />
                    </span>
                    <span className="myday-mini-title">{top.title}</span>
                  </>
                ) : (
                  <span className="myday-mini-title">{t('myday.free')}</span>
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
