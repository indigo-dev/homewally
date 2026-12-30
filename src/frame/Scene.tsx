import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { fmt } from '../lib/dates';
import { isAnalog, readPhoto, resolveFramePresentation, retainLatestSlide, useFrameSettings, type Photo } from '../lib/frame';
import { standbySky } from '../lib/standbySky';
import '../modules/registerDataSources';
import { useHasSource } from '../modules/dataSources';
import { Clock } from './Clocks';
import { EventLines, WeatherLine } from './StandbyLines';

/*
 * What hangs on the wall: photo or sky, clock and the lines next to it. The full-screen frame and the
 * stage of the Wapp draw the same scene, so the stage always shows exactly what will be seen later.
 */

const FADE_MS = 1600;

export interface Slide {
  key: number;
  url: string;
  photo: Photo;
}

/** Loads the photo and keeps the previous one below it until the new one has faded in. */
export function useSlides(id: string | undefined): Slide[] {
  const [slides, setSlides] = useState<Slide[]>([]);
  const slidesRef = useRef<Slide[]>([]);
  const keyRef = useRef(0);

  // load + decode the photo before it fades in, so there is never a half-drawn image
  useEffect(() => {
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
  }, [id]);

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

  return slides;
}

/** Everything the settings decide about the look, for `photoCount` photos in the show. */
export function useScene(photoCount: number, now: Date) {
  const cfg = useFrameSettings();
  const weather = useHasSource('weather') && cfg.weather;
  const events = useHasSource('events') && cfg.events;
  const { noPhotos, layout, face } = resolveFramePresentation(cfg, photoCount);
  const meta = cfg.date || weather || events;
  const cornerClock = (face !== 'none' || meta) && layout === 'corner';
  const sky = standbySky(now.getHours() * 60 + now.getMinutes());
  return {
    cfg,
    weather,
    events,
    noPhotos,
    layout,
    face,
    meta,
    cornerClock,
    className: `pf-${noPhotos ? 'solo' : cfg.fit} pf-layout-${layout} ${cornerClock ? 'pf-with-clock' : ''}`,
    style: { '--sky-top': sky.top, '--sky-bottom': sky.bottom } as CSSProperties,
  };
}
export type Scene = ReturnType<typeof useScene>;

export function SceneView({
  scene,
  slides,
  motion,
  durationSec,
  size,
  drift,
  now,
  wrapClock = (clock) => clock,
}: {
  scene: Scene;
  slides: Slide[];
  motion: boolean;
  durationSec: number;
  size: { width: number; height: number };
  drift?: CSSProperties;
  now: Date;
  /** the stage makes the clock touchable */
  wrapClock?: (clock: ReactNode) => ReactNode;
}) {
  const { cfg, weather, events, noPhotos, layout, face, meta, cornerClock } = scene;
  const clock = (
    <>
      {face !== 'none' && <Clock face={face} now={now} seconds={cfg.seconds} />}
      {meta && (
        <div className="pf-meta">
          {cfg.date && <div className="pf-date">{fmt(now, { weekday: 'long', day: 'numeric', month: 'long' })}</div>}
          {weather && <WeatherLine />}
          {events && <EventLines />}
        </div>
      )}
    </>
  );
  return (
    <>
      {!noPhotos &&
        slides.map((s) => (
          <SlideView key={s.key} slide={s} fit={cfg.fit} motion={motion} clock={cornerClock} durationSec={durationSec} size={size} />
        ))}
      {!noPhotos && layout === 'center' && (face !== 'none' || meta) && <div className="pf-scrim" />}
      {(face !== 'none' || meta) && (
        <div className={`pf-clock ${face !== 'none' && isAnalog(face) ? 'pf-analog' : 'pf-digital'}`} style={drift}>
          {wrapClock(clock)}
        </div>
      )}
    </>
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
