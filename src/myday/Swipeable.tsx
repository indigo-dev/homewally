import {
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
  type PointerEvent as RPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { calm } from '../lib/flight';

export type SwipeDir = 'left' | 'right';
export interface SwipeHandle {
  /** the same way out as a swipe, for the buttons */
  go: (dir: SwipeDir) => void;
}

const FAR = 84;
const FLING = 0.55;
const FLIGHT = 460;

/** What stands around the card shows where it would go. */
const light = (el: HTMLElement, dir: SwipeDir | null) => {
  const stage = el.closest<HTMLElement>('[data-swipe-stage]');
  if (!stage) return;
  if (dir) stage.dataset.dir = dir;
  else delete stage.dataset.dir;
};

/** A copy flies on, so that the next card can already move up. */
function flyAway(el: HTMLElement, dir: SwipeDir, target: Element | null) {
  const box = el.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const left = box.left + box.width / 2 - w / 2;
  const top = box.top + box.height / 2 - h / 2;
  const from = el.style.transform.match(/rotate\([^)]*\)/)?.[0] ?? 'rotate(0deg)';
  const ghost = el.cloneNode(true) as HTMLElement;
  ghost.classList.add('myday-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px`, transform: 'none' });
  document.body.append(ghost);
  const to = target?.getBoundingClientRect();
  const x = to ? to.left + to.width / 2 - left - w / 2 : dir === 'right' ? window.innerWidth : -window.innerWidth;
  const y = to ? to.top + to.height / 2 - top - h / 2 : 0;
  const small = Math.min(0.5, 30 / h);
  const flight = ghost.animate(
    [
      { transform: from, opacity: 1 },
      {
        transform: `translate(${x * 0.5}px, ${y * 0.35 - 40}px) rotate(${dir === 'right' ? 8 : -8}deg) scale(0.7)`,
        opacity: 1,
        offset: 0.5,
      },
      { transform: `translate(${x}px, ${y}px) scale(${small})`, opacity: 0.4 },
    ],
    { duration: FLIGHT, easing: 'cubic-bezier(0.35, 0.1, 0.3, 1)' },
  );
  flight.onfinish = flight.oncancel = () => ghost.remove();
}

/**
 * Something to push aside: right for done, left for later. It follows the finger, springs back when let go
 * too early and flies on when thrown. Everything it does is also reachable through a button.
 */
export function Swipeable({
  ref,
  className,
  style,
  onLeft,
  onRight,
  stays,
  free,
  target,
  teach,
  onSwiped,
  children,
}: {
  ref?: Ref<SwipeHandle>;
  className: string;
  style?: CSSProperties;
  onLeft?: () => void;
  onRight?: () => void;
  /** to the right only opens something: the card springs back */
  stays?: boolean;
  /** also follows up and down */
  free?: boolean;
  /** selector of the place it flies to */
  target: (dir: SwipeDir) => string;
  /** shows the gesture once, shortly after it appears */
  teach?: boolean;
  /** a real swipe, not a button */
  onSwiped?: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; when: number; dx: number; dy: number; on: boolean } | null>(null);
  const frame = useRef(0);
  const moved = useRef(false);
  const lesson = useRef<(() => void) | null>(null);

  const go = (dir: SwipeDir) => {
    const el = box.current;
    const act = dir === 'right' ? onRight : onLeft;
    if (!el || !act || el.style.visibility === 'hidden') return;
    lesson.current?.();
    light(el, null);
    if ((dir === 'right' && stays) || calm()) {
      el.style.transform = '';
      act();
      return;
    }
    flyAway(el, dir, document.querySelector(target(dir)));
    el.style.visibility = 'hidden';
    el.style.transform = '';
    // Still there afterwards (it could not be saved): show it again.
    window.setTimeout(() => {
      el.style.visibility = '';
    }, FLIGHT + 120);
    act();
  };
  useImperativeHandle(ref, () => ({ go }));

  useEffect(() => {
    const el = box.current;
    if (!teach || !el || calm()) return;
    const timers: number[] = [];
    let show: Animation | undefined;
    const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const stop = () => {
      timers.forEach((id) => window.clearTimeout(id));
      show?.cancel();
      light(el, null);
      lesson.current = null;
    };
    lesson.current = stop;
    at(900, () => {
      const step = (x: number, offset: number) => ({
        transform: `translateX(${x}px) rotate(${x * 0.05}deg)`,
        offset,
        easing: 'ease-in-out',
      });
      show = el.animate([step(0, 0), step(34, 0.22), step(34, 0.34), step(0, 0.5), step(-34, 0.7), step(-34, 0.82), step(0, 1)], {
        duration: 1900,
      });
      at(330, () => light(el, 'right'));
      at(800, () => light(el, null));
      at(1230, () => light(el, 'left'));
      at(1640, () => light(el, null));
    });
    return stop;
  }, [teach]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    moved.current = false;
    if (e.button !== 0 || !e.isPrimary || !(onLeft || onRight)) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, when: e.timeStamp, dx: 0, dy: 0, on: false };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = box.current;
    if (!d || !el || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x;
    d.dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(d.dx) < 7) return;
      d.on = moved.current = true;
      lesson.current?.();
      // Only now: before this it could still be a tap on a button inside.
      el.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
      el.classList.add('is-held');
    }
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const allowed = d.dx > 0 ? onRight : onLeft;
      const x = allowed ? d.dx : d.dx * 0.18;
      el.style.transform = `translate(${x}px, ${free ? d.dy : 0}px) rotate(${free ? x * 0.05 : 0}deg)`;
      light(el, allowed && Math.abs(x) > 30 ? (x > 0 ? 'right' : 'left') : null);
    });
  };
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = box.current;
    if (!d || !el || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    cancelAnimationFrame(frame.current);
    el.classList.remove('is-held');
    const far = Math.abs(d.dx);
    const dir: SwipeDir = d.dx > 0 ? 'right' : 'left';
    const thrown = far > 34 && far / Math.max(1, e.timeStamp - d.when) > FLING;
    if (e.type === 'pointerup' && (far > FAR || thrown) && (dir === 'right' ? onRight : onLeft)) {
      el.style.transition = '';
      onSwiped?.();
      go(dir);
      return;
    }
    light(el, null);
    el.style.transition = 'transform 0.35s cubic-bezier(0.3, 1.7, 0.5, 1)';
    el.style.transform = '';
  };

  return (
    <div
      ref={box}
      className={`myday-swipeable ${className}`}
      style={style}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        if (!moved.current) return;
        moved.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}
