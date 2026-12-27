import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useSize, useSwipe, useWakeLock } from '../lib/hooks';
import { useMinute } from '../lib/clock';
import { isQuietTime, useSoundSettings } from '../lib/sounds';
import {
  computeClockDrift,
  isAnalog,
  readPhoto,
  retainLatestSlide,
  resolveFramePresentation,
  shuffle,
  useFrameSettings,
  type Photo,
} from '../lib/frame';
import { FrameWeather } from '../weather/WeatherChip';
import { Clock, FrameEvents } from './Clocks';
import './frame.css';
import { t } from '../i18n';
import { fmt } from '../lib/dates';

const FADE_MS = 1600;
const CONTROLS_MS = 4000;
/** fade-out when the frame ends */
const CLOSE_MS = 450;

interface Slide {
  key: number;
  url: string;
  photo: Photo;
}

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
  const { noPhotos, layout, face } = resolveFramePresentation(cfg, ids.length);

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
  const [slides, setSlides] = useState<Slide[]>([]);
  const slidesRef = useRef<Slide[]>([]);
  const [controls, setControls] = useState(mode === 'manual');
  const keyRef = useRef(0);
  const controlsTimer = useRef<number | undefined>(undefined);

  const go = useCallback(
    (dir: 1 | -1) => playlist.length > 1 && setIndex((i) => (i + dir + playlist.length) % playlist.length),
    [playlist.length],
  );

  // load + decode the photo before it fades in, so there is never a half-drawn image
  useEffect(() => {
    const id = playlist[index];
    if (!id) return;
    let cancelled = false;
    let decodingUrl: string | undefined;
    void readPhoto(id)
      .then(async (photo) => {
        if (cancelled || !photo) return;
        const url = URL.createObjectURL(photo.full);
        decodingUrl = url;
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => undefined);
        if (cancelled) return;
        decodingUrl = undefined;
        const key = ++keyRef.current;
        slidesRef.current = [...retainLatestSlide(slidesRef.current), { key, url, photo }];
        setSlides(slidesRef.current);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (decodingUrl) URL.revokeObjectURL(decodingUrl);
    };
  }, [index, playlist]);

  // after the fade only the newest slide stays
  useEffect(() => {
    if (slides.length < 2) return;
    const t = window.setTimeout(() => {
      if (slidesRef.current !== slides) return;
      slidesRef.current = retainLatestSlide(slides);
      setSlides(slidesRef.current);
    }, FADE_MS + 100);
    return () => window.clearTimeout(t);
  }, [slides]);

  useEffect(() => () => slidesRef.current.forEach((x) => URL.revokeObjectURL(x.url)), []);

  // next photo after the interval (a single photo or paused show just stays)
  const current = slides[slides.length - 1];
  useEffect(() => {
    if (!current || playlist.length < 2 || paused) return;
    const t = window.setTimeout(() => go(1), cfg.intervalSec * 1000);
    return () => window.clearTimeout(t);
  }, [current, playlist.length, cfg.intervalSec, paused, go]);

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

  const date = fmt(now, { weekday: 'long', day: 'numeric', month: 'long' });
  const meta = cfg.date || cfg.weather || cfg.events;
  const cornerClock = (face !== 'none' || meta) && layout === 'corner';
  // without photos the clock wanders a little every minute so nothing stands still on the screen for hours
  const m = now.getHours() * 60 + now.getMinutes();
  const d = computeClockDrift(layout, noPhotos, m);
  const drift = d ? ({ ['--drift' as string]: `${d.x}vmin, ${d.y}vmin` } as CSSProperties) : undefined;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`pf pf-${noPhotos ? 'solo' : cfg.fit} pf-layout-${layout} pf-mode-${mode} ${cornerClock ? 'pf-with-clock' : ''} ${
        controls ? 'pf-controls-on' : ''
      } ${quiet ? 'pf-quiet' : ''} ${closing ? 'pf-closing' : ''}`}
      onClick={onTap}
      {...swipe}
      role="dialog"
      aria-label={t('frame.frame')}
    >
      {slides.map((s) => (
        <SlideView key={s.key} slide={s} fit={cfg.fit} motion={cfg.motion} clock={cornerClock} durationSec={cfg.intervalSec} size={size} />
      ))}
      {!noPhotos && layout === 'center' && (face !== 'none' || meta) && <div className="pf-scrim" />}

      {(face !== 'none' || meta) && (
        <div className={`pf-clock ${face !== 'none' && isAnalog(face) ? 'pf-analog' : 'pf-digital'}`} style={drift} aria-hidden>
          {face !== 'none' && <Clock face={face} now={now} seconds={cfg.seconds} />}
          {meta && (
            <div className="pf-meta">
              {cfg.date && <div className="pf-date">{date}</div>}
              {cfg.weather && <FrameWeather />}
              {cfg.events && <FrameEvents />}
            </div>
          )}
        </div>
      )}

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

function SlideView({
  slide,
  fit,
  motion,
  clock,
  durationSec,
  size,
}: {
  slide: Slide;
  fit: 'cover' | 'contain' | 'mat';
  motion: boolean;
  clock: boolean;
  durationSec: number;
  size: { width: number; height: number };
}) {
  const { url, photo, key } = slide;

  if (fit === 'mat') {
    // a framed picture with passe-partout, sized to the photo's aspect ratio
    // until the first measurement arrives the window size is a good stand-in
    const W = size.width || window.innerWidth;
    const H = size.height || window.innerHeight;
    const short = Math.min(W, H);
    const mat = Math.round(short * 0.065);
    const border = Math.round(short * 0.016);
    const availW = W * 0.88 - 2 * (mat + border);
    // with the clock the picture hangs a bit higher and leaves room for it below
    const availH = H * (clock ? 0.76 : 0.86) - 2 * (mat + border);
    const f = Math.min(availW / photo.width, availH / photo.height);
    const w = Math.max(1, Math.round(photo.width * f));
    const h = Math.max(1, Math.round(photo.height * f));
    return (
      <div className="pf-slide">
        <div className="pf-wall" />
        <div className="pf-picture" style={{ padding: mat, borderWidth: border }}>
          <img src={url} alt="" width={w} height={h} draggable={false} />
        </div>
      </div>
    );
  }

  const style = { ['--pf-dur' as string]: `${durationSec + FADE_MS / 1000}s` } as CSSProperties;
  return (
    <div className="pf-slide" style={style}>
      {fit === 'contain' && <div className="pf-backdrop" style={{ backgroundImage: `url(${url})` }} />}
      <img className={motion ? `pf-motion pf-motion-${key % 4}` : ''} src={url} alt="" draggable={false} />
    </div>
  );
}
