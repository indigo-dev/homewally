import { describe, expect, it } from 'vitest';
import { closingIn, newBrickGame, stepBricks, touching, type Brick } from './logic/bricks';
import { CLOSE_CALL, BIRD_HIT_R, BIRD_X, PIPE_W, flapBird, newFlappyGame, stepFlappy, type FlappyPipe } from './logic/flappy';
import { SIZE, gemGoal, towardsGoal } from './logic/gems';
import { SKY_STEPS, newHopperGame, skyAt, stepHopper, yOfHeight } from './logic/hopper';
import { LEVELS, laySolvable, neighbours, open, openAround, unsolved, waveFrom, type Field } from './logic/mines';
import { COURSES, millBlades, newGolfMatch, pullAt, pullPuttShot, stepMinigolf, type GolfMatch } from './logic/minigolf';
import { FIELD_H, PADDLE_GAP, PADDLE_H, clampPaddle, newDuel, rallyHeat, step, type Duel } from './logic/paddle';
import {
  buildMission,
  hasLaneBall,
  hasWaitingBall,
  launchPlunger,
  newPinballGame,
  pullPlunger,
  stepPinball,
  type PinballGame,
} from './logic/pinball';
import { BALL_R, CUE_SPOT, aimPath, rollSpot, type PoolBall } from './logic/pool';
import { driftWind } from './logic/rockets';
import { MISS_COST, newThingsGame, quickBonus, tapThing, visibleTargets } from './logic/things';
import { LAYOUT, findPair, freedBy, isFree, newDeal } from './logic/tiles';

/* The small moment every game has of its own (see specs/personas/games.md). */

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('minefield without luck', () => {
  it('can always be solved by thinking, on every level and in both directions', () => {
    for (const { w, h, mines } of LEVELS)
      for (const [a, b] of [
        [w, h],
        [h, w],
      ])
        for (let s = 1; s <= 25; s++) {
          const rnd = seeded(s * 77);
          const safe = Math.floor(rnd() * a * b);
          const f = laySolvable(a, b, mines, safe, rnd);
          expect(f.filter((x) => x.mine)).toHaveLength(mines);
          for (const i of [safe, ...neighbours(safe, a, b)]) expect(f[i].mine).toBe(false);
          expect(unsolved(f, a, b, safe).unknown).toEqual([]);
        }
  });

  const row = (text: string): Field[] =>
    [...text].map((c, i, all) => ({
      mine: c === '*',
      n: (all[i - 1] === '*' ? 1 : 0) + (all[i + 1] === '*' ? 1 : 0),
      open: false,
      flag: false,
    }));

  it('opens the neighbours of a number once its flags add up, and only then', () => {
    const f = open(row('*....'), 5, 1, 1);
    expect(openAround(f, 5, 1, 1)).toBeNull();
    const flagged = f.map((x, i) => (i === 0 ? { ...x, flag: true } : x));
    const next = openAround(flagged, 5, 1, 1)!;
    expect(next.map((x) => x.open)).toEqual([false, true, true, true, true]);
    expect([...waveFrom(flagged, next, 5, 1)]).toEqual([
      [2, 1],
      [3, 2],
      [4, 3],
    ]);
    // a wrong flag still costs the game
    const wrong = open(row('*.*..'), 5, 1, 1).map((x, i) => (i === 0 || i === 2 ? { ...x, flag: false } : x));
    expect(openAround(wrong, 5, 1, 1)).toBeNull();
  });
});

describe('gem goals', () => {
  it('ask for something else on every level and grow', () => {
    expect([1, 2, 3, 4].map((l) => gemGoal(l, seeded(l)).kind)).toEqual(['collect', 'marks', 'blast', 'collect']);
    expect(gemGoal(4, seeded(1)).left).toBeGreaterThan(gemGoal(1, seeded(1)).left);
    const marks = gemGoal(20, seeded(3));
    if (marks.kind !== 'marks') throw new Error('marks expected');
    expect(new Set(marks.cells).size).toBe(marks.left);
    expect(marks.cells.every((c) => c >= 0 && c < SIZE * SIZE)).toBe(true);
  });

  it('come closer with every cleared gem', () => {
    const kinds = Array.from({ length: SIZE * SIZE }, (_, i) => i % 6);
    expect(towardsGoal({ kind: 'collect', gem: 2, left: 5 }, kinds, new Set([2, 8, 9]), 0).left).toBe(3);
    expect(towardsGoal({ kind: 'collect', gem: 2, left: 1 }, kinds, new Set([2, 8]), 0).left).toBe(0);
    expect(towardsGoal({ kind: 'marks', cells: [3, 4], left: 2 }, kinds, new Set([4]), 0)).toEqual({ kind: 'marks', cells: [3], left: 1 });
    expect(towardsGoal({ kind: 'blast', left: 2 }, kinds, new Set(), 1).left).toBe(1);
  });
});

describe('breaking bricks', () => {
  const brick = (id: number, x: number, hp = 1): Brick => ({ id, x, y: 20, w: 20, h: 6, hp, maxHp: hp, color: '#f43f5e' });
  const base = { ...newBrickGame(seeded(1)), launched: true, balls: [{ x: 80, y: 27, vx: 0, vy: -80 }] };

  it('shoves the neighbours and cracks thick ones', () => {
    const wall = [brick(1, 70), brick(2, 91, 2), brick(3, 130, 2)];
    expect(touching(wall, wall[0]).map((b) => b.id)).toEqual([2]);
    const { game, events } = stepBricks({ ...base, bricks: wall }, 0.03, seeded(2));
    expect(events.find((e) => e.type === 'brickBreak')?.brick?.id).toBe(1);
    expect(game.bricks.map((b) => b.hp)).toEqual([1, 2]);
  });

  it('knows when the last brick is about to go', () => {
    expect(closingIn({ ...base, bricks: [brick(1, 70)] })).toBe(true);
    expect(closingIn({ ...base, bricks: [brick(1, 70, 2)] })).toBe(false);
    expect(closingIn({ ...base, bricks: [brick(1, 70), brick(2, 10)] })).toBe(false);
    expect(closingIn({ ...base, balls: [{ x: 80, y: 27, vx: 0, vy: 80 }], bricks: [brick(1, 70)] })).toBe(false);
  });
});

describe('climbing into space', () => {
  it('changes the sky step by step and stays out there', () => {
    expect(skyAt(0)).toEqual({ from: 0, t: 0 });
    expect(skyAt(SKY_STEPS[1] / 2)).toEqual({ from: 0, t: 0.5 });
    expect(skyAt(SKY_STEPS[2])).toEqual({ from: 2, t: 0 });
    expect(skyAt(99999)).toEqual({ from: SKY_STEPS.length - 1, t: 0 });
  });

  it('plants a flag where its height is reached', () => {
    const g = newHopperGame(seeded(4));
    const at = stepHopper({ ...g, y: yOfHeight(300), vy: 0 }, 0.001, { axis: 0 }, seeded(5));
    expect(at.game.maxHeight).toBeCloseTo(300, -1);
  });
});

describe('a close call at the hedge', () => {
  const launched = flapBird(newFlappyGame(), seeded(1)).game;
  const fly = (gap: number) => {
    const pipe: FlappyPipe = {
      id: 1,
      x: BIRD_X - PIPE_W - BIRD_HIT_R + 0.5,
      gapY: 46,
      baseGapY: 46,
      gapH: 30,
      passed: true,
      nearest: Infinity,
      judged: false,
      oscAmp: 0,
      oscSpeed: 1,
      oscPhase: 0,
    };
    let g = { ...launched, y: 31 + BIRD_HIT_R + gap, vy: 0, score: 3, gates: 3, pipes: [pipe] };
    const kinds: string[] = [];
    for (let i = 0; i < 3; i++) {
      const res = stepFlappy(g, 0.01, seeded(2));
      g = { ...res.game, y: g.y, vy: 0 };
      kinds.push(...res.events.map((e) => e.kind));
    }
    return { g, kinds };
  };

  it('gives one extra point, once, and does not make the flight faster', () => {
    const near = fly(CLOSE_CALL / 2);
    expect(near.kinds.filter((k) => k === 'close')).toHaveLength(1);
    expect([near.g.score, near.g.gates]).toEqual([4, 3]);
    expect(fly(CLOSE_CALL * 3).g.score).toBe(3);
  });
});

describe('pool aiming', () => {
  const ball = (id: number, x: number, y: number) => ({ id, x, y, vx: 0, vy: 0, potted: false }) as PoolBall;

  it('shows where the struck ball will roll', () => {
    const straight = aimPath([ball(0, CUE_SPOT.x, 50), ball(1, 90, 50)], 50, 0);
    expect(straight.cue.at(-1)!.x).toBeCloseTo(90 - 2 * BALL_R);
    expect(straight.target?.id).toBe(1);
    expect(straight.target!.to.x).toBeGreaterThan(100);
    expect(straight.target!.to.y).toBeCloseTo(50);
    // hit above its middle, the ball leaves downwards
    expect(aimPath([ball(0, CUE_SPOT.x, 47), ball(1, 90, 50)], 50, 0).target!.to.y).toBeGreaterThan(51);
    expect(aimPath([ball(0, CUE_SPOT.x, 50)], 50, 0).target).toBeUndefined();
  });

  it('rolls the number round the ball and back', () => {
    const start: [number, number, number] = [0, 0, 1];
    const half = rollSpot(start, Math.PI * BALL_R, 0);
    expect(half[2]).toBeCloseTo(-1);
    const once = rollSpot(half, Math.PI * BALL_R, 0);
    expect(once[2]).toBeCloseTo(1);
    expect(Math.hypot(...rollSpot(start, 3, 5))).toBeCloseTo(1);
  });
});

describe('minigolf landscape', () => {
  /** plays one shot to its end */
  const shoot = (holeIndex: number, x: number, y: number, angle: number, pull: number) => {
    const start = newGolfMatch();
    const s = pullPuttShot(x, y, x - Math.cos(angle) * pull, y - Math.sin(angle) * pull);
    const b = { ...start.balls[0], x, y, lastX: x, lastY: y, vx: s.vx, vy: s.vy, holeStrokes: 1 };
    let match: GolfMatch = { ...start, holeIndex, moving: true, balls: [b, start.balls[1]] };
    const events: string[] = [];
    let sunk = false;
    let steps = 0;
    while (match.moving && !sunk && steps++ < 1500) {
      const res = stepMinigolf(match, 1 / 60, false);
      match = res.match;
      events.push(...res.events.map((e) => e.type));
      sunk = res.holeComplete;
    }
    return { events, sunk, steps, end: match.balls[0] };
  };

  it('has lanes that can all be finished, and no shot that rolls for ever', () => {
    COURSES.forEach((c, i) => {
      let from = [{ x: c.tee.x, y: c.tee.y }];
      let done = false;
      for (let stroke = 1; stroke <= 3 && !done; stroke++) {
        const next: { x: number; y: number }[] = [];
        for (const p of from)
          for (let a = 0; a < 36 && !done; a++)
            for (const pull of [10, 18, 26]) {
              const res = shoot(i, p.x, p.y, (a * Math.PI) / 18, pull);
              expect(res.steps).toBeLessThan(1400);
              if (res.sunk) {
                done = true;
                break;
              }
              next.push(res.end);
            }
        next.sort((p, q) => Math.hypot(p.x - c.hole.x, p.y - c.hole.y) - Math.hypot(q.x - c.hole.x, q.y - c.hole.y));
        from = next.filter((_, k) => k % 5 === 0).slice(0, 8);
      }
      expect(done, `lane ${i + 1}`).toBe(true);
    });
  });

  it('jumps off a ramp when fast, circles the rim, and rolls off a hill', () => {
    const ramp = COURSES[2].ramps![0];
    expect(shoot(2, ramp.x - 12, ramp.y + ramp.h / 2, 0, 28).events).toContain('jump');
    const { hole } = COURSES[0];
    const rim = shoot(0, hole.x - 9, hole.y, 0, 6);
    expect(rim.sunk).toBe(true);
    const hill = COURSES[0].hills[0];
    expect(pullAt(COURSES[0], hill.x + hill.r / 2, hill.y).ax).toBeGreaterThan(0);
    expect(pullAt(COURSES[0], hill.x - hill.r / 2, hill.y).ax).toBeLessThan(0);
  });

  it('turns the sails', () => {
    const mill = COURSES[3].mill!;
    const [now] = millBlades(mill, 0);
    const [later] = millBlades(mill, 0.5);
    expect(Math.hypot(now.x - mill.x, now.y - mill.y)).toBeCloseTo(mill.r);
    expect(now).not.toEqual(later);
  });
});

describe('duels', () => {
  const at = (swing: number): Duel => ({
    ...newDuel(seeded(1)),
    wait: 0,
    left: 50,
    ball: { x: 9.5, y: 50, vx: -60, vy: 0 },
    swing: [swing, 0],
  });

  it('bends the ball after a swipe and heats up in a long rally', () => {
    const plain = step(at(0), 0.02);
    const spun = step(at(130), 0.02);
    expect(plain.event).toBe('hit');
    expect(plain.duel.rally).toBe(1);
    expect(plain.duel.ball.spin ?? 0).toBe(0);
    expect(spun.duel.ball.spin).toBeGreaterThan(0);
    let d = spun.duel;
    for (let i = 0; i < 30; i++) d = step(d, 0.02).duel;
    expect(d.ball.vy).toBeGreaterThan(10);
    expect(rallyHeat(2)).toBe(0);
    expect(rallyHeat(20)).toBe(1);
  });

  it('lets the wind turn slowly', () => {
    let wind = 0;
    const rnd = seeded(9);
    for (let i = 0; i < 200; i++) {
      const next = driftWind(wind, rnd, 11);
      expect(Math.abs(next)).toBeLessThanOrEqual(11);
      expect(Math.abs(next - wind)).toBeLessThanOrEqual(4);
      wind = next;
    }
  });
});

describe('pinball table', () => {
  it('has a task per table that pays once', () => {
    expect(new Set([1, 2, 3, 4].map((l) => buildMission(l).kind)).size).toBe(4);
    expect(buildMission(5).goal).toBeGreaterThan(buildMission(1).goal);
    const g0 = newPinballGame();
    const bm = g0.bumpers[0];
    const hit = {
      ...g0,
      mission: { kind: 'bumper' as const, goal: 5, count: 4 },
      balls: [{ id: 1, x: bm.x - bm.r - 1.5, y: bm.y, vx: 40, vy: 0, inLane: false, trail: [] }],
    };
    const res = stepPinball(hit, 0.02, { left: false, right: false }, seeded(5));
    expect(res.events.some((e) => e.kind === 'mission')).toBe(true);
    const again = stepPinball({ ...hit, mission: res.game.mission }, 0.02, { left: false, right: false }, seeded(5));
    expect(again.events.some((e) => e.kind === 'mission')).toBe(false);
  });

  it('keeps the chute for the spring while the ball rolls back, not while it shoots up', () => {
    const g = newPinballGame();
    const rolling = { ...g, balls: g.balls.map((b) => ({ ...b, y: 90, vy: 30 })) };
    expect(hasWaitingBall(rolling)).toBe(false);
    expect(hasLaneBall(rolling)).toBe(true);
    expect(hasLaneBall(launchPlunger(g, 1).game)).toBe(false);
  });

  it('draws the spring only as far as it goes', () => {
    expect(pullPlunger(newPinballGame(), 0.4).plungerCharge).toBe(0.4);
    expect(pullPlunger(newPinballGame(), 7).plungerCharge).toBe(1);
  });
});

describe('finding and pairing', () => {
  it('pays quick finds and charges wild tapping, never below zero', () => {
    expect(quickBonus(0)).toBeGreaterThan(quickBonus(3));
    expect(quickBonus(999)).toBe(0);
    const g = newThingsGame(1.4, seeded(3));
    expect(tapThing(g, -9, -9).game.score).toBe(0);
    expect(tapThing({ ...g, score: 100 }, -9, -9).game.score).toBe(100 - MISS_COST);
    const item = g.items.find((it) => it.kind === visibleTargets(g)[0].kind)!;
    expect(tapThing(g, item.x, item.y, 0).game.score).toBeGreaterThan(tapThing(g, item.x, item.y).game.score);
  });

  it('names exactly the tiles a pair sets free', () => {
    const deal = newDeal(seeded(2));
    const before = new Set(deal.keys());
    const [a, b] = findPair(deal)!;
    const after = new Set([...before].filter((i) => i !== a && i !== b));
    const freed = freedBy(before, a, b);
    expect(freed.length).toBeGreaterThan(0);
    for (const i of LAYOUT.keys()) if (after.has(i)) expect(freed.includes(i)).toBe(isFree(i, after) && !isFree(i, before));
  });
});

describe('pinball lanes', () => {
  it('leaves no passage above the flippers where a ball gets stuck', () => {
    const stuck: string[] = [];
    for (let i = 0; i < 160; i++) {
      const rand = seeded(1000 + i * 17);
      const left = i % 2 === 0;
      const x = left ? 4.5 + rand() * 40 : 46 + rand() * 40;
      let g: PinballGame = {
        ...newPinballGame(),
        ballSaver: 0,
        balls: [{ id: 1, x, y: (i % 4 < 2 ? 92 : 50) + rand() * 6, vx: (rand() - 0.5) * 80, vy: rand() * 60, inLane: false, trail: [] }],
      };
      let mark = { x: 0, y: 0, t: 0 };
      for (let t = 0; t < 12; t += 0.016) {
        g = stepPinball(g, 0.016, { left: false, right: false }, rand).game;
        const b = g.balls[0];
        if (!b || b.inLane) break;
        if (Math.hypot(b.x - mark.x, b.y - mark.y) > 1.2) mark = { x: b.x, y: b.y, t };
        else if (t - mark.t > 1.2) {
          stuck.push(`${b.x.toFixed(1)}/${b.y.toFixed(1)}`);
          break;
        }
      }
    }
    expect(stuck).toEqual([]);
  });
});

describe('the paddles stay inside the frame', () => {
  it('stops short of the edge and still covers the corner', () => {
    expect(clampPaddle(-50)).toBe(PADDLE_H / 2 + PADDLE_GAP);
    expect(clampPaddle(500)).toBe(FIELD_H - PADDLE_H / 2 - PADDLE_GAP);
    const along = (left: number): Duel => ({ ...newDuel(), wait: 0, left, ball: { ...newDuel().ball, x: 10, y: 2, vx: -80, vy: 0 } });
    const run = (d: Duel) => {
      for (let i = 0; i < 40; i++) d = step(d, 0.01).duel;
      return d;
    };
    expect(run(along(clampPaddle(0))).ball.vx).toBeGreaterThan(0);
    expect(run(along(clampPaddle(0) + 2)).score[1]).toBe(1);
  });
});
