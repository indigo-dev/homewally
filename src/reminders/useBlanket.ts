import { useEffect, useRef } from 'react';
import { haptic } from '../lib/haptics';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where the blanket begins inside a cell; above it only heads look out. */
const EDGE = 62;
/** How far the cloth rises over the edge when it is fully up. */
const RIDGE = 52;
/** What is left of the cloth below the edge when it is fully up. */
const HEM = 12;
/** Pulled this far, the blanket has given everything away and the profile opens. */
const PULL_OPEN = 110;
const HELD_MS = 5000;
const SHY_MS = 1300;

interface Cell {
  el: HTMLElement;
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 0…1: how high the cloth hangs at a distance from the finger. Flat on top, so one cell opens fully and the neighbours a little. */
export const liftAt = (distance: number, width: number) => Math.exp(-((distance / Math.max(120, width * 0.78)) ** 4));

/** Outline of the cloth over one cell, in pixels from the edge of the blanket. */
export function clothShape(from: number, width: number, height: number, finger: number, lift: number, reach: number): string {
  const steps = 12;
  const top: string[] = [];
  const hem: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (width * i) / steps;
    const up = lift * liftAt(from + x - finger, reach);
    top.push(`${x.toFixed(1)}px ${(-up * RIDGE).toFixed(1)}px`);
    hem.unshift(`${x.toFixed(1)}px ${(height - up * (height - HEM)).toFixed(1)}px`);
  }
  return `polygon(${[...top, ...hem].join(', ')})`;
}

/**
 * The blanket over the sleepers can be lifted: pull it up, stroke along it or tap.
 * Looking changes nothing. Everything runs on the elements themselves, so a stroke never renders React.
 */
function createBlanket(bed: HTMLElement, open: (id: string) => void) {
  const s = {
    cells: [] as Cell[],
    row: -1,
    lift: 0,
    speed: 0,
    goal: 0,
    x: 0,
    goalX: 0,
    frame: 0,
    timer: 0,
    held: null as string | null,
    shy: null as string | null,
    grab: null as { pointer: number; x: number; y: number; pit: boolean; moving: boolean } | null,
    swallowClick: false,
  };

  const paint = () => {
    for (const cell of s.cells) {
      const near = cell.top === s.row ? s.lift * liftAt(cell.left + cell.width / 2 - s.x, cell.width) : 0;
      const { style } = cell.el;
      if (cell.top !== s.row || s.lift < 0.004) {
        for (const name of ['--lift', '--cloth', '--tail']) style.removeProperty(name);
        delete cell.el.dataset.lifted;
        continue;
      }
      style.setProperty('--lift', Math.min(1, near).toFixed(3));
      style.setProperty('--cloth', clothShape(cell.left, cell.width + 1, cell.height - EDGE, s.x, s.lift, cell.width));
      cell.el.dataset.lifted = '';
      // The empty cloth after the last sleeper hangs on to it.
      if (cell === s.cells.at(-1)) {
        const end = cell.left + cell.width;
        style.setProperty('--tail', clothShape(end, 400, cell.height - EDGE, s.x, s.lift, cell.width).replace(/400\.0px/g, '300vw'));
      }
    }
  };

  const run = () => {
    if (prefersReducedMotion()) {
      s.lift = s.goal;
      s.x = s.goalX;
      paint();
      return;
    }
    if (s.frame) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      // Going up it follows the hand, coming down it settles like cloth.
      const [pull, drag] = s.goal > 0 ? [420, 34] : [150, 19];
      s.speed += ((s.goal - s.lift) * pull - s.speed * drag) * dt;
      s.lift = Math.max(0, s.lift + s.speed * dt);
      s.x += (s.goalX - s.x) * Math.min(1, dt * 22);
      const still = Math.abs(s.goal - s.lift) < 0.003 && Math.abs(s.speed) < 0.02 && Math.abs(s.goalX - s.x) < 0.5;
      if (still) {
        s.lift = s.goal;
        s.speed = 0;
      }
      paint();
      s.frame = still ? 0 : requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  };

  const drop = () => {
    clearTimeout(s.timer);
    s.goal = 0;
    s.held = null;
    for (const cell of s.cells) delete cell.el.dataset.awoken;
    run();
  };

  const measure = () => {
    s.cells = [...bed.children].map((child) => {
      const el = child as HTMLElement;
      return {
        el,
        id: el.dataset.sleeper ?? '',
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
      };
    });
  };

  /** Another row starts from scratch, along the same row the bulge wanders. */
  const moveTo = (row: number, x: number) => {
    if (s.row !== row || s.lift < 0.05) {
      s.lift = 0;
      s.speed = 0;
      paint();
      s.x = x;
    }
    s.row = row;
    s.goalX = x;
  };

  /** On touch, scrolling wins, unless the pull starts at the heads or there is nothing left to scroll. */
  const mayLift = (dx: number, up: number, pit: boolean) => {
    if (Math.abs(dx) > Math.abs(up)) return true;
    const scroller = bed.closest('.rm-scroll');
    const atEnd = !scroller || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
    return up > 0 && (pit || atEnd);
  };
  const onTouchMove = (e: TouchEvent) => {
    const { grab } = s;
    if (!grab || !e.cancelable) return;
    const touch = e.touches[0];
    if (grab.moving || mayLift(touch.clientX - grab.x, grab.y - touch.clientY, grab.pit)) e.preventDefault();
  };

  function onPointerDown(e: PointerEvent) {
    s.swallowClick = false;
    if (!e.isPrimary || e.button !== 0) return;
    s.grab = { pointer: e.pointerId, x: e.clientX, y: e.clientY, pit: !!(e.target as Element).closest('.rm-pit'), moving: false };
  }
  function onPointerMove(e: PointerEvent) {
    const { grab } = s;
    if (!grab || grab.pointer !== e.pointerId) return;
    const box = bed.getBoundingClientRect();
    const dx = e.clientX - grab.x;
    const up = grab.y - e.clientY;
    if (!grab.moving) {
      if (Math.hypot(dx, up) < 8) return;
      if (e.pointerType === 'touch' && !mayLift(dx, up, grab.pit)) {
        s.grab = null;
        return;
      }
      measure();
      const y = grab.y - box.top;
      const row = s.cells.find((c) => y >= c.top && y <= c.top + c.height)?.top;
      if (row === undefined) {
        s.grab = null;
        return;
      }
      grab.moving = true;
      s.swallowClick = true;
      clearTimeout(s.timer);
      s.held = null;
      bed.setPointerCapture?.(e.pointerId);
      moveTo(row, e.clientX - box.left);
    }
    s.goalX = e.clientX - box.left;
    s.goal = Math.min(1, Math.max(0, Math.min(1, Math.abs(dx) / 40) + up / 80));
    run();
    if (up >= PULL_OPEN) {
      const cell = s.cells.find((c) => c.top === s.row && s.goalX >= c.left && s.goalX < c.left + c.width);
      if (!cell) return;
      s.grab = null;
      haptic('tap');
      drop();
      open(cell.id);
    }
  }
  function onPointerEnd(e: PointerEvent) {
    const { grab } = s;
    if (!grab || grab.pointer !== e.pointerId) return;
    s.grab = null;
    if (!grab.moving) return;
    drop();
    // Only the click that belongs to this stroke is swallowed, never the next tap or key.
    setTimeout(() => (s.swallowClick = false), 50);
  }
  function onClickCapture(e: MouseEvent) {
    if (!s.swallowClick) return;
    s.swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }
  /** The first tap looks under the blanket, the second opens the profile. */
  function tap(id: string) {
    if (s.held === id) {
      drop();
      open(id);
      return;
    }
    for (const cell of s.cells) delete cell.el.dataset.awoken;
    measure();
    const cell = s.cells.find((c) => c.id === id);
    if (!cell) return;
    clearTimeout(s.timer);
    moveTo(cell.top, cell.left + cell.width / 2);
    s.goal = 1;
    s.held = id;
    // Once in a while somebody wakes up and pulls the blanket back. Never the same one twice in a row.
    const shy = s.shy !== id && !prefersReducedMotion() && Math.random() < 0.07;
    s.shy = shy ? id : null;
    if (shy) cell.el.dataset.awoken = '';
    s.timer = window.setTimeout(drop, shy ? SHY_MS : HELD_MS);
    haptic('tap');
    run();
  }

  const abort = new AbortController();
  const { signal } = abort;
  bed.addEventListener('pointerdown', onPointerDown, { signal });
  bed.addEventListener('pointermove', onPointerMove, { signal });
  bed.addEventListener('pointerup', onPointerEnd, { signal });
  bed.addEventListener('pointercancel', onPointerEnd, { signal });
  bed.addEventListener('click', onClickCapture, { signal, capture: true });
  bed.addEventListener('touchmove', onTouchMove, { signal, passive: false });
  return {
    tap,
    destroy() {
      abort.abort();
      cancelAnimationFrame(s.frame);
      clearTimeout(s.timer);
    },
  };
}

export function useBlanket(onOpen: (id: string) => void) {
  const bed = useRef<HTMLUListElement>(null);
  const blanket = useRef<ReturnType<typeof createBlanket>>(undefined);
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });
  useEffect(() => {
    if (!bed.current) return;
    const made = createBlanket(bed.current, (id) => open.current(id));
    blanket.current = made;
    return () => made.destroy();
  }, []);
  return { bed, tap: (id: string) => blanket.current?.tap(id) };
}
