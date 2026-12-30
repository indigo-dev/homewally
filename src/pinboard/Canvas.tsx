import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { Member } from '../types';
import type { PinboardNote as Todo } from '../lib/pinboard';

import {
  adjustPosition,
  fitPosition,
  noteWidth,
  noteHeight,
  clampSize,
  NOTE_H,
  NOTE_W,
  PAD,
  type Gesture,
  type Live,
  type Positions,
} from './layout';
import { Note } from './Note';
import { createLightField, type Box, type LightField } from './lightField';
import { glideAt, glideMs, glidePath, tiltOf, waveReach, type Point } from './motion';
import { takeNewNotes } from './newNotes';
import { calm } from '../lib/flight';
import { useLifeSign } from '../lib/useLifeSign';
import { t as tr } from '../i18n';

/** A new note: its edge grows evenly from thin to thick, then lights up three times. */
const BIRTH_MS = 3000;
const BIRTH_FLASHES = [0.4, 0.58, 0.76];
/** A finger that rested this long before letting go did not throw. */
const REST_MS = 70;

const boxOf = (p: Pick<Live, 'x' | 'y' | 'size'>): Box => ({ x: p.x, y: p.y, w: noteWidth(p.size), h: noteHeight(p.size) });

export function Canvas({
  visible: items,
  positions,
  width,
  reveal,
  membersOf,
  today,
  filtered = false,
  onShowAll,
  onOpen,
  onToggle,
  completingIds,
  patchMany,
}: {
  positions: Positions;
  width: number;
  reveal?: { id: string };
  visible: Todo[];
  membersOf: (t: Todo) => Member[];
  today: Date;
  filtered?: boolean;
  onShowAll?: () => void;
  onOpen: (t: Todo) => void;
  onToggle: (t: Todo) => void;
  completingIds?: ReadonlySet<string>;
  patchMany: (p: Positions) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<LightField | null>(null);
  /** speed of the held note in px/ms */
  const speed = useRef<Point & { at: number }>({ x: 0, y: 0, at: 0 });
  const glide = useRef<{ id: string; path: Point[]; start: number; anims: Animation[] } | null>(null);
  const visible = useMemo(() => items.map((t) => ({ ...t, ...positions[t.id] })), [items, positions]);
  const [live, setLive] = useState<Live | null>(null);
  const liveRef = useRef<Live | null>(null);
  const rafRef = useRef<number | null>(null);
  const wheelTimerRef = useRef<number | null>(null);
  const wheelPendingRef = useRef<Record<string, number>>({});
  const gesture = useRef<Gesture | null>(null);
  const visibleRef = useRef(visible);
  useLayoutEffect(() => {
    visibleRef.current = visible;
  });

  useLayoutEffect(() => {
    if (!skyRef.current || !ref.current) return;
    const field = createLightField(skyRef.current, ref.current);
    fieldRef.current = field;
    return () => {
      field.destroy();
      fieldRef.current = null;
    };
  }, []);

  const posOf = (t: Todo): Live => ({ id: t.id, x: t.x ?? 0, y: t.y ?? 0, size: t.size ?? 1, z: t.z ?? 0 });
  const slotOf = (id: string) => ref.current?.querySelector<HTMLElement>(`[data-note="${CSS.escape(id)}"]`) ?? null;
  const colorsOf = (t: Todo) => {
    const colors = membersOf(t).map((m) => m.color);
    return colors.length || !skyRef.current ? colors : [getComputedStyle(skyRef.current).color];
  };

  /** A wave runs through the dots; the edges of the other notes answer when it reaches them. */
  const wave = (t: Todo, box: Box, power: number, delay = 0) => {
    if (calm()) return;
    fieldRef.current?.wave(box, colorsOf(t), power, delay);
    for (const other of visibleRef.current) {
      if (other.id === t.id) continue;
      const b = boxOf(posOf(other));
      const distance = Math.hypot(b.x + b.w / 2 - box.x - box.w / 2, b.y + b.h / 2 - box.y - box.h / 2) - b.w / 2;
      const hit = waveReach(power, distance);
      if (hit.power < 0.08) continue;
      slotOf(other.id)
        ?.querySelector('.note-rim')
        ?.animate([{ opacity: 0 }, { opacity: Math.min(1, hit.power * 1.6), offset: 0.3 }, { opacity: 0 }], {
          duration: 460,
          delay: delay + hit.delay,
          easing: 'ease-out',
        });
    }
  };

  const welcome = (t: Todo, delay: number) => {
    const rim = slotOf(t.id)?.querySelector<HTMLElement>('.note-rim');
    if (!rim) return;
    const ring = (px: number, wash = 0) =>
      `inset 0 0 0 ${px}px var(--note-c), inset 0 0 0 200px color-mix(in srgb, var(--note-c) ${wash}%, transparent)`;
    if (calm()) {
      rim.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], {
        duration: BIRTH_MS,
        delay,
      });
      return;
    }
    rim.animate(
      [
        { boxShadow: ring(0), opacity: 1 },
        { boxShadow: ring(6), opacity: 1, offset: 0.34 },
        ...BIRTH_FLASHES.flatMap((at) => [
          { boxShadow: ring(7, 34), opacity: 1, offset: at },
          { boxShadow: ring(5), opacity: 0.45, offset: at + 0.1 },
        ]),
        { boxShadow: ring(5), opacity: 0 },
      ],
      { duration: BIRTH_MS, delay, easing: 'ease-in-out' },
    );
    for (const at of BIRTH_FLASHES) wave(t, boxOf(posOf(t)), 0.6, delay + BIRTH_MS * at);
  };

  const welcomeRef = useRef(welcome);
  useLayoutEffect(() => {
    welcomeRef.current = welcome;
  });
  useEffect(() => {
    const greet = () => {
      if (document.visibilityState !== 'visible') return;
      takeNewNotes(items).forEach((id, i) => {
        const t = visibleRef.current.find((x) => x.id === id);
        if (t) welcomeRef.current(t, 250 + i * 400);
      });
    };
    greet();
    document.addEventListener('visibilitychange', greet);
    return () => document.removeEventListener('visibilitychange', greet);
  }, [items]);

  const streak = useLifeSign(items.length > 0 && !live, () => {
    const el = ref.current;
    const inView = visibleRef.current.filter((t) => {
      const b = boxOf(posOf(t));
      return el && b.y + b.h > el.scrollTop && b.y < el.scrollTop + el.clientHeight;
    });
    return inView[Math.floor(Math.random() * inView.length)]?.id ?? null;
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const slots = Array.from(el.querySelectorAll<HTMLElement>('[data-note]'));
    const target = slots.find((n) => n.dataset.note === reveal?.id);
    const first = slots.reduce<HTMLElement | undefined>((a, b) => (!a || b.offsetTop < a.offsetTop ? b : a), undefined);
    (target ?? first)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (target && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], {
        duration: 310,
        easing: 'ease-out',
      });
    }
  }, [reveal, width]);

  const setLiveBoth = (l: Live | null) => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    liveRef.current = l;
    setLive(l);
  };
  const scheduleLive = (l: Live) => {
    liveRef.current = l;
    if (rafRef.current == null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        setLive(liveRef.current);
      });
    }
  };
  const topZ = () => Math.max(0, ...visibleRef.current.map((t) => t.z ?? 0)) + 1;

  // native listeners: no page scroll / Safari page zoom while a note is held; ctrl+wheel (trackpad pinch) resizes
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const block = (e: Event) => {
      if (gesture.current) e.preventDefault();
    };
    const noZoom = (e: Event) => e.preventDefault();
    const flushWheel = () => {
      wheelTimerRef.current = null;
      const pending = wheelPendingRef.current;
      const ids = Object.keys(pending);
      if (!ids.length) return;
      wheelPendingRef.current = {};
      const patch: Positions = Object.create(null);
      for (const id of ids) {
        const task = visibleRef.current.find((x) => x.id === id);
        if (task) patch[id] = fitPosition({ ...posOf(task), size: pending[id] }, width);
      }
      patchMany(patch);
      if (!gesture.current) setLiveBoth(null);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')?.dataset.note;
      const t = id && visibleRef.current.find((x) => x.id === id);
      e.preventDefault();
      if (!t) return;
      const base = wheelPendingRef.current[t.id] ?? t.size ?? 1;
      const next = clampSize(base * Math.exp(-e.deltaY / 120));
      wheelPendingRef.current[t.id] = next;
      scheduleLive({ ...posOf(t), size: next });
      if (wheelTimerRef.current != null) window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = window.setTimeout(flushWheel, 140);
    };
    el.addEventListener('touchmove', block, { passive: false });
    el.addEventListener('gesturestart', noZoom);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchmove', block);
      el.removeEventListener('gesturestart', noZoom);
      el.removeEventListener('wheel', wheel);
      if (wheelTimerRef.current != null) {
        window.clearTimeout(wheelTimerRef.current);
        flushWheel();
      }
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [patchMany, width]);

  // capture fails for pointers the browser no longer knows (e.g. already lifted) – the gesture still works
  const capture = (pointerId: number) => {
    try {
      ref.current?.setPointerCapture(pointerId);
    } catch {
      /* ignore */
    }
  };

  const beginPinch = (g: Gesture) => {
    const [a, b] = [...g.pointers.values()];
    const cur = liveRef.current ?? g.start;
    const rect = ref.current!.getBoundingClientRect();
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    g.mode = 'pinch';
    g.start = { ...cur, z: liveRef.current ? cur.z : topZ() };
    g.origin = mid;
    g.startDist = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
    g.anchor = {
      x: mid.x - rect.left + ref.current!.scrollLeft - cur.x,
      y: mid.y - rect.top + ref.current!.scrollTop - cur.y,
    };
    setLiveBoth({ ...g.start });
    shineId(g.id);
  };

  /** The dots shine around the held note, and it leans into the movement. */
  const shine = (t: Todo) => {
    if (calm()) return;
    const slot = slotOf(t.id);
    let tilt = 0;
    let shown = '';
    fieldRef.current?.shine(t.id, colorsOf(t), boxOf(posOf(t)), (now) => {
      const held = liveRef.current?.id === t.id ? liveRef.current : null;
      const resting = !held || now - speed.current.at > REST_MS;
      tilt += ((resting ? 0 : tiltOf(speed.current.x)) - tilt) * 0.2;
      const next = held && Math.abs(tilt) > 0.1 ? `${tilt.toFixed(1)}deg` : '';
      if (next !== shown) slot?.style.setProperty('--tilt', (shown = next));
      return held && boxOf(fitPosition(held, width));
    });
  };
  const shineId = (id: string) => {
    const t = visibleRef.current.find((x) => x.id === id);
    if (t) shine(t);
  };

  /** Saves where the note ends up at once; a thrown note only looks as if it were still on its way. */
  const release = (l: Live, velocity: Point, start: number) => {
    const t = visibleRef.current.find((x) => x.id === l.id);
    const el = ref.current;
    if (!t || !el) return;
    const from = fitPosition(l, width);
    const box = boxOf(from);
    const path = calm()
      ? []
      : glidePath(from, velocity, {
          minX: 0,
          maxX: Math.max(from.x, Math.floor(width - box.w)),
          minY: Math.min(from.y, el.scrollTop),
          maxY: Math.max(from.y, el.scrollTop + el.clientHeight - box.h - PAD),
        });
    const to = path.length ? fitPosition({ ...from, ...path[path.length - 1] }, width) : from;
    patchMany({ [l.id]: to });
    const ms = path.length ? glideMs(path) : 0;
    wave(t, { ...box, x: to.x, y: to.y }, 0.7, ms);
    const slot = slotOf(l.id);
    if (!ms || !slot) return;
    const move = slot.animate(
      path.map((p) => ({ transform: `translate(${p.x - to.x}px, ${p.y - to.y}px)` })),
      { duration: ms },
    );
    const lean = slot
      .querySelector('.note')
      ?.animate([{ transform: `rotate(${tiltOf(velocity.x)}deg) scale(1.03)` }, { transform: 'none' }], {
        duration: ms,
        easing: 'ease-out',
      });
    glide.current = { id: l.id, path, start, anims: lean ? [move, lean] : [move] };
    fieldRef.current?.shine(l.id, colorsOf(t), box, (now) => {
      const at = glideAt(path, now - start);
      return at && { ...box, ...at };
    });
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (g) {
      // second finger anywhere on the board -> pinch the held note
      if (g.pointers.size === 1 && g.mode !== 'resize' && e.pointerType === 'touch') {
        g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        capture(e.pointerId);
        beginPinch(g);
      }
      return;
    }
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('.note-check')) return;
    const id = target.closest<HTMLElement>('[data-note]')?.dataset.note;
    const t = id && visibleRef.current.find((x) => x.id === id);
    if (!t) return;
    e.preventDefault();
    capture(e.pointerId);
    speed.current = { x: 0, y: 0, at: e.timeStamp };
    const flying = glide.current?.id === t.id ? glide.current : null;
    const caught = flying && glideAt(flying.path, e.timeStamp - flying.start);
    if (flying && caught) {
      // caught on its way: it stays in the hand, right where it is
      flying.anims.forEach((a) => a.cancel());
      glide.current = null;
      const start = { ...posOf(t), ...caught, z: topZ() };
      gesture.current = {
        id: t.id,
        mode: 'drag',
        pointers: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
        origin: { x: e.clientX, y: e.clientY },
        start,
      };
      setLiveBoth(start);
      shine(t);
      return;
    }
    gesture.current = {
      id: t.id,
      mode: target.closest('.note-resize') ? 'resize' : 'press',
      pointers: new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]),
      origin: { x: e.clientX, y: e.clientY },
      start: { ...posOf(t), z: target.closest('.note-resize') ? topZ() : (t.z ?? 0) },
    };
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || !g.pointers.has(e.pointerId)) return;
    const p = { x: e.clientX, y: e.clientY };
    if (g.mode === 'drag') {
      const before = g.pointers.get(e.pointerId)!;
      const v = speed.current;
      const ms = Math.max(4, e.timeStamp - v.at);
      speed.current = { x: v.x * 0.5 + ((p.x - before.x) / ms) * 0.5, y: v.y * 0.5 + ((p.y - before.y) / ms) * 0.5, at: e.timeStamp };
    }
    g.pointers.set(e.pointerId, p);
    const dx = p.x - g.origin.x;
    const dy = p.y - g.origin.y;
    const s = g.start;
    if (g.mode === 'press') {
      if (Math.hypot(dx, dy) < 6) return;
      g.mode = 'drag';
      g.start = { ...s, z: topZ() };
      shineId(g.id);
    } else if (g.mode === 'resize' && !liveRef.current) shineId(g.id);
    if (g.mode === 'drag') {
      scheduleLive({ ...g.start, x: Math.max(0, g.start.x + dx), y: Math.max(0, g.start.y + dy) });
    } else if (g.mode === 'resize') {
      const k = ((NOTE_W * s.size + dx) / (NOTE_W * s.size) + (NOTE_H * s.size + dy) / (NOTE_H * s.size)) / 2;
      scheduleLive({ ...s, size: clampSize(s.size * k) });
    } else if (g.mode === 'pinch' && g.pointers.size >= 2) {
      const [a, b] = [...g.pointers.values()];
      const size = clampSize((s.size * Math.hypot(a.x - b.x, a.y - b.y)) / g.startDist!);
      const k = size / s.size;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      scheduleLive({
        ...s,
        size,
        x: Math.max(0, s.x + (mid.x - g.origin.x) + g.anchor!.x * (1 - k)),
        y: Math.max(0, s.y + (mid.y - g.origin.y) + g.anchor!.y * (1 - k)),
      });
    }
  };

  const end = (e: RPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gesture.current;
    if (!g || !g.pointers.has(e.pointerId)) return;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size > 0) {
      // one finger left after a pinch: keep dragging with it
      if (g.mode === 'pinch') {
        g.mode = 'drag';
        g.start = liveRef.current ?? g.start;
        g.origin = [...g.pointers.values()][0];
        speed.current = { x: 0, y: 0, at: e.timeStamp };
      }
      return;
    }
    gesture.current = null;
    const l = liveRef.current;
    if (g.mode === 'press') {
      if (!cancelled) {
        const t = visibleRef.current.find((x) => x.id === g.id);
        if (t) onOpen(t);
      }
    } else if (l && !cancelled) {
      release(l, g.mode === 'drag' && e.timeStamp - speed.current.at < REST_MS ? speed.current : { x: 0, y: 0 }, e.timeStamp);
    }
    setLiveBoth(null);
  };

  // plane grows with the notes so the board scrolls when notes are dragged further out
  let planeW = 0;
  let planeH = 0;
  for (const t of visible) {
    const p = live?.id === t.id ? fitPosition(live, width) : posOf(t);
    planeW = Math.max(planeW, p.x + noteWidth(p.size));
    planeH = Math.max(planeH, p.y + noteHeight(p.size) + PAD);
  }

  return (
    <>
      <canvas ref={skyRef} className="todo-sky" aria-hidden />
      <div
        ref={ref}
        className={`todo-canvas ${live ? 'gesturing' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => end(e, false)}
        onPointerCancel={(e) => end(e, true)}
      >
        <div className="todo-plane" style={{ width: planeW, height: planeH }}>
          {visible.map((t) => {
            const p = live?.id === t.id ? fitPosition(live, width) : posOf(t);
            return (
              <div
                key={t.id}
                data-note={t.id}
                className={`note-slot ${live?.id === t.id ? 'lifted' : ''}`}
                style={{ left: p.x, top: p.y, zIndex: live?.id === t.id ? 100000 : p.z }}
                onKeyDown={(e) => {
                  if ((e.target as HTMLElement).closest('.note-check')) return;
                  const next = adjustPosition(p, e.key, width);
                  if (!next) return;
                  e.preventDefault();
                  patchMany({ [t.id]: { ...next, z: topZ() } });
                  const until = performance.now() + 260;
                  if (!calm()) fieldRef.current?.shine(t.id, colorsOf(t), boxOf(next), (now) => (now < until ? boxOf(next) : null));
                  const slot = e.currentTarget;
                  requestAnimationFrame(() => slot.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
                }}
              >
                <Note
                  onOpen={() => onOpen(t)}
                  todo={t}
                  members={membersOf(t)}
                  today={today}
                  size={p.size}
                  completing={completingIds?.has(t.id)}
                  onToggle={() => {
                    wave(t, boxOf(p), 1, 140);
                    onToggle(t);
                  }}
                  streak={streak === t.id}
                  resizable
                />
              </div>
            );
          })}
        </div>
        {visible.length === 0 && (
          <div className="todo-empty">
            <div className="todo-empty-card">
              <span className="todo-empty-orb" aria-hidden>
                📌
              </span>
              <strong>{tr('pinboard.allDone')}</strong>
              <span className="muted">{filtered ? tr('pinboard.noneForFilter') : tr('pinboard.noneOpen')}</span>
              {filtered && onShowAll && (
                <button type="button" className="btn" onClick={onShowAll}>
                  {tr('pinboard.showAll')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
