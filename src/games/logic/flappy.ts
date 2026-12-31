/**
 * Pure, deterministic flight engine of "Flatterflug": a butterfly between hedges.
 * Coordinate space: 160 × 100 (16:10 widescreen flight).
 * Includes progressive stages (Stage 1: wide welcoming gaps -> Stage 2+: faster flight -> Stage 3+: oscillating gates),
 * forgiving hitbox, and collectible bonus stars!
 */

export const FLAPPY_W = 160;
export const FLAPPY_H = 100;
export const GROUND_Y = 90;
export const BIRD_X = 44;
export const BIRD_R = 4.2;
/** Slightly forgiving collision radius so brushing the leaves feels fair and exciting */
export const BIRD_HIT_R = 3.35;
export const PIPE_W = 14.5;
/** Closer to the leaves than this counts as daring and gives an extra point. */
export const CLOSE_CALL = 2.6;

const GRAVITY = 152;
const FLAP_VY = -55;
const MAX_FALL_VY = 92;

export interface FlappyPipe {
  id: number;
  x: number;
  gapY: number;
  baseGapY: number;
  gapH: number;
  passed: boolean;
  /** closest the butterfly came to its leaves, and whether that has been judged */
  nearest: number;
  judged: boolean;
  /** Gentle vertical oscillation on Stage 3+ */
  oscAmp: number;
  oscSpeed: number;
  oscPhase: number;
  /** Optional collectible golden star floating in the gap */
  hasStar?: boolean;
  starCollected?: boolean;
}

export type FlappyEvent =
  | { kind: 'flap' }
  | { kind: 'pass'; score: number; x: number; y: number }
  | { kind: 'close'; x: number; y: number; top: boolean }
  | { kind: 'star'; x: number; y: number }
  | { kind: 'stageUp'; stage: number }
  | { kind: 'crash'; x: number; y: number };

export interface FlappyGame {
  y: number;
  vy: number;
  launched: boolean;
  score: number;
  /** hedges passed: these alone make it faster, extra points do not */
  gates: number;
  stars: number;
  stage: number;
  time: number;
  scroll: number;
  wingPhase: number;
  nextPipeId: number;
  pipes: FlappyPipe[];
  over: boolean;
}

export interface FlappyStageSpec {
  stage: number;
  speed: number;
  gapH: number;
  spacing: number;
  oscChance: number;
}

/** Progressive stage curve: Stage 1 is brisk & inviting (5 gates to reach Stage 2), ramping smoothly afterward. */
export function flappyStageForGates(gates: number): number {
  if (gates < 5) return 1;
  if (gates < 12) return 2;
  if (gates < 21) return 3;
  return 4 + Math.floor((gates - 21) / 10);
}

export function flappyStageSpec(stage: number): FlappyStageSpec {
  return {
    stage,
    speed: Math.min(68, 42 + (stage - 1) * 4.5),
    gapH: Math.max(23.5, 31 - (stage - 1) * 1.4),
    spacing: Math.max(52, 62 - (stage - 1) * 1.8),
    oscChance: stage >= 3 ? Math.min(0.65, 0.28 + (stage - 3) * 0.14) : 0,
  };
}

function makePipe(id: number, x: number, stage: number, rand: () => number): FlappyPipe {
  const spec = flappyStageSpec(stage);
  const margin = 12 + spec.gapH / 2;
  const baseGapY = margin + rand() * (GROUND_Y - margin * 2);
  const oscillates = rand() < spec.oscChance;
  const oscAmp = oscillates ? 4.5 + Math.min(4.5, (stage - 3) * 1.2) : 0;
  const clampedBase = Math.max(margin + oscAmp, Math.min(GROUND_Y - margin - oscAmp, baseGapY));
  return {
    id,
    x,
    gapY: clampedBase,
    baseGapY: clampedBase,
    gapH: spec.gapH,
    passed: false,
    nearest: Infinity,
    judged: false,
    oscAmp,
    oscSpeed: 1.4 + rand() * 0.7,
    oscPhase: rand() * Math.PI * 2,
    hasStar: rand() < 0.35,
    starCollected: false,
  };
}

export function newFlappyGame(): FlappyGame {
  return {
    y: 44,
    vy: 0,
    launched: false,
    score: 0,
    gates: 0,
    stars: 0,
    stage: 1,
    time: 0,
    scroll: 0,
    wingPhase: 0,
    nextPipeId: 1,
    pipes: [],
    over: false,
  };
}

/** Triggers a wing flap (also starts the flight cleanly on the first tap). */
export function flapBird(prev: FlappyGame, rand = Math.random): { game: FlappyGame; flapped: boolean } {
  if (prev.over) return { game: prev, flapped: false };
  const pipes =
    prev.launched || prev.pipes.length > 0
      ? prev.pipes
      : [makePipe(1, FLAPPY_W + 14, 1, rand), makePipe(2, FLAPPY_W + 14 + 62, 1, rand), makePipe(3, FLAPPY_W + 14 + 124, 1, rand)];
  const nextPipeId = prev.launched || prev.pipes.length > 0 ? prev.nextPipeId : 4;
  return {
    game: {
      ...prev,
      launched: true,
      vy: FLAP_VY,
      wingPhase: Math.PI,
      pipes,
      nextPipeId,
    },
    flapped: true,
  };
}

function circleIntersectsRect(cx: number, cy: number, r: number, rx: number, ry: number, rw: number, rh: number): boolean {
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < r * r;
}

export function stepFlappy(prev: FlappyGame, dtRaw: number, rand = Math.random): { game: FlappyGame; events: FlappyEvent[] } {
  if (prev.over) return { game: prev, events: [] };
  const dt = Math.min(0.032, Math.max(0.001, dtRaw));
  const events: FlappyEvent[] = [];

  // Gentle idle hover before the player's first tap
  if (!prev.launched) {
    const time = prev.time + dt;
    return {
      game: {
        ...prev,
        time,
        scroll: prev.scroll + 18 * dt,
        y: 44 + Math.sin(time * 4.2) * 3.2,
        wingPhase: time * 10,
      },
      events,
    };
  }

  const spec = flappyStageSpec(prev.stage);
  const time = prev.time + dt;
  const vy = Math.min(MAX_FALL_VY, prev.vy + GRAVITY * dt);
  const y = prev.y + vy * dt;
  const scroll = prev.scroll + spec.speed * dt;

  const g: FlappyGame = {
    ...prev,
    y,
    vy,
    time,
    scroll,
    wingPhase: prev.wingPhase + dt * (vy < 0 ? 20 : 9),
    pipes: prev.pipes.map((p) => {
      const nx = p.x - spec.speed * dt;
      const ny = p.oscAmp > 0 ? p.baseGapY + Math.sin(time * p.oscSpeed + p.oscPhase) * p.oscAmp : p.baseGapY;
      return { ...p, x: nx, gapY: ny };
    }),
  };

  // Spawn upcoming pipes smoothly on the right edge
  const rightmost = g.pipes.reduce((mx, p) => Math.max(mx, p.x), 0);
  if (rightmost < FLAPPY_W + 24) {
    const nextX = Math.max(FLAPPY_W + 18, rightmost + spec.spacing);
    g.pipes.push(makePipe(g.nextPipeId++, nextX, g.stage, rand));
  }
  g.pipes = g.pipes.filter((p) => p.x + PIPE_W > -12);

  // Check star pickups, gate passes, and collisions
  let crashed = false;
  for (const p of g.pipes) {
    // Collectible star centered in gap
    if (p.hasStar && !p.starCollected) {
      const sx = p.x + PIPE_W / 2;
      const sy = p.gapY;
      if ((BIRD_X - sx) ** 2 + (g.y - sy) ** 2 < (BIRD_R + 4.2) ** 2) {
        p.starCollected = true;
        g.stars += 1;
        events.push({ kind: 'star', x: sx, y: sy });
      }
    }

    // Score gate pass
    if (!p.passed && p.x + PIPE_W / 2 < BIRD_X) {
      p.passed = true;
      g.score += 1;
      g.gates += 1;
      events.push({ kind: 'pass', score: g.score, x: BIRD_X, y: g.y });
      const nextStage = flappyStageForGates(g.gates);
      if (nextStage > g.stage) {
        g.stage = nextStage;
        events.push({ kind: 'stageUp', stage: nextStage });
      }
    }

    // Top pipe & bottom pipe hitboxes
    const topH = Math.max(0, p.gapY - p.gapH / 2);
    const botY = p.gapY + p.gapH / 2;
    const botH = Math.max(0, GROUND_Y - botY);
    if (
      circleIntersectsRect(BIRD_X, g.y, BIRD_HIT_R, p.x, 0, PIPE_W, topH) ||
      circleIntersectsRect(BIRD_X, g.y, BIRD_HIT_R, p.x, botY, PIPE_W, botH)
    ) {
      crashed = true;
    }

    // how close it was, told once the hedge is behind the butterfly
    if (p.x < BIRD_X + BIRD_HIT_R && p.x + PIPE_W > BIRD_X - BIRD_HIT_R) {
      const above = g.y - topH - BIRD_HIT_R;
      const below = botY - g.y - BIRD_HIT_R;
      const near = Math.min(above, below);
      if (near < Math.abs(p.nearest)) p.nearest = above < below ? -near : near;
    } else if (!p.judged && p.x + PIPE_W <= BIRD_X - BIRD_HIT_R) {
      p.judged = true;
      if (Math.abs(p.nearest) < CLOSE_CALL) {
        g.score += 1;
        const top = p.nearest < 0;
        events.push({ kind: 'close', x: p.x + PIPE_W / 2, y: top ? topH : botY, top });
      }
    }
  }

  // Ceiling softly clamps; ground causes crash
  if (g.y < BIRD_R + 1) {
    g.y = BIRD_R + 1;
    if (g.vy < 0) g.vy = 0;
  }
  if (g.y + BIRD_HIT_R >= GROUND_Y) {
    g.y = GROUND_Y - BIRD_HIT_R;
    crashed = true;
  }

  if (crashed) {
    g.over = true;
    events.push({ kind: 'crash', x: BIRD_X, y: g.y });
  }

  return { game: g, events };
}
