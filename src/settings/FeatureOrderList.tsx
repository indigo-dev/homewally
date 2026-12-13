import { useEffect, useRef, useState, type PointerEvent as RowPointerEvent } from 'react';
import { GlyphIcon } from '../components/Icon';
import { Switch } from './controls';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { t } from '../i18n';
import './feature-order.css';

export interface FeatureOrderItem<T extends string> {
  id: T;
  label: string;
  hint?: string;
  icon: string;
  basic?: boolean;
  enabled: boolean;
}

interface DragState<T extends string> {
  id: T;
  pointerId: number;
  startY: number;
  lastY: number;
  from: number;
  target: number;
  midpoints: number[];
  rowStep: number;
  scroller: HTMLElement | null;
  scrollStart: number;
  edgeTop: number;
  edgeBottom: number;
}

/**
 * Reusable reorderable list for modular Wapp features (Basic vs. Advanced).
 * Mirrors `MiniAppsTab` drag-and-drop & up/down ordering; the first enabled
 * feature automatically acts as the Wapp's start view.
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
  onToggle: (id: T, enabled: boolean) => void;
  onMoveBy: (id: T, by: -1 | 1) => void;
  onMoveTo: (id: T, toIndex: number) => void;
}) {
  const ids = items.map((item) => item.id);
  const firstEnabledId = items.find((item) => item.basic || item.enabled)?.id;

  const rowRefs = useRef(new Map<T, HTMLLIElement>());
  const drag = useRef<DragState<T> | null>(null);
  const frame = useRef<number | null>(null);
  const [shifting, setShifting] = useState<{ id: T; from: number; target: number; rowStep: number } | null>(null);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const move = (id: T, index: number, by: -1 | 1) => {
    if (index + by < 0 || index + by >= ids.length) return;
    onMoveBy(id, by);
    haptic('tap');
    playSound('shopPop');
  };

  const onDragStart = (event: RowPointerEvent<HTMLButtonElement>, id: T, from: number) => {
    if (event.button !== 0 || drag.current || ids.length < 2) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    const boxes = ids.map((item) => rowRefs.current.get(item)!.getBoundingClientRect());
    const scroller = event.currentTarget.closest<HTMLElement>('.settings-body, .modal-body');
    const bounds = scroller?.getBoundingClientRect();
    const edgeTop = (bounds?.top ?? 0) + 52;
    const edgeBottom = (bounds?.bottom ?? window.innerHeight) - 52;
    const startY = event.clientY;
    drag.current = {
      id,
      pointerId: event.pointerId,
      startY,
      lastY: startY,
      from,
      target: from,
      midpoints: boxes.map((box) => box.top + box.height / 2),
      rowStep: boxes.length > 1 ? boxes[1].top - boxes[0].top : boxes[0].height,
      scroller,
      scrollStart: scroller?.scrollTop ?? 0,
      edgeTop,
      edgeBottom,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    haptic('tap');
    setShifting({ id, from, target: from, rowStep: drag.current.rowStep });
  };

  const updateDrag = () => {
    frame.current = null;
    const current = drag.current;
    if (!current) return;
    const { scroller, lastY, edgeTop, edgeBottom } = current;
    const scrollBefore = scroller?.scrollTop ?? 0;
    if (scroller) {
      if (lastY < edgeTop) scroller.scrollTop -= Math.min(20, (edgeTop - lastY) / 4);
      else if (lastY > edgeBottom) scroller.scrollTop += Math.min(20, (lastY - edgeBottom) / 4);
    }
    const scrollNow = scroller?.scrollTop ?? 0;
    const dy = lastY - current.startY + scrollNow - current.scrollStart;
    const row = rowRefs.current.get(current.id);
    if (row) row.style.setProperty('--feat-row-drag', `${dy}px`);
    const center = current.midpoints[current.from] + dy;
    let target = current.from;
    for (let i = 0; i < current.midpoints.length; i++) {
      if (i < current.from && center < current.midpoints[i]) {
        target = i;
        break;
      }
      if (i > current.from && center > current.midpoints[i]) target = i;
    }
    if (target !== current.target) {
      current.target = target;
      setShifting({ id: current.id, from: current.from, target, rowStep: current.rowStep });
      haptic('tap');
    }
    if (scrollNow !== scrollBefore) frame.current = requestAnimationFrame(updateDrag);
  };

  const onDragMove = (event: RowPointerEvent<HTMLButtonElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current.lastY = event.clientY;
    if (frame.current === null) frame.current = requestAnimationFrame(updateDrag);
  };

  const finishDrag = (event: RowPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (commit) {
      current.lastY = event.clientY;
      updateDrag();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    }
    frame.current = null;
    drag.current = null;
    rowRefs.current.get(current.id)?.style.removeProperty('--feat-row-drag');
    setShifting(null);
    if (commit && current.target !== current.from) {
      onMoveTo(current.id, current.target);
      playSound('shopPop');
    }
  };

  return (
    <ul className={`feat-order-list${shifting ? ' sorting' : ''}`} aria-label={ariaLabel}>
      {items.map((item, index) => {
        const active = item.basic || item.enabled;
        const isStart = item.id === firstEnabledId;
        const dragging = shifting?.id === item.id;
        let offset = 0;
        if (!dragging && shifting) {
          if (index > shifting.from && index <= shifting.target) offset = -shifting.rowStep;
          else if (index < shifting.from && index >= shifting.target) offset = shifting.rowStep;
        }
        return (
          <li
            key={item.id}
            ref={(node) => {
              if (node) rowRefs.current.set(item.id, node);
              else rowRefs.current.delete(item.id);
            }}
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
              <Switch
                checked={active}
                disabled={item.basic}
                label={item.label}
                onChange={(v) => {
                  haptic('tap');
                  onToggle(item.id, v);
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
