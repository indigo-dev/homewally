/* Mini golf: nine lanes with hedges, hills, slopes, jumps, sand, water and a windmill. Pull back at the ball to putt. */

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

/** A round hill (`push` > 0 rolls the ball off) or a hollow (< 0 gathers it). Flat in the middle and at the edge. */
export interface Hill {
  x: number;
  y: number;
  r: number;
  push: number;
}

/** A leaning piece of green that pulls the ball along (ax, ay). */
export interface Slope extends Rect {
  ax: number;
  ay: number;
}

/** A jump: whoever is quick enough over its upper edge, in the direction it faces, takes off. */
export interface Ramp extends Rect {
  dir: 1 | -1;
}

/** Four sails turning over a gap in the wall; they knock the ball away. */
export interface Windmill {
  x: number;
  y: number;
  r: number;
  speed: number;
}

export interface GolfCourse {
  par: number;
  tee: { x: number; y: number };
  hole: { x: number; y: number };
  /** parts of the rectangle that do not belong to the lane: planted, and as solid as a wall */
  cuts: readonly Rect[];
  hills: readonly Hill[];
  slopes?: readonly Slope[];
  ramps?: readonly Ramp[];
  mill?: Windmill;
  walls: readonly Rect[];
  sand: readonly Rect[];
  water: readonly Rect[];
  gate?: MovingGate;
}

export const MG_COURSE_LENGTHS = [3, 6, 9] as const;
export type MinigolfLength = (typeof MG_COURSE_LENGTHS)[number];

export const COURSES: readonly GolfCourse[] = [
  // 1: one friendly hill in a straight lane
  {
    par: 2,
    tee: { x: 22, y: 50 },
    hole: { x: 138, y: 50 },
    cuts: [
      { x: 6, y: 6, w: 148, h: 18 },
      { x: 6, y: 76, w: 148, h: 18 },
    ],
    hills: [{ x: 80, y: 50, r: 22, push: 42 }],
    walls: [],
    sand: [],
    water: [],
  },
  // 2: round the corner, where a hollow gathers the ball
  {
    par: 2,
    tee: { x: 24, y: 74 },
    hole: { x: 130, y: 22 },
    cuts: [{ x: 6, y: 6, w: 98, h: 46 }],
    hills: [{ x: 129, y: 71, r: 21, push: -46 }],
    walls: [],
    sand: [{ x: 60, y: 82, w: 24, h: 10 }],
    water: [],
  },
  // 3: jump over the brook, or take the long way over the bridge
  {
    par: 2,
    tee: { x: 20, y: 38 },
    hole: { x: 134, y: 38 },
    cuts: [{ x: 6, y: 6, w: 148, h: 10 }],
    hills: [],
    ramps: [{ x: 50, y: 27, w: 16, h: 22, dir: 1 }],
    walls: [{ x: 116, y: 58, w: 38, h: 6 }],
    sand: [],
    water: [{ x: 70, y: 17, w: 22, h: 57 }],
  },
  // 4: the windmill
  {
    par: 3,
    tee: { x: 20, y: 50 },
    hole: { x: 138, y: 50 },
    cuts: [
      { x: 72, y: 6, w: 16, h: 24 },
      { x: 72, y: 70, w: 16, h: 24 },
    ],
    hills: [{ x: 138, y: 50, r: 16, push: -26 }],
    mill: { x: 80, y: 50, r: 17, speed: 1.15 },
    walls: [],
    sand: [
      { x: 104, y: 10, w: 26, h: 16 },
      { x: 104, y: 74, w: 26, h: 16 },
    ],
    water: [],
  },
  // 5: the leaning lane: aim high, it comes down by itself
  {
    par: 2,
    tee: { x: 20, y: 34 },
    hole: { x: 140, y: 44 },
    cuts: [{ x: 6, y: 78, w: 148, h: 16 }],
    hills: [],
    slopes: [{ x: 42, y: 6, w: 74, h: 72, ax: 0, ay: 44 }],
    walls: [{ x: 74, y: 26, w: 6, h: 18 }],
    sand: [{ x: 50, y: 64, w: 60, h: 13 }],
    water: [],
  },
  // 6: up through the S, past two hills
  {
    par: 3,
    tee: { x: 20, y: 76 },
    hole: { x: 138, y: 24 },
    cuts: [
      { x: 6, y: 6, w: 48, h: 48 },
      { x: 106, y: 46, w: 48, h: 48 },
    ],
    hills: [
      { x: 72, y: 60, r: 17, push: 48 },
      { x: 92, y: 32, r: 17, push: 48 },
    ],
    walls: [],
    sand: [{ x: 84, y: 76, w: 20, h: 16 }],
    water: [],
  },
  // 7: the hole is on top of the hill
  {
    par: 3,
    tee: { x: 20, y: 50 },
    hole: { x: 118, y: 50 },
    cuts: [
      { x: 40, y: 6, w: 26, h: 26 },
      { x: 40, y: 68, w: 26, h: 26 },
    ],
    hills: [{ x: 118, y: 50, r: 32, push: 46 }],
    walls: [],
    sand: [
      { x: 136, y: 10, w: 16, h: 18 },
      { x: 136, y: 72, w: 16, h: 18 },
    ],
    water: [],
  },
  // 8: jump, then through the sliding gate
  {
    par: 3,
    tee: { x: 20, y: 28 },
    hole: { x: 138, y: 72 },
    cuts: [{ x: 6, y: 52, w: 42, h: 42 }],
    hills: [{ x: 138, y: 72, r: 15, push: -24 }],
    ramps: [{ x: 42, y: 17, w: 14, h: 22, dir: 1 }],
    walls: [{ x: 108, y: 6, w: 6, h: 38 }],
    sand: [{ x: 122, y: 10, w: 28, h: 18 }],
    water: [{ x: 60, y: 6, w: 20, h: 52 }],
    gate: { cx: 111, cy: 69, spanY: 14, w: 5.5, h: 20, speed: 1.9 },
  },
  // 9: windmill below, volcano above
  {
    par: 4,
    tee: { x: 18, y: 74 },
    hole: { x: 130, y: 30 },
    cuts: [{ x: 6, y: 6, w: 82, h: 48 }],
    hills: [
      { x: 130, y: 30, r: 23, push: 44 },
      { x: 130, y: 76, r: 17, push: -30 },
    ],
    slopes: [{ x: 26, y: 54, w: 22, h: 40, ax: -22, ay: 0 }],
    mill: { x: 74, y: 74, r: 16, speed: -1.25 },
    walls: [],
    sand: [{ x: 90, y: 8, w: 12, h: 22 }],
    water: [],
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
  /** height above the green, and how fast it climbs */
  z?: number;
  vz?: number;
  /** running round the rim before it drops */
  rim?: { angle: number; spin: number; age: number; dur: number };
}

export interface GolfMatch {
  holeIndex: number;
  turn: 0 | 1; // 0 = left/orange, 1 = right/cyan
  balls: [GolfBallState, GolfBallState];
  totals: [number, number];
  time: number;
  moving: boolean;
  /** how long this shot has rolled, and how long it has been as good as lying */
  rolling?: number;
  idle?: number;
}

export type GolfEvent = {
  type: 'wall' | 'water' | 'cup' | 'rim' | 'jump' | 'land' | 'mill';
  x: number;
  y: number;
  side: 0 | 1;
  strokes?: number;
};

const RAMP_PULL = 40;
const GRAVITY = 130;
/** slower than this over the edge of the ramp, the ball just rolls on */
const TAKE_OFF = 55;
const LIFT = 0.33;
/** faster than this the ball shoots over the hole */
const CUP_SPEED = 76;
/** no shot lasts for ever, whatever sails and slopes may do with it */
const MAX_ROLL = 10;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function gateRect(gate: MovingGate, time: number): Rect {
  const cy = gate.cy + Math.sin(time * gate.speed) * gate.spanY;
  return { x: gate.cx - gate.w / 2, y: cy - gate.h / 2, w: gate.w, h: gate.h };
}

/** The four sails at a moment, as lines from the hub outwards. */
export function millBlades(mill: Windmill, time: number): { x: number; y: number }[] {
  return [0, 1, 2, 3].map((i) => {
    const a = time * mill.speed + (i * Math.PI) / 2;
    return { x: mill.x + Math.cos(a) * mill.r, y: mill.y + Math.sin(a) * mill.r };
  });
}

/** Which way does the green pull here? */
export function pullAt(course: GolfCourse, x: number, y: number): { ax: number; ay: number } {
  let ax = 0;
  let ay = 0;
  for (const h of course.hills) {
    const dx = x - h.x;
    const dy = y - h.y;
    const d = Math.hypot(dx, dy);
    if (d >= h.r || d < 0.001) continue;
    const a = h.push * Math.sin((Math.PI * d) / h.r);
    ax += (a * dx) / d;
    ay += (a * dy) / d;
  }
  for (const s of course.slopes ?? [])
    if (rectContains(s, x, y)) {
      ax += s.ax;
      ay += s.ay;
    }
  for (const r of course.ramps ?? []) if (rectContains(r, x, y)) ax -= r.dir * RAMP_PULL;
  return { ax, ay };
}

function holeStartBalls(course: GolfCourse): [GolfBallState, GolfBallState] {
  return [-3.5, 3.5].map((dy) => {
    const y = course.tee.y + dy;
    return { x: course.tee.x, y, vx: 0, vy: 0, lastX: course.tee.x, lastY: y, sunk: false, holeStrokes: 0 };
  }) as [GolfBallState, GolfBallState];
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
  const allWalls = [...course.walls, ...course.cuts, ...(course.gate ? [gateRect(course.gate, nextTime)] : [])];
  const { mill } = course;
  const blades = mill ? millBlades(mill, nextTime) : [];
  let milled = false;

  const substeps = 4;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    if (active.sunk) break;

    if (active.rim) {
      const rim = { ...active.rim, age: active.rim.age + subDt };
      const p = Math.min(1, rim.age / rim.dur);
      rim.angle += rim.spin * subDt;
      const r = MG_HOLE_R * 0.92 * (1 - p * p * 0.75);
      active.rim = rim;
      active.x = course.hole.x + Math.cos(rim.angle) * r;
      active.y = course.hole.y + Math.sin(rim.angle) * r;
      if (p >= 1) {
        active.x = course.hole.x;
        active.y = course.hole.y;
        active.rim = undefined;
        active.sunk = true;
        events.push({ type: 'cup', x: active.x, y: active.y, side: m.turn, strokes: active.holeStrokes });
      }
      continue;
    }

    const beforeX = active.x;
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

    if (active.z !== undefined) {
      // in the air: nothing on the green can touch it
      active.vz = (active.vz ?? 0) - GRAVITY * subDt;
      active.z += active.vz * subDt;
      if (active.z > 0) continue;
      active.z = undefined;
      active.vz = undefined;
      events.push({ type: 'land', x: active.x, y: active.y, side: m.turn });
    }
    for (const r of course.ramps ?? []) {
      const lip = r.dir > 0 ? r.x + r.w : r.x;
      const over = r.dir > 0 ? beforeX <= lip && active.x > lip : beforeX >= lip && active.x < lip;
      if (!over || active.y < r.y || active.y > r.y + r.h || active.vx * r.dir < TAKE_OFF) continue;
      active.z = 0.01;
      active.vz = active.vx * r.dir * LIFT;
      events.push({ type: 'jump', x: active.x, y: active.y, side: m.turn });
    }
    if (active.z !== undefined) continue;

    // Internal obstacles
    for (const w of allWalls) {
      if (bounceRect(active, w)) events.push({ type: 'wall', x: active.x, y: active.y, side: m.turn });
    }

    if (mill)
      for (const tip of blades) {
        const bx = tip.x - mill.x;
        const by = tip.y - mill.y;
        const along = clamp(((active.x - mill.x) * bx + (active.y - mill.y) * by) / (mill.r * mill.r), 0, 1);
        const dx = active.x - (mill.x + bx * along);
        const dy = active.y - (mill.y + by * along);
        const d = Math.hypot(dx, dy);
        const reach = MG_BALL_R + 0.8;
        if (d >= reach || d < 0.001) continue;
        const nx = dx / d;
        const ny = dy / d;
        active.x += nx * (reach - d);
        active.y += ny * (reach - d);
        // the sail itself moves: it gives its speed to the ball
        const wx = -by * along * mill.speed;
        const wy = bx * along * mill.speed;
        const rel = (active.vx - wx) * nx + (active.vy - wy) * ny;
        if (rel >= 0) continue;
        active.vx -= 1.75 * rel * nx;
        active.vy -= 1.75 * rel * ny;
        if (!milled && rel < -8) events.push({ type: 'mill', x: active.x, y: active.y, side: m.turn });
        milled = true;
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
      if (speed <= CUP_SPEED) {
        // straight and gentle drops at once, quick and off the middle runs round the rim first
        const angle = dHole > 0.01 ? Math.atan2(active.y - course.hole.y, active.x - course.hole.x) : 0;
        const across = dHole > 0.01 ? (Math.cos(angle) * active.vy - Math.sin(angle) * active.vx) / Math.max(1, speed) : 0;
        const verve = clamp(speed / CUP_SPEED, 0, 1) * Math.min(1, Math.abs(across) * 1.6);
        active.rim = { angle, spin: Math.sign(across || 1) * (9 + 8 * verve), age: 0, dur: 0.14 + 0.85 * verve };
        active.vx = 0;
        active.vy = 0;
        if (verve > 0.25) events.push({ type: 'rim', x: course.hole.x, y: course.hole.y, side: m.turn });
        continue;
      }
      // Lip out deflects slightly if moving too quickly
      active.vx *= 0.88;
      active.vy *= 0.88;
    }

    const pull = pullAt(course, active.x, active.y);
    active.vx += pull.ax * subDt;
    active.vy += pull.ay * subDt;

    // Grass vs sand friction
    const inSand = course.sand.some((bunker) => rectContains(bunker, active.x, active.y));
    const damp = Math.pow(inSand ? 0.92 : 0.985, subDt * 60);
    active.vx *= damp;
    active.vy *= damp;
  }

  const speedAfter = Math.hypot(active.vx, active.vy);
  const { ax, ay } = pullAt(course, active.x, active.y);
  const held = !!active.rim || active.z !== undefined;
  // on a slope it may stand still for a moment and roll back; within reach of the sails it is not over yet
  const uneasy = Math.hypot(ax, ay) > 2 || (!!mill && Math.hypot(active.x - mill.x, active.y - mill.y) < mill.r + MG_BALL_R + 1);
  const idle = speedAfter < 5 ? (m.idle ?? 0) + dt : 0;
  const rolling = (m.rolling ?? 0) + dt;
  const stopped = active.sunk || (!held && (rolling > MAX_ROLL || (speedAfter < MG_STOP_SPEED && (!uneasy || idle > (mill ? 2 : 0.6)))));
  if (!stopped) {
    return {
      match: { ...m, balls, totals, time: nextTime, moving: true, rolling, idle },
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
    match: { ...m, balls, totals, turn: nextTurn, time: nextTime, moving: false, rolling: 0, idle: 0 },
    events,
    holeComplete: false,
    matchComplete: false,
  };
}
