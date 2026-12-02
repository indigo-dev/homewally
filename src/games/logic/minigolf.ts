/* Mini Golf: 6 distinct courses with wooden walls, sand bunkers, water hazards, moving gates, and slingshot putting. */

export const MG_W = 160;
export const MG_H = 100;
export const MG_RAIL = 6;
export const MG_BALL_R = 2.4;
export const MG_HOLE_R = 3.7;
export const MG_MAX_PULL = 30;
export const MG_MIN_PULL = 3;
export const MG_PUTT_SPEED = 4.6;
export const MG_STOP_SPEED = 1.5;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MovingGate {
  cx: number;
  cy: number;
  spanY: number;
  w: number;
  h: number;
  speed: number;
}

export interface GolfCourse {
  par: number;
  tee: { x: number; y: number };
  hole: { x: number; y: number };
  walls: readonly Rect[];
  sand: readonly Rect[];
  water: readonly Rect[];
  gate?: MovingGate;
}

export const MG_COURSE_LENGTHS = [3, 6, 9] as const;
export type MinigolfLength = (typeof MG_COURSE_LENGTHS)[number];

export const COURSES: readonly GolfCourse[] = [
  // 1: Straight starter with a center blocker
  {
    par: 2,
    tee: { x: 24, y: 50 },
    hole: { x: 136, y: 50 },
    walls: [{ x: 78, y: 34, w: 6, h: 32 }],
    sand: [],
    water: [],
  },
  // 2: L-bend wall bank shot
  {
    par: 2,
    tee: { x: 24, y: 76 },
    hole: { x: 134, y: 26 },
    walls: [
      { x: 58, y: 6, w: 7, h: 52 },
      { x: 96, y: 42, w: 7, h: 52 },
    ],
    sand: [{ x: 108, y: 68, w: 30, h: 18 }],
    water: [],
  },
  // 3: Slalom + sand trap
  {
    par: 3,
    tee: { x: 22, y: 24 },
    hole: { x: 136, y: 74 },
    walls: [
      { x: 48, y: 6, w: 7, h: 54 },
      { x: 105, y: 40, w: 7, h: 54 },
      { x: 120, y: 46, w: 34, h: 7 },
    ],
    sand: [
      { x: 65, y: 22, w: 30, h: 20 },
      { x: 65, y: 66, w: 28, h: 22 },
    ],
    water: [],
  },
  // 4: Bridge between two water ponds
  {
    par: 3,
    tee: { x: 20, y: 50 },
    hole: { x: 138, y: 50 },
    walls: [{ x: 114, y: 34, w: 6, h: 32 }],
    sand: [],
    water: [
      { x: 54, y: 8, w: 46, h: 28 },
      { x: 54, y: 64, w: 46, h: 28 },
    ],
  },
  // 5: Moving windmill gate
  {
    par: 3,
    tee: { x: 22, y: 50 },
    hole: { x: 138, y: 50 },
    walls: [
      { x: 76, y: 6, w: 6, h: 20 },
      { x: 76, y: 74, w: 6, h: 20 },
    ],
    sand: [{ x: 100, y: 20, w: 20, h: 20 }],
    water: [],
    gate: { cx: 79, cy: 50, spanY: 16, w: 5.5, h: 22, speed: 2.2 },
  },
  // 6: Finale island
  {
    par: 3,
    tee: { x: 20, y: 78 },
    hole: { x: 134, y: 24 },
    walls: [
      { x: 46, y: 38, w: 7, h: 56 },
      { x: 94, y: 6, w: 7, h: 48 },
    ],
    sand: [{ x: 60, y: 18, w: 26, h: 22 }],
    water: [{ x: 108, y: 58, w: 42, h: 32 }],
  },
  // 7: Twin Ricochet Pillars
  {
    par: 3,
    tee: { x: 22, y: 50 },
    hole: { x: 136, y: 50 },
    walls: [
      { x: 56, y: 20, w: 7, h: 26 },
      { x: 56, y: 54, w: 7, h: 26 },
      { x: 98, y: 32, w: 7, h: 36 },
    ],
    sand: [
      { x: 112, y: 14, w: 26, h: 16 },
      { x: 112, y: 70, w: 26, h: 16 },
    ],
    water: [{ x: 72, y: 40, w: 16, h: 20 }],
  },
  // 8: Narrow Canal & Moving Gate
  {
    par: 4,
    tee: { x: 20, y: 24 },
    hole: { x: 138, y: 76 },
    walls: [
      { x: 44, y: 46, w: 42, h: 7 },
      { x: 100, y: 6, w: 6, h: 30 },
    ],
    sand: [{ x: 22, y: 64, w: 30, h: 22 }],
    water: [
      { x: 58, y: 6, w: 30, h: 26 },
      { x: 106, y: 6, w: 44, h: 26 },
    ],
    gate: { cx: 103, cy: 64, spanY: 16, w: 5.5, h: 20, speed: 2.8 },
  },
  // 9: Grand Championship Loop
  {
    par: 4,
    tee: { x: 22, y: 78 },
    hole: { x: 136, y: 78 },
    walls: [
      { x: 74, y: 46, w: 12, h: 48 },
      { x: 44, y: 6, w: 6, h: 42 },
      { x: 110, y: 6, w: 6, h: 42 },
    ],
    sand: [
      { x: 64, y: 14, w: 32, h: 18 },
      { x: 20, y: 24, w: 16, h: 26 },
    ],
    water: [{ x: 122, y: 24, w: 26, h: 30 }],
    gate: { cx: 80, cy: 38, spanY: 8, w: 18, h: 5, speed: 2.5 },
  },
];

export interface GolfBallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lastX: number;
  lastY: number;
  sunk: boolean;
  holeStrokes: number;
}

export interface GolfMatch {
  holeIndex: number;
  turn: 0 | 1; // 0 = left/orange, 1 = right/cyan
  balls: [GolfBallState, GolfBallState];
  totals: [number, number];
  time: number;
  moving: boolean;
}

export type GolfEvent = { type: 'wall' | 'water' | 'cup'; x: number; y: number; side: 0 | 1; strokes?: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function gateRect(gate: MovingGate, time: number): Rect {
  const cy = gate.cy + Math.sin(time * gate.speed) * gate.spanY;
  return { x: gate.cx - gate.w / 2, y: cy - gate.h / 2, w: gate.w, h: gate.h };
}

function holeStartBalls(course: GolfCourse): [GolfBallState, GolfBallState] {
  return [
    { x: course.tee.x, y: course.tee.y - 3.5, vx: 0, vy: 0, lastX: course.tee.x, lastY: course.tee.y - 3.5, sunk: false, holeStrokes: 0 },
    { x: course.tee.x, y: course.tee.y + 3.5, vx: 0, vy: 0, lastX: course.tee.x, lastY: course.tee.y + 3.5, sunk: false, holeStrokes: 0 },
  ];
}

export function newGolfMatch(): GolfMatch {
  return {
    holeIndex: 0,
    turn: 0,
    balls: holeStartBalls(COURSES[0]),
    totals: [0, 0],
    time: 0,
    moving: false,
  };
}

export function pullPuttShot(
  ballX: number,
  ballY: number,
  dragX: number,
  dragY: number,
): { vx: number; vy: number; power: number; valid: boolean } {
  const dx = ballX - dragX;
  const dy = ballY - dragY;
  const dist = Math.hypot(dx, dy);
  if (dist < MG_MIN_PULL) return { vx: 0, vy: 0, power: 0, valid: false };
  const clamped = Math.min(MG_MAX_PULL, dist);
  const ratio = clamped / MG_MAX_PULL;
  // Slightly progressive curve keeps gentle tap-ins controlled while giving 100% putts crisp extra pace
  const speed = MG_PUTT_SPEED * (0.88 + 0.42 * ratio);
  const scale = (clamped / dist) * speed;
  return { vx: dx * scale, vy: dy * scale, power: Math.round(ratio * 100), valid: true };
}

function bounceRect(b: GolfBallState, r: Rect): boolean {
  const nearX = clamp(b.x, r.x, r.x + r.w);
  const nearY = clamp(b.y, r.y, r.y + r.h);
  const dx = b.x - nearX;
  const dy = b.y - nearY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= MG_BALL_R * MG_BALL_R) return false;
  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const nx = dx / dist;
    const ny = dy / dist;
    b.x = nearX + nx * MG_BALL_R;
    b.y = nearY + ny * MG_BALL_R;
    const dot = b.vx * nx + b.vy * ny;
    if (dot < 0) {
      b.vx -= 1.85 * dot * nx;
      b.vy -= 1.85 * dot * ny;
    }
  } else {
    b.vx = -b.vx * 0.85;
    b.vy = -b.vy * 0.85;
  }
  return true;
}

export interface HoleSummary {
  hole: number;
  par: number;
  strokes: [number, number];
}

/** Steps active mini golf ball and course elements by `dt` seconds. */
export function stepMinigolf(
  m: GolfMatch,
  dt: number,
  duo: boolean,
  courseCount = COURSES.length,
): { match: GolfMatch; events: GolfEvent[]; holeComplete: boolean; matchComplete: boolean; holeSummary?: HoleSummary } {
  const course = COURSES[m.holeIndex];
  const nextTime = m.time + dt;
  const events: GolfEvent[] = [];

  if (!m.moving) {
    return { match: { ...m, time: nextTime }, events, holeComplete: false, matchComplete: false };
  }

  const balls: [GolfBallState, GolfBallState] = [{ ...m.balls[0] }, { ...m.balls[1] }];
  const totals: [number, number] = [...m.totals];
  const active = balls[m.turn];
  const allWalls = course.gate ? [...course.walls, gateRect(course.gate, nextTime)] : course.walls;

  const substeps = 4;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    if (active.sunk) break;
    active.x += active.vx * subDt;
    active.y += active.vy * subDt;

    // Outer rails
    if (active.x - MG_BALL_R < MG_RAIL) {
      active.x = MG_RAIL + MG_BALL_R;
      active.vx = Math.abs(active.vx) * 0.86;
      events.push({ type: 'wall', x: active.x, y: active.y, side: m.turn });
    } else if (active.x + MG_BALL_R > MG_W - MG_RAIL) {
      active.x = MG_W - MG_RAIL - MG_BALL_R;
      active.vx = -Math.abs(active.vx) * 0.86;
      events.push({ type: 'wall', x: active.x, y: active.y, side: m.turn });
    }

    if (active.y - MG_BALL_R < MG_RAIL) {
      active.y = MG_RAIL + MG_BALL_R;
      active.vy = Math.abs(active.vy) * 0.86;
      events.push({ type: 'wall', x: active.x, y: active.y, side: m.turn });
    } else if (active.y + MG_BALL_R > MG_H - MG_RAIL) {
      active.y = MG_H - MG_RAIL - MG_BALL_R;
      active.vy = -Math.abs(active.vy) * 0.86;
      events.push({ type: 'wall', x: active.x, y: active.y, side: m.turn });
    }

    // Internal obstacles
    for (const w of allWalls) {
      if (bounceRect(active, w)) events.push({ type: 'wall', x: active.x, y: active.y, side: m.turn });
    }

    // Water hazard check
    if (course.water.some((pool) => rectContains(pool, active.x, active.y))) {
      events.push({ type: 'water', x: active.x, y: active.y, side: m.turn });
      active.x = active.lastX;
      active.y = active.lastY;
      active.vx = 0;
      active.vy = 0;
      active.holeStrokes += 1;
      totals[m.turn] += 1;
      break;
    }

    // Cup sink check (ball slows slightly near hole rim and sinks if not blazing fast)
    const dHole = Math.hypot(active.x - course.hole.x, active.y - course.hole.y);
    const speed = Math.hypot(active.vx, active.vy);
    if (dHole <= MG_HOLE_R) {
      if (speed <= 76) {
        active.x = course.hole.x;
        active.y = course.hole.y;
        active.vx = 0;
        active.vy = 0;
        active.sunk = true;
        events.push({ type: 'cup', x: course.hole.x, y: course.hole.y, side: m.turn, strokes: active.holeStrokes });
        break;
      }
      // Lip out deflects slightly if moving too quickly
      active.vx *= 0.88;
      active.vy *= 0.88;
    }

    // Grass vs sand friction
    const inSand = course.sand.some((bunker) => rectContains(bunker, active.x, active.y));
    const damp = Math.pow(inSand ? 0.92 : 0.985, subDt * 60);
    active.vx *= damp;
    active.vy *= damp;
  }

  const speedAfter = Math.hypot(active.vx, active.vy);
  const stopped = active.sunk || speedAfter < MG_STOP_SPEED;
  if (!stopped) {
    return {
      match: { ...m, balls, totals, time: nextTime, moving: true },
      events,
      holeComplete: false,
      matchComplete: false,
    };
  }

  active.vx = 0;
  active.vy = 0;

  const holeComplete = duo ? balls[0].sunk && balls[1].sunk : balls[0].sunk;
  if (holeComplete) {
    const holeSummary: HoleSummary = {
      hole: m.holeIndex + 1,
      par: course.par,
      strokes: [balls[0].holeStrokes, balls[1].holeStrokes],
    };
    const totalCourses = Math.min(COURSES.length, Math.max(1, courseCount));
    const isLast = m.holeIndex >= totalCourses - 1;
    if (isLast) {
      return {
        match: { ...m, balls, totals, time: nextTime, moving: false },
        events,
        holeComplete: true,
        matchComplete: true,
        holeSummary,
      };
    }
    const nextIdx = m.holeIndex + 1;
    return {
      match: {
        holeIndex: nextIdx,
        turn: 0,
        balls: holeStartBalls(COURSES[nextIdx]),
        totals,
        time: 0,
        moving: false,
      },
      events,
      holeComplete: true,
      matchComplete: false,
      holeSummary,
    };
  }

  const nextTurn: 0 | 1 = duo ? (m.turn === 0 ? (balls[1].sunk ? 0 : 1) : balls[0].sunk ? 1 : 0) : 0;
  return {
    match: { ...m, balls, totals, turn: nextTurn, time: nextTime, moving: false },
    events,
    holeComplete: false,
    matchComplete: false,
  };
}
