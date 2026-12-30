import { MAX_TIMER_MINUTES } from './store';

/* Geometry of the time disc: one turn is one hour, noon is zero. */

/** Minute (0–60) under a point relative to the centre. */
export function minuteAt(dx: number, dy: number): number {
  const turn = Math.atan2(dx, -dy) / (Math.PI * 2);
  return (turn < 0 ? turn + 1 : turn) * 60;
}

/** Shortest way between two positions on the disc, so that winding past noon keeps counting. */
export function turnBy(from: number, to: number): number {
  const d = to - from;
  return d > 30 ? d - 60 : d < -30 ? d + 60 : d;
}

export const clampPull = (minutes: number) => Math.max(1, Math.min(MAX_TIMER_MINUTES, minutes));

/** How close (in minutes) a touch must be to the handle to grab it. */
const GRAB = 6;

/** Value a touch begins with: grabbing the handle keeps the time, elsewhere jumps there. `null`: not a grab. */
export function beginPull(at: number, minutes: number, anywhere: boolean): number | null {
  const near = turnBy(minutes % 60, at);
  if (Math.abs(near) <= GRAB) return clampPull(minutes);
  return anywhere ? clampPull(Math.round(at) || 60) : null;
}

export function discPoint(minutes: number, radius: number, c = 200): [number, number] {
  const a = ((minutes % 60) / 60) * Math.PI * 2;
  return [c + Math.sin(a) * radius, c - Math.cos(a) * radius];
}

/** Coloured area of the last hour; `null` when the disc is empty, `'full'` from 60 minutes on. */
export function discArea(minutes: number, radius: number, c = 200): string | 'full' | null {
  if (minutes <= 0) return null;
  if (minutes >= 60) return 'full';
  const [x, y] = discPoint(minutes, radius, c);
  return `M${c} ${c}V${c - radius}A${radius} ${radius} 0 ${minutes > 30 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z`;
}

/** Hours beyond the first: share of the outer ring for each of them. */
export function extraHours(minutes: number): [number, number] {
  const share = (from: number) => Math.max(0, Math.min(1, (minutes - from) / 60));
  return [share(60), share(120)];
}
