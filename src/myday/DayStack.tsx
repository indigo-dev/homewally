import { useRef, type ReactNode } from 'react';
import { GlyphIcon, type IconName } from '../components/Icon';
import { Swipeable, type SwipeDir, type SwipeHandle } from './Swipeable';
import { t } from '../i18n';

export interface StackCard {
  key: string;
  /** what lies on it; only the top card can be used */
  face: ReactNode;
  /** first or last card of the day: any way out is right */
  opener?: string;
  left?: { label: string; run: () => void };
  right: { label: string; run: () => void; opens?: boolean };
}

export const flightTarget = (dir: SwipeDir) => (dir === 'right' ? '[data-day-now]' : '[data-day-later]');

function Side({ dir, glyph, name, label, onClick }: { dir: SwipeDir; glyph: string; name: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className={`myday-side is-${dir}`} onClick={onClick}>
      <span className="myday-side-dot" aria-hidden="true">
        <GlyphIcon glyph={glyph} name={name} />
      </span>
      <span>{label}</span>
    </button>
  );
}

/** One thing at a time. The two places beside the card are buttons and show where a swipe leads. */
export function DayStack({ cards, teach, onSwiped }: { cards: StackCard[]; teach: boolean; onSwiped: () => void }) {
  const hand = useRef<SwipeHandle>(null);
  const top = cards[0];
  if (!top) return null;
  return (
    <div className={`myday-stack ${top.opener ? 'is-opener' : ''}`} data-swipe-stage>
      {top.left && <Side dir="left" glyph="☾" name="moon" label={top.left.label} onClick={() => hand.current?.go('left')} />}
      <div className="myday-pile">
        {cards
          .slice(0, 3)
          .map((card, depth) => (
            <div
              key={card.key}
              className="myday-slot"
              style={{ ['--depth' as string]: depth, zIndex: 3 - depth }}
              inert={depth > 0}
              aria-hidden={depth > 0 || undefined}
            >
              <Swipeable
                ref={depth === 0 ? hand : undefined}
                className="myday-card"
                free
                onRight={card.right.run}
                onLeft={card.opener ? card.right.run : card.left?.run}
                stays={card.right.opens}
                target={flightTarget}
                teach={teach && depth === 0}
                onSwiped={onSwiped}
              >
                {card.face}
              </Swipeable>
            </div>
          ))
          .reverse()}
      </div>
      {top.opener ? (
        <button type="button" className="btn primary myday-opener" onClick={() => hand.current?.go('right')}>
          {top.opener}
        </button>
      ) : (
        <Side
          dir="right"
          glyph={top.right.opens ? '›' : '✓'}
          name={top.right.opens ? 'forward' : 'wappCheck'}
          label={top.right.label}
          onClick={() => hand.current?.go('right')}
        />
      )}
      <span className="visually-hidden" aria-live="polite">
        {t('myday.cardsLeft', { n: cards.length })}
      </span>
    </div>
  );
}
