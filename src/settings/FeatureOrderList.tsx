import type { ReactNode } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Switch } from './controls';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { t } from '../i18n';
import { useVerticalReorder } from './useVerticalReorder';
import './feature-order.css';

export interface FeatureOrderItem<T extends string> {
  id: T;
  label: string;
  hint?: string;
  icon: ReactNode;
  basic?: boolean;
  enabled: boolean;
}

/**
 * Reusable reorderable list for modular Wapp features (Basic vs. Advanced).
 * Mirrors `MiniAppsTab` drag-and-drop & up/down ordering; the first enabled
 * feature automatically acts as the Wapp's start view. Without `onToggle` it only
 * sorts (e.g. the pantry departments): no switches, no start view.
 */
export function FeatureOrderList<T extends string>({
  items,
  ariaLabel,
  onToggle,
  onMoveBy,
  onMoveTo,
}: {
  items: readonly FeatureOrderItem<T>[];
  ariaLabel: string;
  onToggle?: (id: T, enabled: boolean) => void;
  onMoveBy: (id: T, by: -1 | 1) => void;
  onMoveTo: (id: T, toIndex: number) => void;
}) {
  const ids = items.map((item) => item.id);
  const firstEnabledId = items.find((item) => item.basic || item.enabled)?.id;
  const { shifting, setRowRef, onDragStart, onDragMove, finishDrag, rowOffset } = useVerticalReorder({
    ids,
    cssVar: '--feat-row-drag',
    scrollerSelector: '.settings-body, .modal-body',
    onCommit: onMoveTo,
  });

  const move = (id: T, index: number, by: -1 | 1) => {
    if (index + by < 0 || index + by >= ids.length) return;
    onMoveBy(id, by);
    haptic('tap');
    playSound('shopPop');
  };

  return (
    <ul className={`feat-order-list${shifting ? ' sorting' : ''}`} aria-label={ariaLabel}>
      {items.map((item, index) => {
        const active = item.basic || item.enabled;
        const isStart = !!onToggle && item.id === firstEnabledId;
        const dragging = shifting?.id === item.id;
        const offset = rowOffset(item.id, index);
        return (
          <li
            key={item.id}
            ref={setRowRef(item.id)}
            className={`feat-order-row${dragging ? ' dragging' : ''}${active ? '' : ' is-off'}`}
            style={offset ? { translate: `0 ${offset}px` } : undefined}
          >
            <button
              type="button"
              className="feat-order-grip"
              aria-label={t('settings.miniApps.dragHint', { name: item.label })}
              disabled={ids.length < 2}
              onPointerDown={(event) => onDragStart(event, item.id, index)}
              onPointerMove={onDragMove}
              onPointerUp={(event) => finishDrag(event, true)}
              onPointerCancel={(event) => finishDrag(event, false)}
              onLostPointerCapture={(event) => finishDrag(event, false)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.preventDefault();
                move(item.id, index, event.key === 'ArrowUp' ? -1 : 1);
              }}
            >
              <GlyphIcon glyph="⠿" name="wappGrip" />
            </button>

            <span className="feat-order-icon" aria-hidden>
              {item.icon}
            </span>

            <div className="feat-order-main">
              <div className="feat-order-title-row">
                <strong>{item.label}</strong>
                {item.basic && <span className="feat-order-badge basic">{t('settings.features.basicBadge')}</span>}
                {isStart && <span className="feat-order-badge start">{t('settings.features.startViewBadge')}</span>}
              </div>
              {item.hint && <small>{item.hint}</small>}
            </div>

            <div className="feat-order-controls">
              <div className="feat-order-arrows">
                <button
                  type="button"
                  className="feat-order-step"
                  aria-label={`${item.label}: ${t('settings.miniApps.moveUp')}`}
                  disabled={index === 0}
                  onClick={() => move(item.id, index, -1)}
                >
                  <GlyphIcon glyph="↑" name="wappUp" />
                </button>
                <button
                  type="button"
                  className="feat-order-step"
                  aria-label={`${item.label}: ${t('settings.miniApps.moveDown')}`}
                  disabled={index === items.length - 1}
                  onClick={() => move(item.id, index, 1)}
                >
                  <GlyphIcon glyph="↓" name="wappDown" />
                </button>
              </div>
              {onToggle && (
                <Switch
                  checked={active}
                  disabled={item.basic}
                  label={item.label}
                  onChange={(v) => {
                    haptic('tap');
                    onToggle(item.id, v);
                  }}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
