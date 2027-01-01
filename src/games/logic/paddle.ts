/* Paddle duel: two paddles, one ball. Field in units of 160 × 100; the canvas scales it. */

export const FIELD_W = 160;
export const FIELD_H = 100;
export const PADDLE_H = 20;
export const PADDLE_W = 2.6;
export const PADDLE_X = 6;
/** how far the paddles stay away from the top and bottom edge: clear of the frame, its round corners and their own glow */
export const PADDLE_GAP = 4;
export const BALL_R = 1.8;
export const WIN_SCORE = 5;
const START_SPEED = 74;
const MAX_SPEED = 190;

export type PaddleDiff = 'easy' | 'medium' | 'hard';

export interface PaddleStageSpec {
  winScore: number;
  startSpeed: number;
  aiSkill: number;
}

/** Progressive solo stages: quick 3-point opener on Easy, ramping to 5 and 7 points with faster ball & AI. */
export const PADDLE_DIFF_SPEC: Record<PaddleDiff, PaddleStageSpec> = {
  easy: { winScore: 3, startSpeed: 68, aiSkill: 0.45 },
  medium: { winScore: 5, startSpeed: 80, aiSkill: 0.72 },
  hard: { winScore: 7, startSpeed: 92, aiSkill: 0.96 },
};

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** how fast its way bends, in radians per second */
  spin?: number;
}

export interface Duel {
  ball: Ball;
  /** centre of the paddles */
  left: number;
  right: number;
  score: [number, number];
  /** seconds until the ball moves (after a point) */
  wait: number;
  /** how fast the two paddles are moving right now (units per second, down is positive) */
  swing?: [number, number];
  /** hits since the serve */
  rally?: number;
}

/** 0 = calm, 1 = the ball glows: a long rally heats up. */
export const rallyHeat = (rally = 0) => clamp((rally - 3) / 11, 0, 1);

const MAX_SPIN = 1.5;
const FULL_SWING = 130;
/** the bend wears off on the way */
const SPIN_FADE = 0.55;
/** never steeper than this, or the ball would only fly up and down */
const STEEPEST = 1.15;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const clampPaddle = (y: number) => clamp(y, PADDLE_H / 2 + PADDLE_GAP, FIELD_H - PADDLE_H / 2 - PADDLE_GAP);

/** the ball in the middle, flying towards `dir` (1 = right) at a slight random angle */
export function serve(dir: 1 | -1, rnd = Math.random, startSpeed = START_SPEED): Ball {
  const angle = (rnd() - 0.5) * 0.9;
  return { x: FIELD_W / 2, y: FIELD_H / 2, vx: Math.cos(angle) * startSpeed * dir, vy: Math.sin(angle) * startSpeed };
}

export const newDuel = (rnd = Math.random, startSpeed = START_SPEED): Duel => ({
  ball: serve(rnd() < 0.5 ? 1 : -1, rnd, startSpeed),
  left: FIELD_H / 2,
  right: FIELD_H / 2,
  score: [0, 0],
  wait: 1,
});

export type DuelEvent = 'hit' | 'wall' | 'pointLeft' | 'pointRight' | null;

/** Moves the ball by `dt` seconds using sub-steps for smooth high-speed motion and crisp paddle hits. */
export function step(d: Duel, dt: number, rnd = Math.random, startSpeed = START_SPEED): { duel: Duel; event: DuelEvent } {
  if (d.wait > 0) return { duel: { ...d, wait: Math.max(0, d.wait - dt) }, event: null };
  const b = { ...d.ball };
  const substeps = 4;
  const subDt = dt / substeps;
  let event: DuelEvent = null;
  let rally = d.rally ?? 0;

  const hit = (paddleY: number, side: 1 | -1, swing: number) => {
    const off = (b.y - paddleY) / (PADDLE_H / 2);
    // pushed right into the corner it covers the gap as well, so that no ball slips through behind it
    const cornered = (off < 0 && paddleY <= clampPaddle(0)) || (off > 0 && paddleY >= clampPaddle(FIELD_H));
    if (Math.abs(off) > 1.15 && !cornered) return false;
    const speed = Math.min(MAX_SPEED, Math.hypot(b.vx, b.vy) * 1.06);
    const angle = clamp(off, -1, 1) * 1.0;
    b.vx = Math.cos(angle) * speed * side;
    b.vy = Math.sin(angle) * speed;
    // a swipe while hitting bends the way in the direction of the swipe
    b.spin = clamp(swing / FULL_SWING, -1, 1) * MAX_SPIN * side;
    if (Math.abs(b.spin) < 0.25) b.spin = 0;
    rally++;
    return true;
  };

  for (let s = 0; s < substeps; s++) {
    if (b.spin) {
      const dir = Math.sign(b.vx);
      const speed = Math.hypot(b.vx, b.vy);
      const angle = clamp(Math.atan2(b.vy, Math.abs(b.vx)) + b.spin * dir * subDt, -STEEPEST, STEEPEST);
      b.vx = Math.cos(angle) * speed * dir;
      b.vy = Math.sin(angle) * speed;
      b.spin *= Math.pow(SPIN_FADE, subDt);
    }
    b.x += b.vx * subDt;
    b.y += b.vy * subDt;
    if (b.y < BALL_R || b.y > FIELD_H - BALL_R) {
      b.y = clamp(b.y, BALL_R, FIELD_H - BALL_R);
      b.vy = -b.vy;
      // off the wall it turns the other way round, and more tamely
      if (b.spin) b.spin *= -0.5;
      event = event ?? 'wall';
    }
    if (b.vx < 0 && b.x - BALL_R <= PADDLE_X + PADDLE_W / 2 && b.x > PADDLE_X - PADDLE_W) {
      if (hit(d.left, 1, d.swing?.[0] ?? 0)) {
        b.x = PADDLE_X + PADDLE_W / 2 + BALL_R;
        event = 'hit';
      }
    } else if (b.vx > 0 && b.x + BALL_R >= FIELD_W - PADDLE_X - PADDLE_W / 2 && b.x < FIELD_W - PADDLE_X + PADDLE_W) {
      if (hit(d.right, -1, d.swing?.[1] ?? 0)) {
        b.x = FIELD_W - PADDLE_X - PADDLE_W / 2 - BALL_R;
        event = 'hit';
      }
    }
    if (b.x < -BALL_R * 2) {
      return {
        duel: { ...d, ball: serve(-1, rnd, startSpeed), score: [d.score[0], d.score[1] + 1], wait: 1, rally: 0 },
        event: 'pointRight',
      };
    }
    if (b.x > FIELD_W + BALL_R * 2) {
      return {
        duel: { ...d, ball: serve(1, rnd, startSpeed), score: [d.score[0] + 1, d.score[1]], wait: 1, rally: 0 },
        event: 'pointLeft',
      };
    }
  }
  return { duel: { ...d, ball: b, rally }, event };
}

/** the tablet's paddle: follows the ball with limited speed and a little lag, so it can be beaten */
export function aiMove(d: Duel, dt: number, skill = 0.75): number {
  const target = d.ball.vx > 0 ? d.ball.y : FIELD_H / 2;
  const maxStep = (55 + 50 * skill) * dt;
  return clampPaddle(d.right + clamp(target - d.right, -maxStep, maxStep));
}

export const winner = (d: Duel, winScore = WIN_SCORE): 'left' | 'right' | null =>
  d.score[0] >= winScore ? 'left' : d.score[1] >= winScore ? 'right' : null;
