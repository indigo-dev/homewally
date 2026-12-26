import { useEffect, useRef, useState, type PointerEvent as RowPointerEvent } from 'react';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';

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

export interface VerticalReorderShift<T extends string> {
  id: T;
  from: number;
  target: number;
  rowStep: number;
}

/**
 * Shared pointer drag-and-drop vertical list reordering hook used by `FeatureOrderList` and `MiniAppsTab`.
 * Handles pointer capture, edge auto-scrolling inside `.settings-body`/`.modal-body`, rAF throttling,
 * haptic feedback, and smooth CSS-variable + sibling-shift offsets.
 */
export function useVerticalReorder<T extends string>({
  ids,
  cssVar,
  scrollerSelector,
  onCommit,
}: {
  ids: readonly T[];
  cssVar: string;
  scrollerSelector: string;
  onCommit: (id: T, toIndex: number) => void;
}) {
  const rowRefs = useRef(new Map<T, HTMLLIElement>());
  const drag = useRef<DragState<T> | null>(null);
  const frame = useRef<number | null>(null);
  const [shifting, setShifting] = useState<VerticalReorderShift<T> | null>(null);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const setRowRef = (id: T) => (node: HTMLLIElement | null) => {
    if (node) rowRefs.current.set(id, node);
    else rowRefs.current.delete(id);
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
    if (row) row.style.setProperty(cssVar, `${dy}px`);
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

  const onDragStart = (event: RowPointerEvent<HTMLButtonElement>, id: T, from: number) => {
    if (event.button !== 0 || drag.current || ids.length < 2) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    const boxes = ids.map((item) => rowRefs.current.get(item)!.getBoundingClientRect());
    const scroller = event.currentTarget.closest<HTMLElement>(scrollerSelector);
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
    rowRefs.current.get(current.id)?.style.removeProperty(cssVar);
    setShifting(null);
    if (commit && current.target !== current.from) {
      onCommit(current.id, current.target);
      playSound('shopPop');
    }
  };

  const rowOffset = (id: T, index: number): number => {
    if (!shifting || shifting.id === id) return 0;
    if (index > shifting.from && index <= shifting.target) return -shifting.rowStep;
    if (index < shifting.from && index >= shifting.target) return shifting.rowStep;
    return 0;
  };

  return { shifting, setRowRef, onDragStart, onDragMove, finishDrag, rowOffset };
}
