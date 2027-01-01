/**
 * Pure, deterministic 2D arcade Pinball physics & progressive stage engine.
 * Coordinate space: 100 × 160 (5:8 vertical arcade cabinet).
 * All physics are sub-stepped so fast shots never tunnel through flippers or walls.
 */

export const PINBALL_W = 100;
export const PINBALL_H = 160;
export const BALL_R = 2.65;

export const LANE_WALL_X = 90.5;
export const PLUNGER_X = 95.2;
export const PLUNGER_REST_Y = 148;

export const FLIPPER_LEFT_PIVOT = { x: 25.5, y: 143.5 } as const;
export const FLIPPER_RIGHT_PIVOT = { x: 65, y: 143.5 } as const;
/** The gap between the tips must let a ball through, or it comes to rest there instead of draining. */
export const FLIPPER_LEN = 17.7;
export const FLIPPER_R_BASE = 1.95;
export const FLIPPER_R_TIP = 1.2;
export const BALL_SAVER_POS = { x: 45.25, y: 150.5 } as const;

export const LEFT_REST_ANGLE = 0.5; // +28.6° (down-right)
export const LEFT_UP_ANGLE = -0.54; // -30.9° (up-right)
export const RIGHT_REST_ANGLE = Math.PI - 0.5; // down-left
export const RIGHT_UP_ANGLE = Math.PI + 0.54; // up-left

const FLIPPER_UP_SPEED = 18.5;
const FLIPPER_DOWN_SPEED = 11.5;
const BASE_GRAVITY = 108;
const MAX_BALL_SPEED = 215;
const BALL_SAVER_SECS = 7.5;

export interface Vec2 {
  x: number;
  y: number;
}

export interface PinballWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  restitution: number;
  /** Slingshot kicks add active outward velocity */
  kick?: number;
  kind?: 'rail' | 'slingshot' | 'guide';
}

export interface PinballBumper {
  id: number;
  x: number;
  y: number;
  r: number;
  points: number;
  colorIdx: number;
  /** Flash timer 0..1 when hit */
  lit: number;
  /** Optional gentle horizontal oscillation on higher levels */
  baseX: number;
  oscAmp: number;
  oscSpeed: number;
}

export interface DropTarget {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hit: boolean;
  points: number;
  colorIdx: number;
  flash: number;
}

export interface RolloverLane {
  id: number;
  x: number;
  y: number;
  r: number;
  lit: boolean;
  cooldown: number;
}

export interface PinballBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  inLane: boolean;
  /** Short ring buffer of previous positions for glowing trail */
  trail: Vec2[];
}

export interface FlipperState {
  angle: number;
  omega: number;
  pressed: boolean;
}

export type PinballEvent =
  | { kind: 'bumper'; x: number; y: number; points: number; colorIdx: number; combo: number }
  | { kind: 'slingshot'; x: number; y: number; points: number }
  | { kind: 'target'; x: number; y: number; points: number; colorIdx: number; remaining: number }
  | { kind: 'rollover'; x: number; y: number; allLit: boolean; mult: number }
  | { kind: 'spinner'; x: number; y: number; points: number }
  | { kind: 'flipper'; side: 'left' | 'right' }
  | { kind: 'launch' }
  | { kind: 'mission'; bonus: number }
  | { kind: 'stageClear'; level: number; bonus: number; multiball: boolean }
  | { kind: 'ballSaved'; x: number; y: number }
  | { kind: 'drain'; ballsLeft: number }
  | { kind: 'wall'; x: number; y: number };

/** One small task per table, beside clearing the targets. */
export type MissionKind = 'bumper' | 'spinner' | 'rollover' | 'slingshot';
export interface PinballMission {
  kind: MissionKind;
  goal: number;
  count: number;
}

export interface PinballGame {
  level: number;
  score: number;
  ballsLeft: number;
  multiplier: number;
  combo: number;
  comboTimer: number;
  ballSaver: number;
  time: number;
  nextBallId: number;
  balls: PinballBall[];
  bumpers: PinballBumper[];
  targets: DropTarget[];
  mission: PinballMission;
  rollovers: RolloverLane[];
  leftFlipper: FlipperState;
  rightFlipper: FlipperState;
  /** Plunger charge 0..1 while holding launch */
  plungerCharge: number;
  plungerCharging: boolean;
  /** Spinner gate angle & cooldown in upper-left orbit */
  spinnerAngle: number;
  spinnerCooldown: number;
  /** Brief table nudge cooldown & visual shake */
  nudgeCooldown: number;
  shake: number;
  /** Stats for Result summary */
  maxCombo: number;
  targetsCleared: number;
  over: boolean;
}

/** Static playfield geometry: curved top dome, shooter lane divider, inlane guides & slingshots. */
export const TABLE_WALLS: readonly PinballWall[] = (() => {
  const walls: PinballWall[] = [];
  // Top arch from (2, 34) up over top to (98.5, 34) using 18 smooth segments
  const archPts: Vec2[] = [];
  const cx = 50.2;
  const cy = 34;
  const rx = 48.2;
  const ry = 31.5;
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI + (Math.PI * i) / segs;
    archPts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  for (let i = 0; i < segs; i++) {
    const isRightArch = archPts[i].x > 80;
    walls.push({
      x1: archPts[i].x,
      y1: archPts[i].y,
      x2: archPts[i + 1].x,
      y2: archPts[i + 1].y,
      restitution: isRightArch ? 0.88 : 0.72,
      kind: 'rail',
    });
  }

  // Left outer wall
  walls.push({ x1: 2, y1: 34, x2: 2, y2: 124, restitution: 0.72, kind: 'rail' });
  // Left bottom funnel tangent to the top of the left flipper base (prevents V-pocket trapping)
  walls.push({ x1: 2, y1: 124, x2: FLIPPER_LEFT_PIVOT.x, y2: FLIPPER_LEFT_PIVOT.y - FLIPPER_R_BASE, restitution: 0.58, kind: 'guide' });

  // Right outer wall (shooter lane right boundary)
  walls.push({ x1: 98.4, y1: 34, x2: 98.4, y2: 152, restitution: 0.72, kind: 'rail' });
  // Shooter lane bottom floor
  walls.push({ x1: 90.5, y1: 152, x2: 98.4, y2: 152, restitution: 0.35, kind: 'rail' });
  // Inner divider wall separating shooter lane from main playfield
  walls.push({ x1: LANE_WALL_X, y1: 36, x2: LANE_WALL_X, y2: 152, restitution: 0.72, kind: 'rail' });
  // Right bottom funnel tangent to the top of the right flipper base (prevents V-pocket trapping)
  walls.push({
    x1: LANE_WALL_X,
    y1: 124,
    x2: FLIPPER_RIGHT_PIVOT.x,
    y2: FLIPPER_RIGHT_PIVOT.y - FLIPPER_R_BASE,
    restitution: 0.58,
    kind: 'guide',
  });

  // Left inlane guide rail (generous clearance above flipper & below slingshot)
  walls.push({ x1: 9.5, y1: 105, x2: 9.5, y2: 118.5, restitution: 0.65, kind: 'guide' });
  walls.push({ x1: 9.5, y1: 118.5, x2: 23.0, y2: 129.5, restitution: 0.58, kind: 'guide' });

  // Right inlane guide rail
  walls.push({ x1: 82.5, y1: 105, x2: 82.5, y2: 118.5, restitution: 0.65, kind: 'guide' });
  walls.push({ x1: 82.5, y1: 118.5, x2: 67.5, y2: 129.5, restitution: 0.58, kind: 'guide' });

  // The lower edges run along the inlane rails: the passage must stay clearly wider than the ball everywhere.
  // Left slingshot triangle (active kicker face + two solid backing edges)
  walls.push({ x1: 16.5, y1: 103, x2: 25, y2: 121, restitution: 0.92, kick: 74, kind: 'slingshot' });
  walls.push({ x1: 16.5, y1: 103, x2: 16.5, y2: 114.2, restitution: 0.65, kind: 'guide' });
  walls.push({ x1: 16.5, y1: 114.2, x2: 25, y2: 121, restitution: 0.65, kind: 'guide' });

  // Right slingshot triangle (active kicker face + two solid backing edges)
  walls.push({ x1: 74.5, y1: 103, x2: 66, y2: 121, restitution: 0.92, kick: 74, kind: 'slingshot' });
  walls.push({ x1: 74.5, y1: 103, x2: 74.5, y2: 114.2, restitution: 0.65, kind: 'guide' });
  walls.push({ x1: 74.5, y1: 114.2, x2: 66, y2: 121, restitution: 0.65, kind: 'guide' });

  // Upper rollover lane dividers (between the 3 star lanes)
  walls.push({ x1: 39, y1: 13.5, x2: 39, y2: 24.5, restitution: 0.68, kind: 'guide' });
  walls.push({ x1: 52.5, y1: 13.5, x2: 52.5, y2: 24.5, restitution: 0.68, kind: 'guide' });

  return walls;
})();

/** Upper-left orbit spinner position */
export const SPINNER_POS = { x: 11.5, y: 42, r: 5.5 } as const;

export function buildRollovers(): RolloverLane[] {
  return [
    { id: 0, x: 32.2, y: 19.5, r: 3.2, lit: false, cooldown: 0 },
    { id: 1, x: 45.7, y: 18.2, r: 3.2, lit: false, cooldown: 0 },
    { id: 2, x: 59.2, y: 19.5, r: 3.2, lit: false, cooldown: 0 },
  ];
}

/** Builds progressive bumper formations: open 3-bumper cluster on Level 1, richer & dynamic on higher levels. */
export function buildBumpers(level: number): PinballBumper[] {
  const base: PinballBumper[] = [
    { id: 1, x: 35, y: 44, baseX: 35, r: 6.2, points: 100, colorIdx: 0, lit: 0, oscAmp: 0, oscSpeed: 0 },
    { id: 2, x: 56, y: 44, baseX: 56, r: 6.2, points: 100, colorIdx: 1, lit: 0, oscAmp: 0, oscSpeed: 0 },
    { id: 3, x: 45.5, y: 61, baseX: 45.5, r: 6.6, points: 150, colorIdx: 2, lit: 0, oscAmp: 0, oscSpeed: 0 },
  ];
  if (level >= 2) {
    base.push({
      id: 4,
      x: 45.5,
      y: 33.5,
      baseX: 45.5,
      r: 5.2,
      points: 200,
      colorIdx: 3,
      lit: 0,
      oscAmp: level >= 3 ? 5.5 : 0,
      oscSpeed: 1.5 + Math.min(1.5, (level - 3) * 0.25),
    });
  }
  if (level >= 3) {
    base.push({
      id: 5,
      x: 45.5,
      y: 80.5,
      baseX: 45.5,
      r: 4.8,
      points: 250,
      colorIdx: 4,
      lit: 0,
      oscAmp: 7.5,
      oscSpeed: 1.7 + Math.min(1.4, (level - 3) * 0.2),
    });
  }
  return base;
}

/**
 * Progressive drop targets:
 * Level 1 = 4 targets (fast, rewarding first stage clear in 30–50 s)
 * Level 2 = 6 targets
 * Level 3+ = 7–8 targets with higher point bonuses
 */
export function buildTargets(level: number): DropTarget[] {
  const targets: DropTarget[] = [
    // Left bank (2 on level 1, 3 on level 2+, 4 on level 4+)
    { id: 1, x: 5.2, y: 58, w: 3.4, h: 8.2, hit: false, points: 150 + level * 25, colorIdx: 0, flash: 0 },
    { id: 2, x: 5.2, y: 70, w: 3.4, h: 8.2, hit: false, points: 150 + level * 25, colorIdx: 1, flash: 0 },
    // Right bank (2 on level 1, 3 on level 2+)
    { id: 3, x: 84.4, y: 58, w: 3.4, h: 8.2, hit: false, points: 150 + level * 25, colorIdx: 2, flash: 0 },
    { id: 4, x: 84.4, y: 70, w: 3.4, h: 8.2, hit: false, points: 150 + level * 25, colorIdx: 3, flash: 0 },
  ];
  if (level >= 2) {
    targets.push(
      { id: 5, x: 5.2, y: 82, w: 3.4, h: 8.2, hit: false, points: 200 + level * 25, colorIdx: 4, flash: 0 },
      { id: 6, x: 84.4, y: 82, w: 3.4, h: 8.2, hit: false, points: 200 + level * 25, colorIdx: 0, flash: 0 },
    );
  }
  if (level >= 3) {
    targets.push({ id: 7, x: 20.5, y: 31, w: 7.5, h: 3.2, hit: false, points: 300 + level * 25, colorIdx: 1, flash: 0 });
  }
  if (level >= 4) {
    targets.push({ id: 8, x: 64.5, y: 31, w: 7.5, h: 3.2, hit: false, points: 300 + level * 25, colorIdx: 2, flash: 0 });
  }
  return targets;
}

const MISSIONS: readonly [MissionKind, number][] = [
  ['bumper', 10],
  ['rollover', 4],
  ['spinner', 2],
  ['slingshot', 6],
];

/** Every table has its own task; from the fifth on they come round again and ask for a little more. */
export function buildMission(level: number): PinballMission {
  const [kind, goal] = MISSIONS[(level - 1) % MISSIONS.length];
  const lap = Math.floor((level - 1) / MISSIONS.length);
  return { kind, goal: Math.round(goal * (1 + lap * 0.5)), count: 0 };
}

export function spawnLaneBall(id: number): PinballBall {
  return {
    id,
    x: PLUNGER_X,
    y: PLUNGER_REST_Y - BALL_R,
    vx: 0,
    vy: 0,
    inLane: true,
    trail: [],
  };
}

export function newPinballGame(): PinballGame {
  return {
    level: 1,
    score: 0,
    ballsLeft: 3,
    multiplier: 1,
    combo: 0,
    comboTimer: 0,
    ballSaver: BALL_SAVER_SECS,
    time: 0,
    nextBallId: 2,
    balls: [spawnLaneBall(1)],
    bumpers: buildBumpers(1),
    targets: buildTargets(1),
    mission: buildMission(1),
    rollovers: buildRollovers(),
    leftFlipper: { angle: LEFT_REST_ANGLE, omega: 0, pressed: false },
    rightFlipper: { angle: RIGHT_REST_ANGLE, omega: 0, pressed: false },
    plungerCharge: 0,
    plungerCharging: false,
    spinnerAngle: 0,
    spinnerCooldown: 0,
    nudgeCooldown: 0,
    shake: 0,
    maxCombo: 0,
    targetsCleared: 0,
    over: false,
  };
}

/** True when a ball is resting in the launch chute ready to be fired. */
export function hasWaitingBall(g: PinballGame): boolean {
  return g.balls.some((b) => b.inLane && Math.abs(b.vy) < 4 && b.y > 125);
}

/** True while a ball rests in the chute or is still rolling back down to the spring. */
export function hasLaneBall(g: PinballGame): boolean {
  return g.balls.some((b) => b.inLane && b.vy > -4);
}

/** Fires the waiting ball up the shooter lane with strength 0..1 (quick tap uses brisk 0.88 default). */
export function launchPlunger(g: PinballGame, strength = 0.88, rand = Math.random): { game: PinballGame; launched: boolean } {
  if (g.over) return { game: g, launched: false };
  const idx = g.balls.findIndex((b) => b.inLane && Math.abs(b.vy) < 5 && b.y > 120);
  if (idx < 0) return { game: { ...g, plungerCharge: 0, plungerCharging: false }, launched: false };
  const power = Math.max(0.45, Math.min(1, strength));
  const jitter = (rand() - 0.5) * 6;
  const speed = 168 + power * 40 + jitter;
  const balls = g.balls.map((b, i) => (i === idx ? { ...b, vy: -speed, vx: 0 } : b));
  return {
    game: {
      ...g,
      balls,
      plungerCharge: 0,
      plungerCharging: false,
      ballSaver: Math.max(g.ballSaver, BALL_SAVER_SECS),
    },
    launched: true,
  };
}

/** The spring follows the finger: `pull` 0..1 is how far it has been drawn back. */
export function pullPlunger(g: PinballGame, pull: number): PinballGame {
  return hasWaitingBall(g) ? { ...g, plungerCharge: Math.max(0, Math.min(1, pull)) } : g;
}

/** Applies a gentle cabinet nudge if off cooldown (helps save sluggish balls without breaking fairness). */
export function nudgeTable(g: PinballGame, dir: -1 | 0 | 1 = 0): { game: PinballGame; nudged: boolean } {
  if (g.over || g.nudgeCooldown > 0) return { game: g, nudged: false };
  const balls = g.balls.map((b) => (b.inLane ? b : { ...b, vx: b.vx + (dir === 0 ? 0 : dir * 16), vy: b.vy - 18 }));
  return {
    game: { ...g, balls, nudgeCooldown: 1.6, shake: 1 },
    nudged: true,
  };
}

/** Closest point on segment AB to point P, plus normalized parameter t in [0, 1]. */
function closestPointOnSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number; t: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-9) return { x: x1, y: y1, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}

function clampSpeed(b: PinballBall): void {
  const spd = Math.hypot(b.vx, b.vy);
  if (spd > MAX_BALL_SPEED) {
    const s = MAX_BALL_SPEED / spd;
    b.vx *= s;
    b.vy *= s;
  }
}

function collideWall(ball: PinballBall, wall: PinballWall): { hit: boolean; cx: number; cy: number } {
  const c = closestPointOnSegment(ball.x, ball.y, wall.x1, wall.y1, wall.x2, wall.y2);
  const dx = ball.x - c.x;
  const dy = ball.y - c.y;
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= BALL_R * BALL_R || dist2 <= 1e-9) return { hit: false, cx: c.x, cy: c.y };
  const dist = Math.sqrt(dist2);
  const nx = dx / dist;
  const ny = dy / dist;
  // Push ball out of wall
  ball.x += nx * (BALL_R - dist + 0.02);
  ball.y += ny * (BALL_R - dist + 0.02);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const impulse = -(1 + wall.restitution) * vn + (wall.kick ?? 0);
    ball.vx += nx * impulse;
    ball.vy += ny * impulse;
    clampSpeed(ball);
    return { hit: true, cx: c.x, cy: c.y };
  }
  return { hit: false, cx: c.x, cy: c.y };
}

function collideFlipper(ball: PinballBall, pivot: Vec2, f: FlipperState): boolean {
  const tipX = pivot.x + Math.cos(f.angle) * FLIPPER_LEN;
  const tipY = pivot.y + Math.sin(f.angle) * FLIPPER_LEN;
  const c = closestPointOnSegment(ball.x, ball.y, pivot.x, pivot.y, tipX, tipY);
  const flipR = FLIPPER_R_BASE + (FLIPPER_R_TIP - FLIPPER_R_BASE) * c.t;
  const minDist = BALL_R + flipR;
  const dx = ball.x - c.x;
  const dy = ball.y - c.y;
  const dist2 = dx * dx + dy * dy;
  if (dist2 >= minDist * minDist || dist2 <= 1e-9) return false;
  const dist = Math.sqrt(dist2);
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x += nx * (minDist - dist + 0.05);
  ball.y += ny * (minDist - dist + 0.05);

  // Surface velocity of the rotating flipper at contact point: v = omega × r
  const rx = c.x - pivot.x;
  const ry = c.y - pivot.y;
  const fx = -f.omega * ry;
  const fy = f.omega * rx;

  const rvx = ball.vx - fx;
  const rvy = ball.vy - fy;
  const rvn = rvx * nx + rvy * ny;
  if (rvn < 0) {
    const restitution = Math.abs(f.omega) > 2 ? 0.86 : 0.42;
    const j = -(1 + restitution) * rvn;
    ball.vx += nx * j;
    ball.vy += ny * j;
    // Extra crisp arcade snap when actively striking upward
    if (Math.abs(f.omega) > 4) {
      const snap = (0.45 + c.t * 0.7) * 28;
      ball.vx += nx * snap;
      ball.vy += ny * snap;
    }
    clampSpeed(ball);
    return true;
  }
  return false;
}

function updateFlipper(f: FlipperState, rest: number, up: number, dt: number): FlipperState {
  const target = f.pressed ? up : rest;
  const diff = target - f.angle;
  if (Math.abs(diff) < 1e-4) return { ...f, angle: target, omega: 0 };
  const speed = f.pressed ? FLIPPER_UP_SPEED : FLIPPER_DOWN_SPEED;
  const maxStep = speed * dt;
  const step = Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
  return { ...f, angle: f.angle + step, omega: step / Math.max(dt, 1e-4) };
}

/**
 * Advances the Pinball simulation by `dt` seconds using 6 substeps for rock-solid collision fidelity.
 * Returns the updated immutable state and all events emitted during the frame (for audio, haptics, and FX).
 */
export function stepPinball(
  prev: PinballGame,
  dtRaw: number,
  input: { left: boolean; right: boolean; charging?: boolean },
  rand = Math.random,
): { game: PinballGame; events: PinballEvent[] } {
  if (prev.over) return { game: prev, events: [] };
  const dt = Math.min(0.032, Math.max(0.001, dtRaw));
  const events: PinballEvent[] = [];

  const g: PinballGame = {
    ...prev,
    time: prev.time + dt,
    comboTimer: Math.max(0, prev.comboTimer - dt),
    combo: prev.comboTimer - dt <= 0 ? 0 : prev.combo,
    ballSaver: prev.balls.some((b) => !b.inLane) ? Math.max(0, prev.ballSaver - dt) : prev.ballSaver,
    spinnerCooldown: Math.max(0, prev.spinnerCooldown - dt),
    nudgeCooldown: Math.max(0, prev.nudgeCooldown - dt),
    shake: Math.max(0, prev.shake - dt * 4.5),
    balls: prev.balls.map((b) => ({ ...b, trail: b.trail })),
    bumpers: prev.bumpers.map((bm) => {
      const lit = Math.max(0, bm.lit - dt * 3.8);
      const x = bm.oscAmp > 0 ? bm.baseX + Math.sin(prev.time * bm.oscSpeed) * bm.oscAmp : bm.baseX;
      return { ...bm, lit, x };
    }),
    targets: prev.targets.map((tg) => ({ ...tg, flash: Math.max(0, tg.flash - dt * 3.5) })),
    rollovers: prev.rollovers.map((rl) => ({ ...rl, cooldown: Math.max(0, rl.cooldown - dt) })),
    leftFlipper: { ...prev.leftFlipper, pressed: input.left },
    rightFlipper: { ...prev.rightFlipper, pressed: input.right },
    plungerCharging: Boolean(input.charging),
    plungerCharge: input.charging && hasWaitingBall(prev) ? Math.min(1, prev.plungerCharge + dt * 1.15) : prev.plungerCharge,
  };

  if (input.left && !prev.leftFlipper.pressed) events.push({ kind: 'flipper', side: 'left' });
  if (input.right && !prev.rightFlipper.pressed) events.push({ kind: 'flipper', side: 'right' });

  // Slight gravity & speed ramp per stage so Level 1 is accessible and later levels get thrilling
  const gravity = BASE_GRAVITY + Math.min(28, (g.level - 1) * 5);
  const substeps = 6;
  const sdt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    g.leftFlipper = updateFlipper(g.leftFlipper, LEFT_REST_ANGLE, LEFT_UP_ANGLE, sdt);
    g.rightFlipper = updateFlipper(g.rightFlipper, RIGHT_REST_ANGLE, RIGHT_UP_ANGLE, sdt);

    for (const ball of g.balls) {
      // Gravity & subtle air drag
      ball.vy += gravity * sdt;
      ball.vx *= 1 - 0.04 * sdt;
      ball.vy *= 1 - 0.04 * sdt;
      ball.x += ball.vx * sdt;
      ball.y += ball.vy * sdt;

      // Once ball clears the top of the shooter lane into the main table, close the one-way gate behind it
      if (ball.inLane && ball.x < LANE_WALL_X - BALL_R - 0.6) {
        ball.inLane = false;
      }

      // One-way gate preventing active playfield balls from falling back into the shooter chute
      if (!ball.inLane && ball.y > 14 && ball.y < 38 && ball.x + BALL_R > LANE_WALL_X) {
        ball.x = LANE_WALL_X - BALL_R - 0.05;
        if (ball.vx > 0) ball.vx = -ball.vx * 0.72;
      }

      // Collide static walls & slingshots
      for (const wall of TABLE_WALLS) {
        const res = collideWall(ball, wall);
        if (res.hit) {
          if (wall.kind === 'slingshot') {
            const pts = 50 * g.multiplier;
            g.score += pts;
            g.combo += 1;
            g.comboTimer = 2.2;
            if (g.combo > g.maxCombo) g.maxCombo = g.combo;
            events.push({ kind: 'slingshot', x: res.cx, y: res.cy, points: pts });
          } else if (Math.hypot(ball.vx, ball.vy) > 48 && s === 0) {
            events.push({ kind: 'wall', x: res.cx, y: res.cy });
          }
        }
      }

      // Collide bumpers
      for (const bm of g.bumpers) {
        const dx = ball.x - bm.x;
        const dy = ball.y - bm.y;
        const minDist = BALL_R + bm.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 1e-9) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          ball.x = bm.x + nx * (minDist + 0.08);
          ball.y = bm.y + ny * (minDist + 0.08);
          const kick = 84 + Math.min(26, (g.level - 1) * 5);
          ball.vx = nx * kick + (rand() - 0.5) * 8;
          ball.vy = ny * kick + (rand() - 0.5) * 6;
          clampSpeed(ball);
          bm.lit = 1;
          g.combo += 1;
          g.comboTimer = 2.4;
          if (g.combo > g.maxCombo) g.maxCombo = g.combo;
          const pts = bm.points * g.multiplier + Math.min(5, g.combo - 1) * 20;
          g.score += pts;
          g.shake = Math.max(g.shake, 0.35);
          events.push({ kind: 'bumper', x: bm.x, y: bm.y, points: pts, colorIdx: bm.colorIdx, combo: g.combo });
        }
      }

      // Collide drop targets
      for (const tg of g.targets) {
        if (tg.hit) continue;
        const cx = Math.max(tg.x, Math.min(ball.x, tg.x + tg.w));
        const cy = Math.max(tg.y, Math.min(ball.y, tg.y + tg.h));
        const dx = ball.x - cx;
        const dy = ball.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < BALL_R * BALL_R) {
          const d = Math.max(0.01, Math.sqrt(d2));
          const nx = dx / d;
          const ny = dy / d;
          ball.x += nx * (BALL_R - d + 0.06);
          ball.y += ny * (BALL_R - d + 0.06);
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) {
            ball.vx -= 1.85 * vn * nx;
            ball.vy -= 1.85 * vn * ny;
          } else {
            ball.vx += nx * 36;
            ball.vy += ny * 36;
          }
          clampSpeed(ball);
          tg.hit = true;
          tg.flash = 1;
          g.targetsCleared += 1;
          g.combo += 1;
          g.comboTimer = 2.6;
          if (g.combo > g.maxCombo) g.maxCombo = g.combo;
          const pts = tg.points * g.multiplier;
          g.score += pts;
          const remaining = g.targets.filter((x) => !x.hit).length;
          events.push({ kind: 'target', x: tg.x + tg.w / 2, y: tg.y + tg.h / 2, points: pts, colorIdx: tg.colorIdx, remaining });
        }
      }

      // Collide flippers
      if (!ball.inLane) {
        collideFlipper(ball, FLIPPER_LEFT_PIVOT, g.leftFlipper);
        collideFlipper(ball, FLIPPER_RIGHT_PIVOT, g.rightFlipper);
        // Safety roll-off guard: prevent a nearly stationary ball from ever balancing on a flipper pivot or guide
        if (ball.y > 118 && ball.y < 154 && Math.hypot(ball.vx, ball.vy) < 3) {
          ball.vx += (ball.x <= BALL_SAVER_POS.x ? 1 : -1) * 18 * sdt;
          ball.vy += 20 * sdt;
        }
      }

      // Center Ball-Saver post bounce when active!
      if (g.ballSaver > 0 && !ball.inLane) {
        const postX = BALL_SAVER_POS.x;
        const postY = BALL_SAVER_POS.y;
        const postR = 3.6;
        const dx = ball.x - postX;
        const dy = ball.y - postY;
        const minDist = BALL_R + postR;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 1e-9) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          ball.x = postX + nx * (minDist + 0.1);
          ball.y = postY + ny * (minDist + 0.1);
          ball.vx = nx * 42 + (rand() - 0.5) * 18;
          ball.vy = -88;
          events.push({ kind: 'ballSaved', x: postX, y: postY });
        }
      }

      // Top rollover star lanes
      for (const rl of g.rollovers) {
        if (rl.cooldown > 0) continue;
        const d2 = (ball.x - rl.x) ** 2 + (ball.y - rl.y) ** 2;
        if (d2 < (BALL_R + rl.r) ** 2) {
          rl.cooldown = 0.7;
          rl.lit = true;
          const allLit = g.rollovers.every((x) => x.lit);
          if (allLit) {
            g.multiplier = Math.min(5, g.multiplier + 1);
            g.ballSaver = Math.max(g.ballSaver, BALL_SAVER_SECS);
            g.score += 300 * g.multiplier;
            g.rollovers.forEach((x) => {
              x.lit = false;
            });
          } else {
            g.score += 75 * g.multiplier;
          }
          events.push({ kind: 'rollover', x: rl.x, y: rl.y, allLit, mult: g.multiplier });
        }
      }

      // Upper-left orbit spinner
      if (g.spinnerCooldown <= 0 && !ball.inLane) {
        const d2 = (ball.x - SPINNER_POS.x) ** 2 + (ball.y - SPINNER_POS.y) ** 2;
        if (d2 < SPINNER_POS.r * SPINNER_POS.r && Math.hypot(ball.vx, ball.vy) > 30) {
          g.spinnerCooldown = 0.45;
          g.spinnerAngle += Math.PI * 3.5;
          const pts = 120 * g.multiplier;
          g.score += pts;
          g.combo += 1;
          g.comboTimer = 2.4;
          if (g.combo > g.maxCombo) g.maxCombo = g.combo;
          events.push({ kind: 'spinner', x: SPINNER_POS.x, y: SPINNER_POS.y, points: pts });
        }
      }

      // Keep inside outer safety bounds
      if (ball.x < BALL_R + 1.5) {
        ball.x = BALL_R + 1.5;
        ball.vx = Math.abs(ball.vx) * 0.7;
      }
      if (ball.x > PINBALL_W - BALL_R - 1.2) {
        ball.x = PINBALL_W - BALL_R - 1.2;
        ball.vx = -Math.abs(ball.vx) * 0.7;
      }
      if (ball.y < BALL_R + 2) {
        ball.y = BALL_R + 2;
        ball.vy = Math.abs(ball.vy) * 0.7;
      }
    }

    // Ball-to-ball elastic collision during Multiball!
    if (g.balls.length > 1) {
      for (let i = 0; i < g.balls.length; i++) {
        for (let j = i + 1; j < g.balls.length; j++) {
          const a = g.balls[i];
          const b = g.balls[j];
          if (a.inLane || b.inLane) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minD = BALL_R * 2;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD * minD && d2 > 1e-9) {
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const ny = dy / d;
            const overlap = (minD - d) * 0.52;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const imp = -0.92 * vn;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              b.vx += imp * nx;
              b.vy += imp * ny;
            }
          }
        }
      }
    }
  }

  // Record smooth trails once per frame
  for (const ball of g.balls) {
    if (!ball.inLane && Math.hypot(ball.vx, ball.vy) > 16) {
      ball.trail = [{ x: ball.x, y: ball.y }, ...ball.trail.slice(0, 8)];
    } else if (ball.trail.length > 0) {
      ball.trail = ball.trail.slice(0, Math.max(0, ball.trail.length - 1));
    }
  }

  if (g.mission.count < g.mission.goal) {
    const count = Math.min(g.mission.goal, g.mission.count + events.filter((e) => e.kind === g.mission.kind).length);
    if (count !== g.mission.count) g.mission = { ...g.mission, count };
    if (count === g.mission.goal) {
      const bonus = 1500 * g.level * g.multiplier;
      g.score += bonus;
      g.ballSaver = Math.max(g.ballSaver, BALL_SAVER_SECS);
      events.push({ kind: 'mission', bonus });
    }
  }

  // Check Stage Clear (all drop targets hit!) -> advance Stage + Multiball frenzy!
  if (g.targets.length > 0 && g.targets.every((tg) => tg.hit)) {
    const bonus = 1000 * g.level * g.multiplier;
    g.score += bonus;
    g.level += 1;
    g.bumpers = buildBumpers(g.level);
    g.targets = buildTargets(g.level);
    g.mission = buildMission(g.level);
    g.ballSaver = Math.max(g.ballSaver, BALL_SAVER_SECS + 2);
    g.shake = 0.8;
    // Launch a celebratory Multiball up to 2 simultaneous balls!
    const spawnedMulti = g.balls.length < 2;
    if (spawnedMulti) {
      const extra: PinballBall = {
        id: g.nextBallId++,
        x: 45.5,
        y: 26,
        vx: (rand() - 0.5) * 44,
        vy: 18,
        inLane: false,
        trail: [],
      };
      g.balls.push(extra);
    }
    events.push({ kind: 'stageClear', level: g.level, bonus, multiball: spawnedMulti });
  }

  // Handle ball drains below the flippers
  const kept: PinballBall[] = [];
  let drainedCount = 0;
  for (const ball of g.balls) {
    if (ball.y > PINBALL_H + BALL_R * 2) {
      drainedCount++;
    } else {
      kept.push(ball);
    }
  }

  if (drainedCount > 0) {
    if (kept.length > 0) {
      // Multiball still active: just drop the drained ball, no life lost!
      g.balls = kept;
    } else if (g.ballSaver > 0) {
      // Ball saver rescues the ball straight back into play!
      const rescued: PinballBall = {
        id: g.nextBallId++,
        x: PLUNGER_X,
        y: 120,
        vx: -1.5,
        vy: -158,
        inLane: true,
        trail: [],
      };
      g.balls = [rescued];
      g.ballSaver = 0;
      events.push({ kind: 'ballSaved', x: 45.25, y: 146 });
    } else {
      // Lose one ball
      g.ballsLeft -= 1;
      g.combo = 0;
      g.comboTimer = 0;
      g.multiplier = 1;
      events.push({ kind: 'drain', ballsLeft: g.ballsLeft });
      if (g.ballsLeft <= 0) {
        g.balls = [];
        g.over = true;
      } else {
        g.balls = [spawnLaneBall(g.nextBallId++)];
        g.ballSaver = BALL_SAVER_SECS;
      }
    }
  }

  // Decay spinner visual rotation slightly
  g.spinnerAngle *= 0.999;

  return { game: g, events };
}
