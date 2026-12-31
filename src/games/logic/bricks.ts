/* Brick breaker: a horizontal paddle bounces balls into brick patterns with falling power-ups. */

export const BRICK_FIELD_W = 160;
export const BRICK_FIELD_H = 100;
export const PADDLE_Y = 92;
export const BASE_PADDLE_W = 26;
export const WIDE_PADDLE_W = 38;
export const PADDLE_H = 2.8;
export const BALL_R = 1.8;
export const BALL_SPEED = 66;
export const MAX_BALLS = 5;

export type PowerUpKind = 'pierce' | 'multi' | 'shield' | 'wide';

export const POWERUP_KINDS: readonly PowerUpKind[] = ['pierce', 'multi', 'shield', 'wide'];

export interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  powerUp?: PowerUpKind;
}

export interface BrickBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface FallingPowerUp {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  vy: number;
}

export interface BrickGame {
  level: number;
  score: number;
  lives: number;
  paddleX: number;
  paddleW: number;
  balls: BrickBall[];
  bricks: Brick[];
  drops: FallingPowerUp[];
  pierceTimer: number;
  shieldTimer: number;
  wideTimer: number;
  launched: boolean;
}

export interface BrickStepEvent {
  type: 'paddle' | 'wall' | 'shield' | 'brickHit' | 'brickBreak' | 'powerup' | 'lifeLost' | 'levelClear' | 'gameOver';
  x?: number;
  y?: number;
  color?: string;
  kind?: PowerUpKind;
  /** the brick that broke, and the way the ball came: its pieces fly on, its neighbours are shoved */
  brick?: Brick;
  vx?: number;
  vy?: number;
}

const PALETTE = ['#f43f5e', '#fb923c', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6'];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

let nextDropId = 1;

/** Bricks lying directly beside, above or below. */
export function touching(bricks: readonly Brick[], of: Brick): Brick[] {
  const near = 2.2;
  return bricks.filter((b) => {
    if (b.id === of.id || b.hp <= 0) return false;
    const gapX = Math.max(b.x - (of.x + of.w), of.x - (b.x + b.w));
    const gapY = Math.max(b.y - (of.y + of.h), of.y - (b.y + b.h));
    return (gapX < 0 && gapY < near) || (gapY < 0 && gapX < near);
  });
}

/** Is a ball about to hit the very last brick? (then time may hold its breath) */
export function closingIn(g: BrickGame): boolean {
  const last = g.bricks[0];
  if (!g.launched || g.bricks.length !== 1 || (last.hp > 1 && g.pierceTimer <= 0)) return false;
  const cx = last.x + last.w / 2;
  const cy = last.y + last.h / 2;
  return g.balls.some((b) => Math.hypot(cx - b.x, cy - b.y) < 19 && (cx - b.x) * b.vx + (cy - b.y) * b.vy > 0);
}

/**
 * Builds progressive brick patterns: Level 1–3 start briskly with fewer bricks so players
 * clear levels and earn highscores quickly, before ramping into full 10×6 formations.
 */
export function buildLevel(level: number, rnd = Math.random): Brick[] {
  const cols = level === 1 ? 7 : level === 2 ? 8 : level === 3 ? 9 : 10;
  const rows = level === 1 ? 3 : level === 2 ? 4 : level === 3 ? 5 : 6;
  const marginX = level === 1 ? 18 : level === 2 ? 14 : level === 3 ? 10 : 8;
  const topY = 9;
  const gap = 1.6;
  const bw = (BRICK_FIELD_W - marginX * 2 - gap * (cols - 1)) / cols;
  const bh = level <= 2 ? 5.2 : 4.6;
  const pattern = (level - 1) % 6;
  const loopBoost = Math.floor((level - 1) / 6);
  const powerRate = level <= 2 ? 0.3 : 0.22;
  const bricks: Brick[] = [];
  let id = 1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let include = true;
      let hp: number;

      if (level === 1) {
        // Starter chevron: 17 single-hit bricks, fast and rewarding
        include = !(r === 2 && (c === 0 || c === cols - 1 || c === 3));
        hp = 1;
      } else if (level === 2) {
        // Diamond wave: ~24 bricks with a few 2-HP center bricks
        const dist = Math.abs(c - (cols - 1) / 2) + Math.abs(r - (rows - 1) / 2);
        include = dist <= 3.6;
        hp = r === 0 && c >= 2 && c <= cols - 3 ? 2 : 1;
      } else if (level === 3) {
        // Fortress gate: ~31 bricks
        const gate = r >= 3 && c >= 3 && c <= 5;
        include = !gate;
        hp = r === 0 ? 2 : 1;
      } else if (pattern === 0) {
        hp = r === 0 && loopBoost > 0 ? 2 : 1;
      } else if (pattern === 1) {
        const inset = rows - 1 - r;
        include = c >= Math.floor(inset / 2) && c <= cols - 1 - Math.floor(inset / 2);
        hp = r <= 1 ? 2 : 1;
      } else if (pattern === 2) {
        const gate = r >= 4 && c >= 3 && c <= 6;
        include = !gate && (r !== 1 || c % 2 === 0 || c === 0 || c === cols - 1);
        hp = r === 0 || c === 0 || c === cols - 1 ? 2 : 1;
      } else if (pattern === 3) {
        include = (r + c) % 2 === 0 || r === 0;
        hp = r === 0 ? 2 : 1;
      } else if (pattern === 4) {
        const dist = Math.abs(c - 4.5) + Math.abs(r - 2.5);
        include = dist <= 4.5;
        hp = dist <= 1.5 ? 2 : 1;
      } else {
        include = !(r === 3 && (c === 2 || c === 7));
        hp = r === 0 || r === 5 ? 2 : 1;
      }

      if (!include) continue;
      if (loopBoost > 0 && r < loopBoost && hp < 2) hp = 2;

      const hasPower = rnd() < powerRate;
      const powerUp = hasPower ? POWERUP_KINDS[Math.floor(rnd() * POWERUP_KINDS.length)] : undefined;

      bricks.push({
        id: id++,
        x: marginX + c * (bw + gap),
        y: topY + r * (bh + gap),
        w: bw,
        h: bh,
        hp,
        maxHp: hp,
        color: PALETTE[(r + pattern) % PALETTE.length],
        powerUp,
      });
    }
  }
  return bricks;
}

export function restingBall(paddleX: number): BrickBall {
  return { x: paddleX, y: PADDLE_Y - PADDLE_H / 2 - BALL_R - 0.2, vx: 0, vy: 0 };
}

export function launchBall(paddleX: number, level: number, rnd = Math.random): BrickBall {
  const speed = BALL_SPEED + Math.min(22, (level - 1) * 3.5);
  const angle = -Math.PI / 2 + (rnd() - 0.5) * 0.65;
  return {
    x: paddleX,
    y: PADDLE_Y - PADDLE_H / 2 - BALL_R - 0.2,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

export function newBrickGame(rnd = Math.random): BrickGame {
  const paddleX = BRICK_FIELD_W / 2;
  return {
    level: 1,
    score: 0,
    lives: 3,
    paddleX,
    paddleW: BASE_PADDLE_W,
    balls: [restingBall(paddleX)],
    bricks: buildLevel(1, rnd),
    drops: [],
    pierceTimer: 0,
    shieldTimer: 0,
    wideTimer: 0,
    launched: false,
  };
}

export function clampBrickPaddle(x: number, paddleW: number): number {
  const half = paddleW / 2 + 1;
  return clamp(x, half, BRICK_FIELD_W - half);
}

/** Shifts the paddle horizontally by a relative delta without teleporting on distant taps. */
export function dragBrickPaddle(paddleX: number, deltaX: number, paddleW: number): number {
  return clampBrickPaddle(paddleX + deltaX, paddleW);
}

/** Advances the Brick Breaker simulation by `dt` seconds and returns all discrete events for audio/haptics/FX. */
export function stepBricks(g: BrickGame, dt: number, rnd = Math.random): { game: BrickGame; events: BrickStepEvent[] } {
  const events: BrickStepEvent[] = [];
  let pierceTimer = Math.max(0, g.pierceTimer - dt);
  let shieldTimer = Math.max(0, g.shieldTimer - dt);
  let wideTimer = Math.max(0, g.wideTimer - dt);
  const paddleW = wideTimer > 0 ? WIDE_PADDLE_W : BASE_PADDLE_W;
  const paddleX = clampBrickPaddle(g.paddleX, paddleW);

  if (!g.launched) {
    return {
      game: { ...g, paddleX, paddleW, balls: [restingBall(paddleX)], pierceTimer, shieldTimer, wideTimer },
      events,
    };
  }

  let score = g.score;
  let lives = g.lives;
  const bricks = g.bricks.map((b) => ({ ...b }));
  const nextDrops: FallingPowerUp[] = [];

  // Move power-up capsules & check paddle catch
  for (const d of g.drops) {
    const ny = d.y + d.vy * dt;
    const hitPaddle =
      ny + 2.4 >= PADDLE_Y - PADDLE_H / 2 && ny - 2.4 <= PADDLE_Y + PADDLE_H / 2 && Math.abs(d.x - paddleX) <= paddleW / 2 + 2.5;
    if (hitPaddle) {
      events.push({ type: 'powerup', x: d.x, y: PADDLE_Y, kind: d.kind });
      score += 25;
      if (d.kind === 'pierce') pierceTimer = 9;
      else if (d.kind === 'shield') shieldTimer = 12;
      else if (d.kind === 'wide') wideTimer = 12;
      continue;
    }
    if (ny < BRICK_FIELD_H + 5) nextDrops.push({ ...d, y: ny });
  }

  // Apply pending multiball spawns separately after moving balls cleanly
  let multiRequested = events.filter((e) => e.type === 'powerup' && e.kind === 'multi').length;

  const survivingBalls: BrickBall[] = [];
  const piercing = pierceTimer > 0;

  for (const raw of g.balls) {
    const b = { ...raw };
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // Left / right walls
    if (b.x < BALL_R) {
      b.x = BALL_R;
      b.vx = Math.abs(b.vx);
      events.push({ type: 'wall', x: b.x, y: b.y });
    } else if (b.x > BRICK_FIELD_W - BALL_R) {
      b.x = BRICK_FIELD_W - BALL_R;
      b.vx = -Math.abs(b.vx);
      events.push({ type: 'wall', x: b.x, y: b.y });
    }

    // Ceiling
    if (b.y < BALL_R) {
      b.y = BALL_R;
      b.vy = Math.abs(b.vy);
      events.push({ type: 'wall', x: b.x, y: b.y });
    }

    // Paddle bounce (only when moving downward)
    if (
      b.vy > 0 &&
      b.y + BALL_R >= PADDLE_Y - PADDLE_H / 2 &&
      b.y - BALL_R <= PADDLE_Y + PADDLE_H &&
      Math.abs(b.x - paddleX) <= paddleW / 2 + BALL_R * 0.9
    ) {
      const off = clamp((b.x - paddleX) / (paddleW / 2), -1, 1);
      const speed = Math.min(98, Math.hypot(b.vx, b.vy) * 1.015);
      const angle = -Math.PI / 2 + off * 1.05;
      b.x = clamp(b.x, BALL_R, BRICK_FIELD_W - BALL_R);
      b.y = PADDLE_Y - PADDLE_H / 2 - BALL_R;
      b.vx = Math.cos(angle) * speed;
      b.vy = Math.sin(angle) * speed;
      events.push({ type: 'paddle', x: b.x, y: b.y });
    }

    // Brick collisions (one brick per substep keeps multi-brick hits predictable)
    for (let i = 0; i < bricks.length; i++) {
      const br = bricks[i];
      if (br.hp <= 0) continue;
      const nearX = clamp(b.x, br.x, br.x + br.w);
      const nearY = clamp(b.y, br.y, br.y + br.h);
      const dx = b.x - nearX;
      const dy = b.y - nearY;
      if (dx * dx + dy * dy <= BALL_R * BALL_R) {
        const { vx, vy } = b;
        if (!piercing) {
          const overlapX = Math.min(b.x + BALL_R - br.x, br.x + br.w - (b.x - BALL_R));
          const overlapY = Math.min(b.y + BALL_R - br.y, br.y + br.h - (b.y - BALL_R));
          if (overlapX < overlapY) b.vx = -b.vx;
          else b.vy = -b.vy;
        }
        br.hp = piercing ? 0 : br.hp - 1;
        if (br.hp <= 0) {
          score += br.maxHp * 10;
          events.push({ type: 'brickBreak', x: br.x + br.w / 2, y: br.y + br.h / 2, color: br.color, brick: br, vx, vy });
          // the blow goes on into the neighbours: thick ones get a crack
          for (const nb of touching(bricks, br))
            if (nb.hp > 1) {
              nb.hp--;
              events.push({ type: 'brickHit', x: nb.x + nb.w / 2, y: nb.y + nb.h / 2, color: nb.color });
            }
          if (br.powerUp) {
            nextDrops.push({
              id: nextDropId++,
              kind: br.powerUp,
              x: br.x + br.w / 2,
              y: br.y + br.h / 2,
              vy: 26,
            });
          }
        } else {
          score += 5;
          events.push({ type: 'brickHit', x: br.x + br.w / 2, y: br.y + br.h / 2, color: br.color });
        }
        if (!piercing) break;
      }
    }

    // Bottom shield or out of bounds
    if (b.y + BALL_R >= BRICK_FIELD_H - 1.5 && shieldTimer > 0 && b.vy > 0) {
      b.y = BRICK_FIELD_H - 1.5 - BALL_R;
      b.vy = -Math.abs(b.vy);
      events.push({ type: 'shield', x: b.x, y: BRICK_FIELD_H - 1.5 });
    }
    if (b.y - BALL_R <= BRICK_FIELD_H) {
      survivingBalls.push(b);
    }
  }

  const remainingBricks = bricks.filter((b) => b.hp > 0);

  // Split balls when multiball was caught
  while (multiRequested > 0 && survivingBalls.length > 0 && survivingBalls.length < MAX_BALLS) {
    multiRequested--;
    const src = survivingBalls[0];
    const speed = Math.hypot(src.vx, src.vy) || BALL_SPEED;
    const baseAngle = Math.atan2(src.vy, src.vx);
    for (const deltaAngle of [-0.36, 0.36]) {
      if (survivingBalls.length >= MAX_BALLS) break;
      const a = baseAngle + deltaAngle;
      survivingBalls.push({ x: src.x, y: src.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed });
    }
  }

  // Level cleared!
  if (remainingBricks.length === 0) {
    const nextLevel = g.level + 1;
    events.push({ type: 'levelClear' });
    return {
      game: {
        level: nextLevel,
        score: score + 100,
        lives,
        paddleX,
        paddleW: BASE_PADDLE_W,
        balls: [restingBall(paddleX)],
        bricks: buildLevel(nextLevel, rnd),
        drops: [],
        pierceTimer: 0,
        shieldTimer: 0,
        wideTimer: 0,
        launched: false,
      },
      events,
    };
  }

  // Ball lost check
  if (survivingBalls.length === 0) {
    lives--;
    if (lives <= 0) {
      events.push({ type: 'gameOver' });
      return {
        game: {
          ...g,
          score,
          lives: 0,
          paddleX,
          paddleW: BASE_PADDLE_W,
          balls: [],
          bricks: remainingBricks,
          drops: [],
          pierceTimer: 0,
          shieldTimer: 0,
          wideTimer: 0,
          launched: false,
        },
        events,
      };
    }
    events.push({ type: 'lifeLost' });
    return {
      game: {
        ...g,
        score,
        lives,
        paddleX,
        paddleW: BASE_PADDLE_W,
        balls: [restingBall(paddleX)],
        bricks: remainingBricks,
        drops: [],
        pierceTimer: 0,
        shieldTimer: 0,
        wideTimer: 0,
        launched: false,
      },
      events,
    };
  }

  return {
    game: {
      ...g,
      score,
      lives,
      paddleX,
      paddleW: wideTimer > 0 ? WIDE_PADDLE_W : BASE_PADDLE_W,
      balls: survivingBalls,
      bricks: remainingBricks,
      drops: nextDrops,
      pierceTimer,
      shieldTimer,
      wideTimer,
      launched: true,
    },
    events,
  };
}
