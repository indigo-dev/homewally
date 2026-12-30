import { CLOCK_FACES, type ClockFace } from '../lib/frame';

/** The next or previous clock face, going round. Without a clock the first one appears. */
export function nextFace(face: ClockFace, dir: 1 | -1): Exclude<ClockFace, 'none'> {
  const i = CLOCK_FACES.findIndex((f) => f.id === face);
  if (i < 0) return CLOCK_FACES[0].id;
  return CLOCK_FACES[(i + dir + CLOCK_FACES.length) % CLOCK_FACES.length].id;
}

/** A quick sideways flick changes the face; anything slower is a drag. Flicking left shows the next one. */
export function readGesture(dx: number, dy: number, ms: number): 1 | -1 | null {
  if (ms > 260 || Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? 1 : -1;
}

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** Dropped near the middle the clock grows large, anywhere else it goes to the corner. */
export function placeOf(clock: Box, stage: Box): 'center' | 'corner' {
  const dx = clock.left + clock.width / 2 - (stage.left + stage.width / 2);
  const dy = clock.top + clock.height / 2 - (stage.top + stage.height / 2);
  return Math.abs(dx) < stage.width * 0.24 && Math.abs(dy) < stage.height * 0.24 ? 'center' : 'corner';
}
