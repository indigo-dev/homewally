import { AvatarStack } from '../components/Avatar';
import { GlyphIcon } from '../components/Icon';
import { vtItem } from '../lib/transition';
import type { DayTaskItem } from '../modules/dayProviders';
import type { Member } from '../types';
import { flightTarget } from './DayStack';
import { Swipeable } from './Swipeable';
import { t } from '../i18n';

/** One line of the list. Swiping it means the same as on the stack, the circle is the way without a swipe. */
export function TaskRow({
  item,
  meta,
  who,
  rightLabel,
  leftLabel,
  canSwipe,
  canCheck,
  completing,
  aside,
  teach,
  onDone,
  onLeft,
  onSwiped,
  onOpen,
}: {
  item: DayTaskItem;
  meta: string;
  who: Member[];
  rightLabel: string;
  leftLabel?: string;
  canSwipe: boolean;
  canCheck: boolean;
  completing: boolean;
  /** already put off */
  aside?: boolean;
  teach?: boolean;
  onDone: (item: DayTaskItem) => void;
  onLeft: (item: DayTaskItem) => void;
  onSwiped: () => void;
  onOpen: (item: DayTaskItem) => void;
}) {
  return (
    <div className="myday-swipe vt-item" data-swipe-stage style={vtItem(`md-${item.id}`)}>
      <div className="myday-swipe-behind" aria-hidden="true">
        <span>
          <GlyphIcon glyph="✓" name="wappCheck" /> {rightLabel}
        </span>
        {leftLabel && (
          <span>
            {leftLabel} <GlyphIcon glyph="☾" name="moon" />
          </span>
        )}
      </div>
      <Swipeable
        className={`myday-row ${aside ? 'is-aside' : ''} ${completing ? 'is-completing' : ''}`}
        onRight={canSwipe && !completing ? () => onDone(item) : undefined}
        onLeft={canSwipe && !completing && leftLabel ? () => onLeft(item) : undefined}
        stays={Boolean(item.review)}
        target={flightTarget}
        teach={teach}
        onSwiped={onSwiped}
      >
        {who.length > 0 && (
          <div className="myday-row-avatars">
            <AvatarStack members={who} size={26} />
          </div>
        )}
        <button type="button" className="myday-row-body" onClick={() => onOpen(item)}>
          <span className="myday-row-title">{item.title}</span>
          <span className="myday-row-meta">
            <GlyphIcon glyph={item.emoji} name={item.iconName} />
            <span className="myday-row-sub">{meta}</span>
          </span>
        </button>
        <button
          type="button"
          className={`myday-check ${completing ? 'is-completing is-checked' : ''}`}
          disabled={!canCheck || completing}
          style={item.objectColor && !completing ? { borderColor: item.objectColor } : undefined}
          aria-label={t(item.review ? 'myday.lookAria' : 'myday.completeAria', { title: item.title })}
          onClick={() => onDone(item)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 12.5l4 4 8-9" />
          </svg>
        </button>
      </Swipeable>
    </div>
  );
}
