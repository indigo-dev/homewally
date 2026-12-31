/**
 * Pure, deterministic engine of an endless climb ("Wolkenhüpfer / Sky Hopper").
 * Coordinate space: 100 × 160 (vertical playfield, camera scrolls upward in negative world-Y).
 * Includes progressive stages (1, 2, 3 …), spring pads, jetpack boosts, moving & fragile platforms, and star pickups.
 */

export const HOPPER_W = 100;
export const HOPPER_H = 160;
export const HERO_R = 4.6;
export const PLAT_H = 3.4;

const GRAVITY = 158;
const JUMP_VY = -114;
const SPRING_VY = -192;
const JETPACK_VY = -168;
const JETPACK_DUR = 1.65;
const MOVE_SPEED = 78;
/** points per unit climbed */
const CLIMB = 1.4;

export type PlatformKind = 'solid' | 'moving' | 'fragile' | 'spring';

export interface HopperPlatform {
  id: number;
  x: number;
  /** World Y coordinate (decreases as hero climbs higher) */
  y: number;
  w: number;
  kind: PlatformKind;
  vx: number;
  broken: boolean;
  springPop: number;
  hasJetpack?: boolean;
  hasStar?: boolean;
}

export type HopperEvent =
  | { kind: 'bounce'; x: number; y: number; platform: PlatformKind }
  | { kind: 'spring'; x: number; y: number }
  | { kind: 'break'; x: number; y: number }
  | { kind: 'star'; x: number; y: number; points: number }
  | { kind: 'jetpack'; x: number; y: number }
  | { kind: 'stageUp'; stage: number }
  | { kind: 'fall' };

export interface HopperGame {
  x: number;
  /** World Y coordinate (starts near 132, becomes negative as you climb) */
  y: number;
  vx: number;
  vy: number;
  /** Top edge of the camera in world Y (decreases as hero climbs) */
  camY: number;
  /** Highest altitude climbed (positive number) */
  maxHeight: number;
  bonusScore: number;
  score: number;
  stage: number;
  stars: number;
  jetpack: number;
  squash: number;
  facing: -1 | 1;
  nextPlatId: number;
  highestPlatY: number;
  platforms: HopperPlatform[];
  over: boolean;
}

/** Stage increases every 500 points (quick, rewarding Stage 1 -> progressive speed & platform mix). */
export function hopperStageForScore(score: number): number {
  return Math.max(1, Math.floor(score / 500) + 1);
}

/** Platform width narrows gently across stages while staying comfortable on touchscreens. */
export function platformWidthForStage(stage: number): number {
  return Math.max(15.5, 22 - (stage - 1) * 1.1);
}

/** Heights at which the sky has changed completely: meadow, blue, evening, the edge of space, far out. */
export const SKY_STEPS = [0, 500, 1100, 1800, 2800] as const;

/** Between which two skies the hero is, and how far (0–1). */
export function skyAt(height: number): { from: number; t: number } {
  const last = SKY_STEPS.length - 1;
  if (height >= SKY_STEPS[last]) return { from: last, t: 0 };
  const from = Math.max(0, SKY_STEPS.findIndex((h) => h > height) - 1);
  return { from, t: Math.max(0, (height - SKY_STEPS[from]) / (SKY_STEPS[from + 1] - SKY_STEPS[from])) };
}

/** World Y of a height (and of a score, once the extra points have been taken off). */
export const yOfHeight = (height: number) => 146 - HERO_R - height / CLIMB;

function generatePlatform(id: number, y: number, stage: number, prevWasFragile: boolean, rand: () => number): HopperPlatform {
  const w = platformWidthForStage(stage);
  const x = 4 + rand() * (HOPPER_W - w - 8);
  const roll = rand();

  let kind: PlatformKind = 'solid';
  let vx = 0;

  const movingChance = stage >= 2 ? Math.min(0.36, 0.14 + (stage - 2) * 0.06) : 0;
  const fragileChance = stage >= 2 && !prevWasFragile ? Math.min(0.24, 0.12 + (stage - 2) * 0.03) : 0;
  const springChance = 0.13;

  if (roll < springChance) {
    kind = 'spring';
  } else if (roll < springChance + movingChance) {
    kind = 'moving';
    const spd = 16 + Math.min(26, (stage - 1) * 4.5);
    vx = (rand() < 0.5 ? -1 : 1) * spd;
  } else if (roll < springChance + movingChance + fragileChance) {
    kind = 'fragile';
  }

  const hasJetpack = kind === 'solid' && rand() < 0.045;
  const hasStar = !hasJetpack && kind !== 'fragile' && rand() < 0.24;

  return { id, x, y, w, kind, vx, broken: false, springPop: 0, hasJetpack, hasStar };
}

export function newHopperGame(rand = Math.random): HopperGame {
  const platforms: HopperPlatform[] = [];
  let nextId = 1;

  // Wide safe starting ledge directly beneath the hero
  platforms.push({
    id: nextId++,
    x: 24,
    y: 146,
    w: 52,
    kind: 'solid',
    vx: 0,
    broken: false,
    springPop: 0,
  });

  // Initial comfortable climb of 12 platforms
  let y = 130;
  for (let i = 0; i < 12; i++) {
    const p = generatePlatform(nextId++, y, 1, false, rand);
    // Keep very first 3 platforms sturdy & welcoming
    if (i < 3) {
      p.kind = i === 2 ? 'spring' : 'solid';
      p.vx = 0;
      p.hasJetpack = false;
    }
    platforms.push(p);
    y -= 14 + rand() * 5;
  }

  return {
    x: HOPPER_W / 2,
    y: 146 - HERO_R,
    vx: 0,
    vy: JUMP_VY,
    camY: 0,
    maxHeight: 0,
    bonusScore: 0,
    score: 0,
    stage: 1,
    stars: 0,
    jetpack: 0,
    squash: 0.35,
    facing: 1,
    nextPlatId: nextId,
    highestPlatY: y,
    platforms,
    over: false,
  };
}

export interface HopperInput {
  /** Keyboard/button horizontal axis -1 | 0 | 1 */
  axis: number;
  /** Optional direct target X in playfield coordinates (for touch/mouse drag) */
  targetX?: number | null;
}

export function stepHopper(
  prev: HopperGame,
  dtRaw: number,
  input: HopperInput,
  rand = Math.random,
): { game: HopperGame; events: HopperEvent[] } {
  if (prev.over) return { game: prev, events: [] };
  const dt = Math.min(0.032, Math.max(0.001, dtRaw));
  const events: HopperEvent[] = [];

  const g: HopperGame = {
    ...prev,
    squash: Math.max(0, prev.squash - dt * 3.8),
    jetpack: Math.max(0, prev.jetpack - dt),
    platforms: prev.platforms.map((p) => {
      let nx = p.x + p.vx * dt;
      let nvx = p.vx;
      if (p.kind === 'moving') {
        if (nx < 3) {
          nx = 3;
          nvx = Math.abs(nvx);
        } else if (nx + p.w > HOPPER_W - 3) {
          nx = HOPPER_W - 3 - p.w;
          nvx = -Math.abs(nvx);
        }
      }
      return { ...p, x: nx, vx: nvx, springPop: Math.max(0, p.springPop - dt * 4.5) };
    }),
  };

  // Horizontal steering: smooth follow when dragging, crisp arcade speed for buttons/keys
  if (input.targetX !== undefined && input.targetX !== null) {
    const diff = input.targetX - g.x;
    g.vx = Math.max(-130, Math.min(130, diff * 14));
  } else if (input.axis !== 0) {
    g.vx = input.axis * MOVE_SPEED;
  } else {
    g.vx *= Math.pow(0.002, dt);
    if (Math.abs(g.vx) < 0.8) g.vx = 0;
  }
  if (Math.abs(g.vx) > 2) g.facing = g.vx > 0 ? 1 : -1;

  const prevBottom = g.y + HERO_R;
  g.x += g.vx * dt;

  // Out on one side, in again on the other
  if (g.x < -HERO_R) g.x = HOPPER_W + HERO_R;
  else if (g.x > HOPPER_W + HERO_R) g.x = -HERO_R;

  if (g.jetpack > 0) {
    g.vy = JETPACK_VY;
  } else {
    g.vy += GRAVITY * dt;
  }
  g.y += g.vy * dt;
  const nextBottom = g.y + HERO_R;

  // Star & jetpack pickups
  for (const p of g.platforms) {
    if (p.broken) continue;
    const itemX = p.x + p.w / 2;
    const itemY = p.y - 7.5;
    if (p.hasStar) {
      const d2 = (g.x - itemX) ** 2 + (g.y - itemY) ** 2;
      if (d2 < (HERO_R + 4.8) ** 2) {
        p.hasStar = false;
        g.stars += 1;
        g.bonusScore += 50;
        events.push({ kind: 'star', x: itemX, y: itemY, points: 50 });
      }
    }
    if (p.hasJetpack) {
      const d2 = (g.x - itemX) ** 2 + (g.y - itemY) ** 2;
      if (d2 < (HERO_R + 5.2) ** 2) {
        p.hasJetpack = false;
        g.jetpack = JETPACK_DUR;
        g.vy = JETPACK_VY;
        g.bonusScore += 100;
        events.push({ kind: 'jetpack', x: itemX, y: itemY });
      }
    }
  }

  // Landing on platforms when falling (vy > 0)
  if (g.vy > 0 && g.jetpack <= 0) {
    for (const p of g.platforms) {
      if (p.broken) continue;
      const withinX = g.x + HERO_R * 0.65 >= p.x && g.x - HERO_R * 0.65 <= p.x + p.w;
      const crossedTop = prevBottom <= p.y + 3.2 && nextBottom >= p.y;
      if (withinX && crossedTop) {
        g.y = p.y - HERO_R;
        g.squash = 1;
        if (p.kind === 'spring') {
          g.vy = SPRING_VY;
          p.springPop = 1;
          g.bonusScore += 30;
          events.push({ kind: 'spring', x: g.x, y: p.y });
        } else if (p.kind === 'fragile') {
          g.vy = JUMP_VY;
          p.broken = true;
          events.push({ kind: 'break', x: p.x + p.w / 2, y: p.y });
        } else {
          g.vy = JUMP_VY;
          events.push({ kind: 'bounce', x: g.x, y: p.y, platform: p.kind });
        }
        break;
      }
    }
  }

  // Camera smoothly tracks upward progress (keeps hero in upper-middle half when climbing)
  const targetCam = g.y - HOPPER_H * 0.44;
  if (targetCam < g.camY) {
    g.camY = targetCam;
  }

  const climbed = Math.max(0, Math.round((146 - HERO_R - g.y) * CLIMB));
  if (climbed > g.maxHeight) g.maxHeight = climbed;
  g.score = g.maxHeight + g.bonusScore;

  const nextStage = hopperStageForScore(g.score);
  if (nextStage > g.stage) {
    g.stage = nextStage;
    events.push({ kind: 'stageUp', stage: nextStage });
  }

  // Spawn new platforms ahead of the camera (step stays strictly within comfortable jump apex ~41u)
  const minStep = Math.min(20, 14 + (g.stage - 1) * 1.1);
  const maxStep = Math.min(27, 20 + (g.stage - 1) * 1.3);
  let prevFragile = g.platforms[g.platforms.length - 1]?.kind === 'fragile';
  while (g.highestPlatY > g.camY - 36) {
    const step = minStep + rand() * (maxStep - minStep);
    g.highestPlatY -= step;
    const plat = generatePlatform(g.nextPlatId++, g.highestPlatY, g.stage, prevFragile, rand);
    prevFragile = plat.kind === 'fragile';
    g.platforms.push(plat);
  }

  // Prune platforms well below the bottom edge
  g.platforms = g.platforms.filter((p) => p.y < g.camY + HOPPER_H + 18 && !p.broken);

  // Fell below bottom edge -> Game Over!
  if (g.y - HERO_R > g.camY + HOPPER_H + 6) {
    g.over = true;
    events.push({ kind: 'fall' });
  }

  return { game: g, events };
}
