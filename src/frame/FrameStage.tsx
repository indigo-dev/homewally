import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import { useMinute } from '../lib/clock';
import { CLOCK_FACES, patchFrameSettings, type ClockFace, type ClockLayout } from '../lib/frame';
import { haptic } from '../lib/haptics';
import { useSize } from '../lib/hooks';
import { t } from '../i18n';
import { SceneView, useScene, useSlides } from './Scene';
import { nextFace, placeOf, readGesture } from './stageGesture';

const onResize = (fn: () => void) => {
  window.addEventListener('resize', fn);
  return () => window.removeEventListener('resize', fn);
};
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The wall in small: the same scene as in full screen, drawn at screen size and scaled down.
 * The clock is touched directly – a tap or flick changes the face, dragging moves it.
 */
export function FrameStage({ photoId, photoCount, children }: { photoId?: string; photoCount: number; children?: ReactNode }) {
  const now = useMinute();
  const scene = useScene(photoCount, now);
  const slides = useSlides(scene.noPhotos ? undefined : photoId);
  const [boxRef, box] = useSize<HTMLDivElement>();
  const width = useSyncExternalStore(onResize, () => window.innerWidth);
  const height = useSyncExternalStore(onResize, () => window.innerHeight);
  const scale = Math.min(box.width / width, box.height / height);
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(''), 1500);
    return () => window.clearTimeout(timer);
  }, [said]);

  return (
    <div ref={boxRef} className="fr-stage-box">
      {scale > 0 && (
        <div className="fr-stage" style={{ width: width * scale, height: height * scale }}>
          <div className={`fr-scene ${scene.className}`} style={{ ...scene.style, width, height, transform: `scale(${scale})` }}>
            <SceneView
              scene={scene}
              slides={slides}
              motion={false}
              durationSec={0}
              size={{ width, height }}
              now={now}
              wrapClock={(clock) => (
                <StageClock face={scene.face} layout={scene.layout} scale={scale} onSay={setSaid}>
                  {clock}
                </StageClock>
              )}
            />
          </div>
          {children}
          <span className={`fr-said ${said ? 'on' : ''}`} aria-live="polite">
            {said}
          </span>
        </div>
      )}
    </div>
  );
}

function StageClock({
  face,
  layout,
  scale,
  onSay,
  children,
}: {
  face: ClockFace;
  layout: ClockLayout;
  scale: number;
  onSay: (text: string) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const start = useRef<{ x: number; y: number; at: number } | null>(null);
  const moved = useRef(false);
  const from = useRef<DOMRect | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  // glide from where the finger let go to the new place
  useLayoutEffect(() => {
    const el = ref.current;
    const a = from.current;
    if (!el || !a || offset) return;
    from.current = null;
    const b = el.getBoundingClientRect();
    if (calm() || !b.width) return;
    el.animate(
      [
        {
          transformOrigin: '0 0',
          transform: `translate(${(a.left - b.left) / scale}px, ${(a.top - b.top) / scale}px) scale(${a.width / b.width})`,
        },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, [offset, layout, scale]);

  const change = (dir: 1 | -1) => {
    const id = nextFace(face, dir);
    patchFrameSettings({ clockFace: id });
    haptic('tap');
    onSay(CLOCK_FACES.find((f) => f.id === id)!.label);
    if (!calm()) ref.current?.animate([{ opacity: 0.2, transform: `translateX(${dir * 24}px)` }, { opacity: 1 }], 220);
  };
  const place = (next: ClockLayout) => {
    if (next === layout) return;
    from.current ??= ref.current!.getBoundingClientRect();
    patchFrameSettings({ clockLayout: next });
    haptic('tap');
    onSay(t(`frame.layouts.${next}`));
  };

  const onMove = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const x = e.clientX - s.x;
    const y = e.clientY - s.y;
    if (!moved.current && Math.hypot(x, y) < 8) return;
    moved.current = true;
    if (layout !== 'solo') setOffset({ x: x / scale, y: y / scale });
  };
  const onEnd = (e: PointerEvent, cancelled = false) => {
    const s = start.current;
    start.current = null;
    if (!s || !moved.current) return;
    from.current = offset && ref.current!.getBoundingClientRect();
    setOffset(null);
    if (cancelled) return;
    const flick = readGesture(e.clientX - s.x, e.clientY - s.y, performance.now() - s.at);
    if (flick) change(flick);
    else if (from.current) place(placeOf(from.current, ref.current!.closest('.fr-stage')!.getBoundingClientRect()));
  };

  const label = CLOCK_FACES.find((f) => f.id === face)?.label ?? t('frame.noClock');
  return (
    <button
      ref={ref}
      type="button"
      className={`fr-clock ${offset ? 'is-held' : ''}`}
      style={offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
      aria-label={t('frame.clockTouch', { face: label })}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        moved.current = false;
        start.current = { x: e.clientX, y: e.clientY, at: performance.now() };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={onMove}
      onPointerUp={(e) => onEnd(e)}
      onPointerCancel={(e) => onEnd(e, true)}
      onClick={() => {
        if (moved.current) moved.current = false;
        else change(1);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') change(e.key === 'ArrowRight' ? 1 : -1);
        else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && layout !== 'solo') place(e.key === 'ArrowUp' ? 'center' : 'corner');
        else return;
        e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
