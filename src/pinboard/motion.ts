/* Physics of the board: how a thrown note glides and how a wave runs through the dots. Pure functions, no DOM. */

/** Slower releases (px/ms) stay exactly where the finger left them. */
export const THROW_SPEED = 0.35;
const MAX_SPEED = 2.2;
const FRICTION_MS = 230;
const BOUNCE = 0.45;
const STEP_MS = 16;
const MAX_TILT = 6;

export interface Point {
  x: number;
  y: number;
}
interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Tilt in degrees for a horizontal speed in px/ms. */
export const tiltOf = (vx: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, vx * 6));

/** The whole way of a thrown note, one point per 16 ms. Empty when it was simply put down. */
export function glidePath(from: Point, velocity: Point, bounds: Bounds): Point[] {
  const speed = Math.hypot(velocity.x, velocity.y);
  if (!(speed >= THROW_SPEED)) return [];
  const cap = Math.min(1, MAX_SPEED / speed);
  let { x, y } = from;
  let vx = velocity.x * cap;
  let vy = velocity.y * cap;
  const path: Point[] = [{ x, y }];
  const drag = Math.exp(-STEP_MS / FRICTION_MS);
  while (Math.hypot(vx, vy) > 0.02) {
    x += vx * STEP_MS;
    y += vy * STEP_MS;
    vx *= drag;
    vy *= drag;
    if (x < bounds.minX || x > bounds.maxX) {
      x = Math.max(bounds.minX, Math.min(bounds.maxX, x));
      vx *= -BOUNCE;
    }
    if (y < bounds.minY || y > bounds.maxY) {
      y = Math.max(bounds.minY, Math.min(bounds.maxY, y));
      vy *= -BOUNCE;
    }
    path.push({ x, y });
  }
  return path;
}

export const glideMs = (path: Point[]) => (path.length - 1) * STEP_MS;

/** Where the note is after `ms`, or null once it has arrived. */
export function glideAt(path: Point[], ms: number): Point | null {
  const at = Math.max(0, ms) / STEP_MS;
  const i = Math.floor(at);
  if (i >= path.length - 1) return null;
  const a = path[i];
  const b = path[i + 1];
  return { x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) };
}

const WAVE_START = 20;
const WAVE_SPEED = 0.42;
const WAVE_FADE_MS = 560;
const WAVE_END = 0.05;

export const waveRadius = (ms: number) => WAVE_START + WAVE_SPEED * ms;
/** Strength of a wave after `ms`, 0 once it is over. */
export function wavePower(power: number, ms: number): number {
  const now = power * Math.exp(-ms / WAVE_FADE_MS);
  return now < WAVE_END ? 0 : now;
}
/** When and how strongly a wave reaches something `distance` px away. */
export function waveReach(power: number, distance: number): { delay: number; power: number } {
  const delay = Math.max(0, (distance - WAVE_START) / WAVE_SPEED);
  return { delay, power: wavePower(power, delay) };
}
