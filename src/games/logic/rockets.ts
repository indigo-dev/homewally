/* Rocket Duel: two players stand on opposite sides of hills and fire rockets via Angry-Birds-style slingshot pull. */

export const ROCKET_W = 160;
export const ROCKET_H = 100;
export const GRAVITY = 52;
export const LEFT_X = 18;
export const RIGHT_X = ROCKET_W - 18;
export const HIT_RADIUS = 6.2;
export const MAX_PULL = 32;
export const MIN_PULL = 4;
export const LAUNCH_SCALE = 3.25;
export const START_HP = 2;

export interface RocketStageSpec {
  stage: number;
  playerHp: number;
  enemyHp: number;
  peakMin: number;
  peakSpan: number;
  maxWind: number;
  aiSpread: number;
}

/** Progressive solo stages: Stage 1 is a quick 2-hit opener, higher stages add hills, wind and tougher enemies. */
export function rocketStageSpec(stage = 1): RocketStageSpec {
  const s = Math.max(1, Math.round(stage));
  if (s === 1) return { stage: 1, playerHp: 3, enemyHp: 2, peakMin: 22, peakSpan: 10, maxWind: 6, aiSpread: 11 };
  if (s === 2) return { stage: 2, playerHp: 3, enemyHp: 3, peakMin: 32, peakSpan: 12, maxWind: 9, aiSpread: 8 };
  if (s === 3) return { stage: 3, playerHp: 3, enemyHp: 3, peakMin: 38, peakSpan: 14, maxWind: 12, aiSpread: 5.5 };
  return { stage: s, playerHp: 3, enemyHp: 4, peakMin: 42, peakSpan: 16, maxWind: 15, aiSpread: 3.5 };
}

export type Turn = 'left' | 'right';

export interface RocketProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: Turn;
}

export interface RocketMatch {
  terrain: number[]; // height (pixels from bottom, 0..ROCKET_H) for x = 0..ROCKET_W-1 -> groundY = ROCKET_H - terrain[x]
  hp: [number, number];
  turn: Turn;
  wind: number; // horizontal acceleration
  rocket: RocketProjectile | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Returns canvas Y coordinate of the ground surface at horizontal coordinate `x`. */
export function groundYAt(terrain: readonly number[], x: number): number {
  const idx = clamp(Math.round(x), 0, terrain.length - 1);
  return ROCKET_H - terrain[idx];
}

/** Generates a smooth playable hill profile with level platforms for left and right players. */
export function createTerrain(rnd = Math.random, peakMin = 30, peakSpan = 18): number[] {
  const phase = rnd() * Math.PI * 2;
  const peakX = 62 + rnd() * 36;
  const peakH = peakMin + rnd() * peakSpan;
  const width = 20 + rnd() * 12;
  const terrain: number[] = [];

  for (let x = 0; x < ROCKET_W; x++) {
    const hill = peakH * Math.exp(-((x - peakX) * (x - peakX)) / (2 * width * width));
    const wave = 4 * Math.sin(x * 0.08 + phase) + 2.5 * Math.cos(x * 0.17 - phase);
    const base = 18 + hill + wave;
    // Flatten small pads under both launch spots so characters stand cleanly
    const distL = Math.abs(x - LEFT_X);
    const distR = Math.abs(x - RIGHT_X);
    const padL = distL < 8 ? 1 - Math.max(0, distL - 4) / 4 : 0;
    const padR = distR < 8 ? 1 - Math.max(0, distR - 4) / 4 : 0;
    const flatH = 22;
    const h = base * (1 - Math.max(padL, padR)) + flatH * Math.max(padL, padR);
    terrain.push(clamp(h, 10, ROCKET_H - 28));
  }
  return terrain;
}

export function randomWind(rnd = Math.random, maxWind = 11): number {
  return Math.round((rnd() * 2 - 1) * maxWind * 10) / 10;
}

export function newRocketMatch(rnd = Math.random, stage?: number): RocketMatch {
  if (stage !== undefined) {
    const spec = rocketStageSpec(stage);
    return {
      terrain: createTerrain(rnd, spec.peakMin, spec.peakSpan),
      hp: [spec.playerHp, spec.enemyHp],
      turn: 'left',
      wind: randomWind(rnd, spec.maxWind),
      rocket: null,
    };
  }
  return {
    terrain: createTerrain(rnd),
    hp: [START_HP, START_HP],
    turn: 'left',
    wind: randomWind(rnd),
    rocket: null,
  };
}

/** Returns launch position of a player (slightly above ground pad). */
export function playerPos(terrain: readonly number[], side: Turn): { x: number; y: number } {
  const x = side === 'left' ? LEFT_X : RIGHT_X;
  return { x, y: groundYAt(terrain, x) - 4.2 };
}

/** Converts an Angry-Birds slingshot drag `(pullX, pullY)` relative to anchor into launch velocity, power & angle. */
export function pullToVelocity(
  anchorX: number,
  anchorY: number,
  dragX: number,
  dragY: number,
): { vx: number; vy: number; power: number; angleDeg: number; valid: boolean } {
  const rawDx = anchorX - dragX;
  const rawDy = anchorY - dragY;
  const rawDist = Math.hypot(rawDx, rawDy);
  if (rawDist < MIN_PULL) return { vx: 0, vy: 0, power: 0, angleDeg: 0, valid: false };
  const clampedDist = Math.min(MAX_PULL, rawDist);
  const scale = (clampedDist / rawDist) * LAUNCH_SCALE;
  const vx = rawDx * scale;
  const vy = rawDy * scale;
  const power = Math.round((clampedDist / MAX_PULL) * 100);
  const angleDeg = Math.round((Math.atan2(-vy, Math.abs(vx)) * 180) / Math.PI);
  return { vx, vy, power, angleDeg, valid: true };
}

/** Carves a large circular crater into the landscape so mountain shots noticeably reshape the terrain. */
export function carveCrater(terrain: number[], cx: number, radius = 12.5): number[] {
  const next = [...terrain];
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(ROCKET_W - 1, Math.ceil(cx + radius));
  for (let x = minX; x <= maxX; x++) {
    const dx = x - cx;
    const depth = Math.sqrt(Math.max(0, radius * radius - dx * dx)) * 0.96;
    next[x] = Math.max(6, next[x] - depth);
  }
  return next;
}

export type RocketEvent = { type: 'impact'; x: number; y: number; hit: Turn | null } | { type: 'out' } | null;

/** Steps the flying projectile by `dt` seconds and resolves terrain or player impacts. */
export function stepRocket(match: RocketMatch, dt: number, rnd = Math.random, maxWind = 11): { match: RocketMatch; event: RocketEvent } {
  const r = match.rocket;
  if (!r) return { match, event: null };

  const vx = r.vx + match.wind * dt;
  const vy = r.vy + GRAVITY * dt;
  const x = r.x + r.vx * dt + 0.5 * match.wind * dt * dt;
  const y = r.y + r.vy * dt + 0.5 * GRAVITY * dt * dt;

  // Offscreen left, right, or far below bottom
  if (x < -10 || x > ROCKET_W + 10 || y > ROCKET_H + 10) {
    const nextTurn: Turn = r.owner === 'left' ? 'right' : 'left';
    return {
      match: { ...match, rocket: null, turn: nextTurn, wind: randomWind(rnd, maxWind) },
      event: { type: 'out' },
    };
  }

  // Check opponent / self direct body hit once rocket cleared immediate barrel
  const leftPos = playerPos(match.terrain, 'left');
  const rightPos = playerPos(match.terrain, 'right');
  const hitLeft = r.owner === 'right' && Math.hypot(x - leftPos.x, y - leftPos.y) <= HIT_RADIUS;
  const hitRight = r.owner === 'left' && Math.hypot(x - rightPos.x, y - rightPos.y) <= HIT_RADIUS;

  if (hitLeft || hitRight) {
    const victim: Turn = hitLeft ? 'left' : 'right';
    const nextHp: [number, number] = [match.hp[0] - (hitLeft ? 1 : 0), match.hp[1] - (hitRight ? 1 : 0)];
    const nextTurn: Turn = r.owner === 'left' ? 'right' : 'left';
    return {
      match: {
        terrain: carveCrater(match.terrain, x, 9),
        hp: nextHp,
        turn: nextTurn,
        wind: randomWind(rnd, maxWind),
        rocket: null,
      },
      event: { type: 'impact', x, y, hit: victim },
    };
  }

  // Terrain impact check (only within horizontal field bounds)
  if (x >= 0 && x < ROCKET_W && y >= groundYAt(match.terrain, x)) {
    const distL = Math.hypot(x - leftPos.x, y - leftPos.y);
    const distR = Math.hypot(x - rightPos.x, y - rightPos.y);
    const splashVictim: Turn | null = distL <= HIT_RADIUS * 1.15 ? 'left' : distR <= HIT_RADIUS * 1.15 ? 'right' : null;
    const nextHp: [number, number] = [match.hp[0] - (splashVictim === 'left' ? 1 : 0), match.hp[1] - (splashVictim === 'right' ? 1 : 0)];
    const nextTurn: Turn = r.owner === 'left' ? 'right' : 'left';
    return {
      match: {
        terrain: carveCrater(match.terrain, x, 12.5),
        hp: nextHp,
        turn: nextTurn,
        wind: randomWind(rnd, maxWind),
        rocket: null,
      },
      event: { type: 'impact', x, y, hit: splashVictim },
    };
  }

  return {
    match: { ...match, rocket: { x, y, vx, vy, owner: r.owner } },
    event: null,
  };
}

/** Computes a plausible AI shot from the right side toward the left player (accounting for hills & wind). */
export function aiAimRocket(match: RocketMatch, rnd = Math.random, spread = 9): { vx: number; vy: number } {
  const from = playerPos(match.terrain, 'right');
  const to = playerPos(match.terrain, 'left');
  // Choose flight duration based on highest hill obstacle so rocket clears mountains cleanly
  let maxGroundY = Math.min(from.y, to.y);
  for (let x = LEFT_X; x <= RIGHT_X; x++) {
    maxGroundY = Math.min(maxGroundY, groundYAt(match.terrain, x));
  }
  const peakClearance = Math.max(18, from.y - maxGroundY + 18);
  const T = clamp(1.75 + peakClearance * 0.018 + (rnd() - 0.5) * 0.16, 1.6, 2.75);
  // Target slightly noisy around player center so the tablet isn't unfairly robotic
  const aimX = to.x + (rnd() - 0.5) * spread;
  const aimY = to.y + (rnd() - 0.5) * Math.min(4, spread * 0.45);
  const vx = (aimX - from.x - 0.5 * match.wind * T * T) / T;
  const vy = (aimY - from.y - 0.5 * GRAVITY * T * T) / T;
  return { vx, vy };
}

export function rocketWinner(hp: readonly [number, number]): Turn | null {
  if (hp[0] <= 0) return 'right';
  if (hp[1] <= 0) return 'left';
  return null;
}
