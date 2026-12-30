import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useSize, useSwipe, useWakeLock } from '../lib/hooks';
import { useMinute } from '../lib/clock';
import { isQuietTime, useSoundSettings } from '../lib/sounds';
import { computeClockDrift, shuffle, useFrameSettings } from '../lib/frame';
import { SceneView, useScene, useSlides } from './Scene';
import './frame.css';
import { t } from '../i18n';

const CONTROLS_MS = 4000;
/** fade-out when the frame ends */
const CLOSE_MS = 450;

export type FrameMode = 'manual' | 'screensaver';

/**
 * Full-screen photo frame. Manual: tap shows controls, swipe changes the photo.
 * Screensaver: any tap ends it.
 */
export function PhotoFrame({
  ids,
  mode,
  startId,
  onClose: close,
}: {
  ids: string[];
  mode: FrameMode;
  startId?: string;
  onClose: () => void;
}) {
  const cfg = useFrameSettings();
  const sounds = useSoundSettings();
  const now = useMinute();
  const quiet = isQuietTime(sounds, now);
  const [rootRef, size] = useSize<HTMLDivElement>();
  useWakeLock(!quiet);

  // without photos (or when 'solo' is chosen) the frame shows the clock on a calm dark background,
  // still honouring the chosen clock placement ('corner' vs 'center' / 'solo')
  const scene = useScene(ids.length, now);
  const { noPhotos, layout } = scene;

  // fade out, then close
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const onClose = useCallback(() => {
    if (closeTimer.current !== undefined) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(close, CLOSE_MS);
  }, [close]);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // the playlist is fixed when the frame opens (shuffle once, then go round)
  const [playlist] = useState(() => {
    if (noPhotos) return [];
    const list = cfg.order === 'shuffle' ? shuffle(ids) : [...ids];
    if (startId && list.includes(startId)) list.unshift(...list.splice(list.indexOf(startId), 1));
    return list;
  });

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const slides = useSlides(playlist[index]);
  const [controls, setControls] = useState(mode === 'manual');
  const controlsTimer = useRef<number | undefined>(undefined);

  const go = useCallback(
    (dir: 1 | -1) => playlist.length > 1 && setIndex((i) => (i + dir + playlist.length) % playlist.length),
    [playlist.length],
  );

  // next photo after the interval (a single photo or paused show just stays)
  const current = slides[slides.length - 1];
  useEffect(() => {
    if (!current || playlist.length < 2 || paused) return;
    const t = window.setTimeout(() => go(1), cfg.intervalSec * 1000);
    return () => window.clearTimeout(t);
  }, [current, playlist.length, cfg.intervalSec, paused, go]);

  // Started from the stage, the very same picture grows from there to the full screen.
  const [growing, setGrowing] = useState<'wait' | 'grow' | null>(() =>
    mode === 'manual' && document.querySelector('.fr-stage') && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'wait' : null,
  );
  const ready = noPhotos || !!current;
  useLayoutEffect(() => {
    if (growing !== 'wait') return;
    const start = () => {
      const from = document.querySelector('.fr-stage')?.getBoundingClientRect();
      const el = rootRef.current;
      if (from?.width && el) {
        const to = el.getBoundingClientRect();
        el.animate(
          [
            {
              transformOrigin: '0 0',
              transform: `translate(${from.left}px, ${from.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
              borderRadius: '40px',
            },
            { transformOrigin: '0 0', transform: 'none', borderRadius: '0' },
          ],
          { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
      }
      setGrowing('grow');
    };
    // a photo that takes long to decode must not hold back the start
    const timer = window.setTimeout(start, ready ? 0 : 700);
    return () => window.clearTimeout(timer);
  }, [growing, ready, rootRef]);

  // full screen for the manual start (needs the tap that opened it)
  useEffect(() => {
    if (mode !== 'manual') return;
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else el.webkitRequestFullscreen?.();
    } catch {
      /* not supported (iPhone) */
    }
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [mode]);

  const showControls = () => {
    setControls(true);
    window.clearTimeout(controlsTimer.current);
    controlsTimer.current = window.setTimeout(() => setControls(false), CONTROLS_MS);
  };
  useEffect(() => {
    const previous = document.activeElement;
    rootRef.current?.focus();
    if (mode === 'manual') controlsTimer.current = window.setTimeout(() => setControls(false), CONTROLS_MS);
    return () => {
      window.clearTimeout(controlsTimer.current);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [mode, rootRef]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode === 'screensaver' || e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ' && playlist.length > 1) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose, go, playlist.length]);

  const swipe = useSwipe((dir) => {
    if (mode === 'manual') go(dir);
  });

  const onTap = () => {
    if (mode === 'screensaver') onClose();
    else if (controls) setControls(false);
    else showControls();
  };

  // without photos the clock wanders a little every minute so nothing stands still on the screen for hours
  const m = now.getHours() * 60 + now.getMinutes();
  const d = computeClockDrift(layout, noPhotos, m);
  const drift = d ? ({ ['--drift' as string]: `${d.x}vmin, ${d.y}vmin` } as CSSProperties) : undefined;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`pf ${scene.className} pf-mode-${mode} ${controls ? 'pf-controls-on' : ''} ${quiet ? 'pf-quiet' : ''} ${closing ? 'pf-closing' : ''} ${
        growing === 'wait' ? 'pf-wait' : growing === 'grow' ? 'pf-grown' : ''
      }`}
      style={scene.style}
      onClick={onTap}
      {...swipe}
      role="dialog"
      aria-label={t('frame.frame')}
    >
      <SceneView scene={scene} slides={slides} motion={cfg.motion} durationSec={cfg.intervalSec} size={size} drift={drift} now={now} />

      {current?.photo.credit && <div className="pf-credit">{t('frame.photoCredit', { credit: current.photo.credit })}</div>}

      {mode === 'manual' && (
        <div className="pf-ui" onClick={(e) => e.stopPropagation()}>
          <button className="pf-btn pf-close" onClick={onClose}>
            {t('frame.stop')}
          </button>
          {playlist.length > 1 && (
            <>
              <button
                type="button"
                className="pf-btn pf-pause"
                aria-pressed={paused}
                aria-label={paused ? t('frame.resume') : t('frame.pause')}
                onClick={() => (setPaused((p) => !p), showControls())}
              >
                {paused ? `▶ ${t('frame.resume')}` : `⏸ ${t('frame.pause')}`}
              </button>
              <button className="pf-btn pf-nav pf-prev" aria-label={t('frame.prev')} onClick={() => (go(-1), showControls())}>
                ‹
              </button>
              <button className="pf-btn pf-nav pf-next" aria-label={t('frame.next')} onClick={() => (go(1), showControls())}>
                ›
              </button>
              <div className="pf-count">
                {index + 1} / {playlist.length}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
