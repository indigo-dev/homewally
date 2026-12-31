/* Pocket billiards for brisk family rounds: pull back at the cue ball, 2D collisions, and a line that tells where the struck ball goes. */

export const POOL_W = 160;
export const POOL_H = 100;
export const RAIL = 6;
export const POCKET_R = 4.6;
export const BALL_R = 2.7;
export const MAX_PULL = 30;
export const MIN_PULL = 3;
export const SHOT_SPEED = 6.8;
export const FRICTION = 0.986; // per 60Hz frame equivalent
export const STOP_SPEED = 1.4;

export interface Pocket {
  x: number;
  y: number;
}

export const POCKETS: readonly Pocket[] = [
  { x: RAIL + 1.2, y: RAIL + 1.2 },
  { x: POOL_W / 2, y: RAIL + 0.4 },
  { x: POOL_W - RAIL - 1.2, y: RAIL + 1.2 },
  { x: RAIL + 1.2, y: POOL_H - RAIL - 1.2 },
  { x: POOL_W / 2, y: POOL_H - RAIL - 0.4 },
  { x: POOL_W - RAIL - 1.2, y: POOL_H - RAIL - 1.2 },
];

export interface PoolBall {
  id: number; // 0 = cue ball, 1..10 = object balls
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  potted: boolean;
}

export interface PoolMatch {
  balls: PoolBall[];
  turn: 'left' | 'right';
  scores: [number, number];
  strokes: number;
  pocketedThisTurn: number;
  cueFoul: boolean;
  moving: boolean;
}

export interface PoolStepEvent {
  type: 'ballHit' | 'rail' | 'pot' | 'foul' | 'turnEnd';
  x?: number;
  y?: number;
  color?: string;
  ballId?: number;
  /** where and how fast a ball went over the edge of the pocket */
  from?: { x: number; y: number; vx: number; vy: number };
}

const BALL_COLORS = [
  '#ffffff',
  '#facc15', // 1
  '#3b82f6', // 2
  '#ef4444', // 3
  '#8b5cf6', // 4
  '#f97316', // 5
  '#10b981', // 6
  '#ec4899', // 7
  '#1e293b', // 8
  '#eab308', // 9
  '#06b6d4', // 10
  '#dc2626', // 11
  '#7c3aed', // 12
  '#ea580c', // 13
  '#059669', // 14
  '#be123c', // 15
];

export const CUE_SPOT = { x: POOL_W * 0.27, y: POOL_H / 2 };

export const POOL_RACK_SIZES = [6, 10, 15] as const;
export type PoolRackSize = (typeof POOL_RACK_SIZES)[number];

export function newPoolMatch(rackSize: PoolRackSize = 10): PoolMatch {
  const balls: PoolBall[] = [{ id: 0, x: CUE_SPOT.x, y: CUE_SPOT.y, vx: 0, vy: 0, color: BALL_COLORS[0], potted: false }];
  const apexX = rackSize === 15 ? POOL_W * 0.64 : POOL_W * 0.68;
  const apexY = POOL_H / 2;
  const dx = BALL_R * 1.82;
  const dy = BALL_R * 1.08;
  const rows = rackSize === 6 ? 3 : rackSize === 10 ? 4 : 5;
  let id = 1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col <= row; col++) {
      balls.push({
        id,
        x: apexX + row * dx,
        y: apexY + (col - row / 2) * 2 * dy,
        vx: 0,
        vy: 0,
        color: BALL_COLORS[id] ?? '#f97316',
        potted: false,
      });
      id++;
    }
  }
  return {
    balls,
    turn: 'left',
    scores: [0, 0],
    strokes: 0,
    pocketedThisTurn: 0,
    cueFoul: false,
    moving: false,
  };
}

/** Converts cue slingshot drag `(dragX, dragY)` away from the cue ball into velocity & power %. */
export function pullCueShot(
  cueX: number,
  cueY: number,
  dragX: number,
  dragY: number,
): { vx: number; vy: number; power: number; valid: boolean } {
  const dx = cueX - dragX;
  const dy = cueY - dragY;
  const dist = Math.hypot(dx, dy);
  if (dist < MIN_PULL) return { vx: 0, vy: 0, power: 0, valid: false };
  const clamped = Math.min(MAX_PULL, dist);
  const scale = (clamped / dist) * SHOT_SPEED;
  return {
    vx: dx * scale,
    vy: dy * scale,
    power: Math.round((clamped / MAX_PULL) * 100),
    valid: true,
  };
}

/** Finds a clear spot near `CUE_SPOT` to re-place the cue ball after a scratch. */
function respawnCueBall(balls: readonly PoolBall[]): { x: number; y: number } {
  for (let offset = 0; offset < 40; offset += 4) {
    const cx = Math.max(RAIL + BALL_R + 2, CUE_SPOT.x - offset);
    const cy = CUE_SPOT.y;
    const clear = balls.every((b) => b.id === 0 || b.potted || Math.hypot(b.x - cx, b.y - cy) > BALL_R * 2.2);
    if (clear) return { x: cx, y: cy };
  }
  return { ...CUE_SPOT };
}

/** Steps pool balls forward by `dt` seconds with sub-stepping for crisp collisions. */
export function stepPool(m: PoolMatch, dt: number): { match: PoolMatch; events: PoolStepEvent[] } {
  if (!m.moving) return { match: m, events: [] };

  const events: PoolStepEvent[] = [];
  const balls = m.balls.map((b) => ({ ...b }));
  let scores: [number, number] = [...m.scores];
  let pocketedThisTurn = m.pocketedThisTurn;
  let cueFoul = m.cueFoul;

  const substeps = 5;
  const subDt = dt / substeps;
  const damp = Math.pow(FRICTION, subDt * 60);

  for (let s = 0; s < substeps; s++) {
    // Move + rail collisions
    for (const b of balls) {
      if (b.potted) continue;
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;

      // Pocket check before rail bounce so balls drop naturally at corners and mid-pockets
      let inPocket: Pocket | undefined;
      for (const pk of POCKETS) {
        if (Math.hypot(b.x - pk.x, b.y - pk.y) <= POCKET_R) {
          inPocket = pk;
          break;
        }
      }
      if (inPocket) {
        const from = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
        b.potted = true;
        b.vx = 0;
        b.vy = 0;
        if (b.id === 0) {
          cueFoul = true;
          events.push({ type: 'foul', x: inPocket.x, y: inPocket.y, color: b.color, ballId: 0, from });
        } else {
          pocketedThisTurn++;
          scores = m.turn === 'left' ? [scores[0] + 1, scores[1]] : [scores[0], scores[1] + 1];
          events.push({ type: 'pot', x: inPocket.x, y: inPocket.y, color: b.color, ballId: b.id, from });
        }
        continue;
      }

      if (b.x - BALL_R < RAIL) {
        b.x = RAIL + BALL_R;
        b.vx = Math.abs(b.vx) * 0.88;
        events.push({ type: 'rail', x: b.x, y: b.y });
      } else if (b.x + BALL_R > POOL_W - RAIL) {
        b.x = POOL_W - RAIL - BALL_R;
        b.vx = -Math.abs(b.vx) * 0.88;
        events.push({ type: 'rail', x: b.x, y: b.y });
      }

      if (b.y - BALL_R < RAIL) {
        b.y = RAIL + BALL_R;
        b.vy = Math.abs(b.vy) * 0.88;
        events.push({ type: 'rail', x: b.x, y: b.y });
      } else if (b.y + BALL_R > POOL_H - RAIL) {
        b.y = POOL_H - RAIL - BALL_R;
        b.vy = -Math.abs(b.vy) * 0.88;
        events.push({ type: 'rail', x: b.x, y: b.y });
      }
    }

    // Ball-to-ball elastic collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.potted) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.potted) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_R * 2;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = a.vx - b.vx;
          const rvy = a.vy - b.vy;
          const relNormal = rvx * nx + rvy * ny;
          if (relNormal > 0) {
            const impulse = relNormal * 0.96;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            if (relNormal > 6) events.push({ type: 'ballHit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          }
        }
      }
    }

    for (const b of balls) {
      if (b.potted) continue;
      b.vx *= damp;
      b.vy *= damp;
    }
  }

  let anyMoving = false;
  for (const b of balls) {
    if (b.potted) continue;
    if (Math.hypot(b.vx, b.vy) < STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
    } else {
      anyMoving = true;
    }
  }

  if (!anyMoving) {
    const cue = balls[0];
    if (cue.potted) {
      const pos = respawnCueBall(balls);
      cue.potted = false;
      cue.x = pos.x;
      cue.y = pos.y;
      cue.vx = 0;
      cue.vy = 0;
    }
    const nextTurn: 'left' | 'right' = !cueFoul && pocketedThisTurn > 0 ? m.turn : m.turn === 'left' ? 'right' : 'left';
    events.push({ type: 'turnEnd' });
    return {
      match: {
        balls,
        turn: nextTurn,
        scores,
        strokes: m.strokes,
        pocketedThisTurn: 0,
        cueFoul: false,
        moving: false,
      },
      events,
    };
  }

  return {
    match: { ...m, balls, scores, pocketedThisTurn, cueFoul, moving: true },
    events,
  };
}

export interface AimPath {
  /** the cue ball: from where it lies, perhaps off one cushion, to where it stops being predictable */
  cue: { x: number; y: number }[];
  /** the ball it will strike, and where that one will roll */
  target?: { id: number; to: { x: number; y: number } };
  /** where the cue ball itself goes on after the hit */
  after?: { x: number; y: number };
}

/** First of the lying balls in the way of a ball rolling from (x, y) in direction (nx, ny). */
function firstHit(balls: readonly PoolBall[], x: number, y: number, nx: number, ny: number, skip: number[]) {
  let best: { id: number; d: number } | undefined;
  for (const b of balls) {
    if (b.potted || skip.includes(b.id)) continue;
    const along = (b.x - x) * nx + (b.y - y) * ny;
    if (along <= 0) continue;
    const off = (b.x - x) * ny - (b.y - y) * nx;
    const gap = 4 * BALL_R * BALL_R - off * off;
    if (gap <= 0) continue;
    const d = Math.max(0, along - Math.sqrt(gap));
    if (!best || d < best.d) best = { id: b.id, d };
  }
  return best;
}

/** How far until a cushion? */
function toCushion(x: number, y: number, nx: number, ny: number) {
  const lo = RAIL + BALL_R;
  const dx = nx > 0 ? (POOL_W - lo - x) / nx : nx < 0 ? (lo - x) / nx : Infinity;
  const dy = ny > 0 ? (POOL_H - lo - y) / ny : ny < 0 ? (lo - y) / ny : Infinity;
  return { d: Math.max(0, Math.min(dx, dy)), side: dx < dy };
}

const TARGET_LINE = 38;
const AFTER_LINE = 13;

/** What will this shot do? Up to the first ball, over one cushion at most. */
export function aimPath(balls: readonly PoolBall[], vx: number, vy: number): AimPath {
  let { x, y } = balls[0];
  const speed = Math.hypot(vx, vy) || 1;
  let nx = vx / speed;
  let ny = vy / speed;
  const cue = [{ x, y }];
  for (let leg = 0; leg < 2; leg++) {
    const hit = firstHit(balls, x, y, nx, ny, [0]);
    const wall = toCushion(x, y, nx, ny);
    if (hit && hit.d <= wall.d) {
      x += nx * hit.d;
      y += ny * hit.d;
      cue.push({ x, y });
      const b = balls.find((o) => o.id === hit.id)!;
      const ox = (b.x - x) / (2 * BALL_R);
      const oy = (b.y - y) / (2 * BALL_R);
      const full = nx * ox + ny * oy;
      const next = firstHit(balls, b.x, b.y, ox, oy, [0, b.id]);
      const reach = Math.min(TARGET_LINE * Math.max(0.25, full), next?.d ?? Infinity, toCushion(b.x, b.y, ox, oy).d);
      const tx = nx - full * ox;
      const ty = ny - full * oy;
      return {
        cue,
        target: { id: b.id, to: { x: b.x + ox * reach, y: b.y + oy * reach } },
        after: { x: x + tx * AFTER_LINE, y: y + ty * AFTER_LINE },
      };
    }
    const d = leg ? Math.min(wall.d, 30) : wall.d;
    x += nx * d;
    y += ny * d;
    cue.push({ x, y });
    if (wall.side) nx = -nx;
    else ny = -ny;
  }
  return { cue };
}

/** A point on the ball (the spot with the number) after it has rolled by (dx, dy). */
export function rollSpot(p: readonly [number, number, number], dx: number, dy: number): [number, number, number] {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return [p[0], p[1], p[2]];
  const a = d / BALL_R;
  // turned about the axis lying across the way
  const ax = -dy / d;
  const ay = dx / d;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dot = (ax * p[0] + ay * p[1]) * (1 - cos);
  return [p[0] * cos + ay * p[2] * sin + ax * dot, p[1] * cos - ax * p[2] * sin + ay * dot, p[2] * cos + (ax * p[1] - ay * p[0]) * sin];
}

export function poolRemaining(balls: readonly PoolBall[]): number {
  return balls.filter((b) => b.id > 0 && !b.potted).length;
}
