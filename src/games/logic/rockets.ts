/* Rocket Duel: two players stand on opposite sides of hills and fire rockets by pulling back and letting go. */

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
export type AmmoType = 'standard' | 'cluster' | 'heavy';

export const DEFAULT_AMMO: Record<AmmoType, number> = { standard: 99, cluster: 2, heavy: 2 };

export interface RocketProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: Turn;
  ammo?: AmmoType;
  submunition?: boolean;
}

export interface RocketMatch {
  terrain: number[]; // height (pixels from bottom, 0..ROCKET_H) for x = 0..ROCKET_W-1 -> groundY = ROCKET_H - terrain[x]
  hp: [number, number];
  turn: Turn;
  wind: number; // horizontal acceleration
  rocket: RocketProjectile | null;
  bomblets?: RocketProjectile[];
  ammo?: [Record<AmmoType, number>, Record<AmmoType, number>];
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

/** The wind turns slowly, so what the last shot taught still helps with the next one. */
export function driftWind(wind: number, rnd = Math.random, maxWind = 11): number {
  return Math.round(clamp(wind + (rnd() * 2 - 1) * maxWind * 0.35, -maxWind, maxWind) * 10) / 10;
}

export function newRocketMatch(rnd = Math.random, stage?: number): RocketMatch {
  const freshAmmo = (): [Record<AmmoType, number>, Record<AmmoType, number>] => [{ ...DEFAULT_AMMO }, { ...DEFAULT_AMMO }];
  if (stage !== undefined) {
    const spec = rocketStageSpec(stage);
    return {
      terrain: createTerrain(rnd, spec.peakMin, spec.peakSpan),
      hp: [spec.playerHp, spec.enemyHp],
      turn: 'left',
      wind: randomWind(rnd, spec.maxWind),
      rocket: null,
      ammo: freshAmmo(),
    };
  }
  return {
    terrain: createTerrain(rnd),
    hp: [START_HP, START_HP],
    turn: 'left',
    wind: randomWind(rnd),
    rocket: null,
    ammo: freshAmmo(),
  };
}

/** Fires a projectile of `ammo` from the active side and consumes limited special rounds. */
export function fireRocket(match: RocketMatch, x: number, y: number, vx: number, vy: number, ammo: AmmoType = 'standard'): RocketMatch {
  const sideIdx = match.turn === 'left' ? 0 : 1;
  const curAmmo: [Record<AmmoType, number>, Record<AmmoType, number>] = match.ammo
    ? [{ ...match.ammo[0] }, { ...match.ammo[1] }]
    : [{ ...DEFAULT_AMMO }, { ...DEFAULT_AMMO }];
  const chosen: AmmoType = ammo !== 'standard' && (curAmmo[sideIdx][ammo] ?? 0) > 0 ? ammo : 'standard';
  if (chosen !== 'standard') curAmmo[sideIdx][chosen] = Math.max(0, curAmmo[sideIdx][chosen] - 1);
  return {
    ...match,
    ammo: curAmmo,
    rocket: { x, y, vx, vy, owner: match.turn, ammo: chosen },
  };
}

/** Returns launch position of a player (slightly above ground pad). */
export function playerPos(terrain: readonly number[], side: Turn): { x: number; y: number } {
  const x = side === 'left' ? LEFT_X : RIGHT_X;
  return { x, y: groundYAt(terrain, x) - 4.2 };
}

/** Converts a pull away from the launcher `(pullX, pullY)` relative to anchor into launch velocity, power & angle. */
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

export type RocketImpactEvent = { type: 'impact'; x: number; y: number; hit: Turn | null; ammo?: AmmoType; damage?: number };
export type RocketEvent = RocketImpactEvent | { type: 'split'; x: number; y: number } | { type: 'out' } | null;

/** Steps active rocket or cluster bomblets by `dt` seconds and resolves splits, terrain craters & hits. */
export function stepRocket(
  match: RocketMatch,
  dt: number,
  rnd = Math.random,
  maxWind = 11,
): { match: RocketMatch; event: RocketEvent; events?: RocketEvent[] } {
  const activeList: RocketProjectile[] = match.rocket ? [match.rocket] : [...(match.bomblets ?? [])];
  if (activeList.length === 0) return { match, event: null };

  // Cluster mid-air split near apex once rocket starts descending
  const single = match.rocket;
  if (single && single.ammo === 'cluster' && !single.submunition && single.vy >= 6) {
    const spreads = [-22, -11, 0, 11, 22];
    const bomblets: RocketProjectile[] = spreads.map((dvx) => ({
      x: single.x,
      y: single.y,
      vx: single.vx + dvx,
      vy: single.vy - 4,
      owner: single.owner,
      ammo: 'cluster',
      submunition: true,
    }));
    const splitEv: RocketEvent = { type: 'split', x: single.x, y: single.y };
    return {
      match: { ...match, rocket: null, bomblets },
      event: splitEv,
      events: [splitEv],
    };
  }

  let terrain = match.terrain;
  const hp: [number, number] = [match.hp[0], match.hp[1]];
  const leftPos = playerPos(terrain, 'left');
  const rightPos = playerPos(terrain, 'right');
  const surviving: RocketProjectile[] = [];
  const emitted: RocketEvent[] = [];
  const owner = activeList[0].owner;

  for (const r of activeList) {
    const ammo = r.ammo ?? 'standard';
    const gravityMul = ammo === 'heavy' ? 1.12 : 1;
    const vx = r.vx + match.wind * dt;
    const vy = r.vy + GRAVITY * gravityMul * dt;
    const x = r.x + r.vx * dt + 0.5 * match.wind * dt * dt;
    const y = r.y + r.vy * dt + 0.5 * GRAVITY * gravityMul * dt * dt;

    if (x < -10 || x > ROCKET_W + 10 || y > ROCKET_H + 10) {
      emitted.push({ type: 'out' });
      continue;
    }

    const craterR = ammo === 'heavy' ? 19.5 : r.submunition ? 7.2 : 12.5;
    const splashR = ammo === 'heavy' ? HIT_RADIUS * 1.65 : r.submunition ? HIT_RADIUS * 0.95 : HIT_RADIUS * 1.15;

    const hitLeft = r.owner === 'right' && Math.hypot(x - leftPos.x, y - leftPos.y) <= HIT_RADIUS;
    const hitRight = r.owner === 'left' && Math.hypot(x - rightPos.x, y - rightPos.y) <= HIT_RADIUS;
    if (hitLeft || hitRight) {
      const dmg = ammo === 'heavy' ? 2 : 1;
      const victim: Turn = hitLeft ? 'left' : 'right';
      hp[hitLeft ? 0 : 1] -= dmg;
      terrain = carveCrater(terrain, x, ammo === 'heavy' ? 16 : r.submunition ? 6.5 : 9);
      emitted.push({ type: 'impact', x, y, hit: victim, ammo, damage: dmg });
      continue;
    }

    if (x >= 0 && x < ROCKET_W && y >= groundYAt(terrain, x)) {
      const distL = Math.hypot(x - leftPos.x, y - leftPos.y);
      const distR = Math.hypot(x - rightPos.x, y - rightPos.y);
      const splashVictim: Turn | null = distL <= splashR ? 'left' : distR <= splashR ? 'right' : null;
      let dmg = 0;
      if (splashVictim) {
        const directDist = splashVictim === 'left' ? distL : distR;
        dmg = ammo === 'heavy' && directDist <= HIT_RADIUS ? 2 : 1;
        hp[splashVictim === 'left' ? 0 : 1] -= dmg;
      }
      terrain = carveCrater(terrain, x, craterR);
      emitted.push({ type: 'impact', x, y, hit: splashVictim, ammo, damage: dmg });
      continue;
    }

    surviving.push({ ...r, x, y, vx, vy });
  }

  if (surviving.length > 0) {
    return {
      match: {
        ...match,
        terrain,
        hp,
        rocket: match.rocket ? surviving[0] : null,
        bomblets: match.rocket ? undefined : surviving,
      },
      event: emitted[0] ?? null,
      events: emitted,
    };
  }

  const nextTurn: Turn = owner === 'left' ? 'right' : 'left';
  return {
    match: {
      ...match,
      terrain,
      hp,
      turn: nextTurn,
      // the same wind for both, then it turns a little
      wind: owner === 'left' ? match.wind : driftWind(match.wind, rnd, maxWind),
      rocket: null,
      bomblets: undefined,
    },
    event: emitted[0] ?? null,
    events: emitted,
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
