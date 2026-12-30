import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { usePhotoImage } from '../lib/frame';
import { haptic } from '../lib/haptics';
import { t } from '../i18n';
import { CheckGlyph, PlusGlyph } from './glyphs';

const HOLD_MS = 380;
/** this close to the edge the strip scrolls along while a photo is dragged */
const EDGE = 56;

export function PhotoThumb({ id }: { id: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '160px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const image = usePhotoImage(visible ? id : undefined, 'thumb');
  return <img ref={ref} src={image?.url} alt="" draggable={false} />;
}

interface Held {
  id: string;
  over: string;
  dx: number;
}

/** The photos in their order: tap shows one on the stage, the tick decides about the show, holding and dragging sorts. */
export function FilmStrip({
  photos,
  selected,
  shown,
  onShow,
  onToggle,
  onOptions,
  onMove,
}: {
  photos: readonly { id: string }[];
  selected: ReadonlySet<string>;
  shown?: string;
  onShow: (id: string) => void;
  onToggle: (id: string) => void;
  onOptions: (id: string) => void;
  onMove: (from: string, to: string) => void;
}) {
  const [held, setHeld] = useState<Held | null>(null);
  const press = useRef<{ id: string; x: number; y: number; lastX: number; scroller: HTMLElement; scroll: number; moved: boolean } | null>(
    null,
  );
  const lifted = useRef(false);
  const swallow = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);

  // while a photo is held, the finger moves it and not the strip
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const stop = (e: TouchEvent) => lifted.current && e.preventDefault();
    el.addEventListener('touchmove', stop, { passive: false });
    return () => {
      el.removeEventListener('touchmove', stop);
      window.clearTimeout(timer.current);
    };
  }, []);

  const follow = () => {
    const p = press.current;
    if (!p || !lifted.current) return;
    const over = document.elementFromPoint(p.lastX, p.y)?.closest<HTMLElement>('[data-photo-id]')?.dataset.photoId;
    const dx = p.lastX - p.x + p.scroller.scrollLeft - p.scroll;
    setHeld((h) => {
      if (over && over !== (h?.over ?? p.id)) haptic('tap');
      return { id: p.id, over: over ?? h?.over ?? p.id, dx };
    });
  };
  const holding = held !== null;
  useEffect(() => {
    if (!holding) return;
    let frame = 0;
    const tick = () => {
      const p = press.current;
      if (p?.moved) {
        const box = p.scroller.getBoundingClientRect();
        const step = p.lastX < box.left + EDGE ? -8 : p.lastX > box.right - EDGE ? 8 : 0;
        const before = p.scroller.scrollLeft;
        if (step) p.scroller.scrollLeft += step;
        if (p.scroller.scrollLeft !== before) follow();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [holding]);

  const lift = (id: string) => {
    lifted.current = true;
    swallow.current = true;
    haptic('tap');
    setHeld({ id, over: id, dx: 0 });
  };
  const onDown = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    swallow.current = false;
    const scroller = rootRef.current!.parentElement!;
    press.current = { id, x: e.clientX, y: e.clientY, lastX: e.clientX, scroller, scroll: scroller.scrollLeft, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse') timer.current = window.setTimeout(() => lift(id), HOLD_MS);
  };
  const onDrag = (e: PointerEvent) => {
    const p = press.current;
    if (!p) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8;
    if (!lifted.current) {
      if (!far) return;
      window.clearTimeout(timer.current);
      if (e.pointerType !== 'mouse') return void (press.current = null);
      lift(p.id);
    }
    p.moved ||= far;
    p.lastX = e.clientX;
    follow();
  };
  const onEnd = (done: boolean) => {
    window.clearTimeout(timer.current);
    const p = press.current;
    press.current = null;
    if (!lifted.current) return;
    lifted.current = false;
    setHeld(null);
    if (!done || !p) return;
    if (!p.moved) onOptions(p.id);
    else if (held && held.over !== p.id) onMove(p.id, held.over);
  };

  return (
    <div ref={rootRef} className="fr-film" role="list" aria-label={t('frame.mine')}>
      {photos.map(({ id }, i) => {
        const on = selected.has(id);
        const isHeld = held?.id === id;
        return (
          <div
            key={id}
            role="listitem"
            data-photo-id={id}
            className={`fr-shot ${on ? 'on' : 'off'} ${shown === id ? 'is-shown' : ''} ${isHeld ? 'is-held' : held?.over === id ? 'is-drop' : ''}`}
            style={isHeld ? { transform: `translateX(${held.dx}px) scale(1.06)` } : undefined}
          >
            <button
              type="button"
              className="fr-shot-hit"
              aria-current={shown === id}
              aria-label={t('frame.showOnStage', { n: i + 1 })}
              onPointerDown={(e) => onDown(e, id)}
              onPointerMove={onDrag}
              onPointerUp={() => onEnd(true)}
              onPointerCancel={() => onEnd(false)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!press.current && !swallow.current) onOptions(id);
              }}
              onClick={() => {
                if (swallow.current) swallow.current = false;
                else onShow(id);
              }}
            >
              <PhotoThumb id={id} />
            </button>
            <button
              type="button"
              className="fr-shot-check"
              aria-pressed={on}
              aria-label={on ? t('frame.removeFromShow') : t('frame.addToShow')}
              onClick={() => onToggle(id)}
            >
              <span className="fr-check">{on ? <CheckGlyph /> : <PlusGlyph />}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
