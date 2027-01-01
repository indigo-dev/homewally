import { describe, expect, it, vi } from 'vitest';
import { createGameClock } from './round';
import { LEVELS, emptyField, isLost, isWon, layMines, neighbours, open } from './logic/mines';
import { KINDS, LAYOUT, TILE_LEVELS, findPair, isFree, newDeal, reshuffle, shouldIgnoreTileClick } from './logic/tiles';
import { SIZE, collapse, findMatchRuns, findMatches, findMove, kindsOf, newBoard, resolveGemStep, type Gem } from './logic/gems';
import { FIELD_H, FIELD_W, PADDLE_DIFF_SPEC, PADDLE_X, newDuel, step, winner, type Duel } from './logic/paddle';
import { BRICK_FIELD_H, BRICK_FIELD_W, buildLevel, dragBrickPaddle, launchBall, newBrickGame, stepBricks } from './logic/bricks';
import {
  LEFT_X,
  RIGHT_X,
  aiAimRocket,
  carveCrater,
  createTerrain,
  fireRocket,
  groundYAt,
  newRocketMatch,
  playerPos,
  pullToVelocity,
  rocketStageSpec,
  rocketWinner,
  stepRocket,
} from './logic/rockets';
import { POCKETS, newPoolMatch, poolRemaining, pullCueShot, stepPool } from './logic/pool';
import { COURSES, gateRect, newGolfMatch, pullPuttShot, stepMinigolf, type GolfMatch, type MinigolfLength } from './logic/minigolf';
import {
  FLIPPER_LEFT_PIVOT,
  PINBALL_H,
  buildBumpers,
  buildTargets,
  hasWaitingBall,
  launchPlunger,
  newPinballGame,
  nudgeTable,
  stepPinball,
} from './logic/pinball';
import { HERO_R, HOPPER_H, HOPPER_W, hopperStageForScore, newHopperGame, platformWidthForStage, stepHopper } from './logic/hopper';
import { BIRD_X, GROUND_Y, PIPE_W, flapBird, flappyStageForGates, flappyStageSpec, newFlappyGame, stepFlappy } from './logic/flappy';
import {
  SEEN,
  THINGS_PICTURES,
  advanceThingsStage,
  bodyOf,
  newThingsGame,
  nudge,
  requestHint,
  rummage,
  tapThing,
  visibleShare,
  visibleTargets,
} from './logic/things';
import { GAME_IDS, gate, parseGamesSettings, parseGamesThemes, remainingSeconds, type GamesSettings } from './store';

/** a small seeded random, so the tests are repeatable */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('minefield', () => {
  it('never lays a mine on the first tap or around it', () => {
    const { w, h, mines } = LEVELS[1];
    for (let s = 1; s < 20; s++) {
      const safe = Math.floor(seeded(s)() * w * h);
      const f = layMines(w, h, mines, safe, seeded(s));
      expect(f.filter((x) => x.mine)).toHaveLength(mines);
      for (const i of [safe, ...neighbours(safe, w, h)]) expect(f[i].mine).toBe(false);
    }
  });

  it('opens empty areas at once and knows won and lost', () => {
    const f = layMines(9, 9, 10, 40, seeded(3));
    const opened = open(f, 9, 9, 40);
    expect(opened.filter((x) => x.open).length).toBeGreaterThan(1);
    expect(isLost(opened)).toBe(false);
    const all = f.map((x) => ({ ...x, open: !x.mine }));
    expect(isWon(all)).toBe(true);
    expect(isWon(emptyField(3, 3))).toBe(false);
  });
});

describe('tile pairs', () => {
  it('has 72 places and 18 pictures four times', () => {
    expect(LAYOUT).toHaveLength(72);
    const deal = newDeal(seeded(1));
    const count = new Map<number, number>();
    for (const k of deal.values()) count.set(k, (count.get(k) ?? 0) + 1);
    expect(count.size).toBe(KINDS);
    expect([...count.values()].every((n) => n === 4)).toBe(true);
  });

  it('a tile under another one or between two neighbours is not free', () => {
    const all = new Set(LAYOUT.map((_, i) => i));
    const covered = LAYOUT.findIndex((s) => s.z === 0 && s.x === 8 && s.y === 2);
    const middle = LAYOUT.findIndex((s) => s.z === 0 && s.x === 2 && s.y === 0);
    const edge = LAYOUT.findIndex((s) => s.z === 0 && s.x === 0 && s.y === 0);
    expect(isFree(covered, all)).toBe(false);
    expect(isFree(middle, all)).toBe(false);
    expect(isFree(edge, all)).toBe(true);
  });

  it('every deal can be solved – also after shuffling', () => {
    for (let s = 1; s <= 5; s++) {
      let tiles = newDeal(seeded(s));
      let moves = 0;
      while (tiles.size) {
        let pair = findPair(tiles);
        if (!pair) {
          tiles = reshuffle(tiles, seeded(s + 100));
          pair = findPair(tiles);
        }
        expect(pair).not.toBeNull();
        tiles.delete(pair![0]);
        tiles.delete(pair![1]);
        if (++moves > 100) throw new Error('no end');
      }
    }
  });

  it('supports brisk easy/medium boards and suppresses fall-through clicks after pointerDown', () => {
    expect(TILE_LEVELS.map((l) => l.layout.length)).toEqual([24, 48, 72]);
    for (const lvl of TILE_LEVELS) {
      const deal = newDeal(seeded(3), lvl.layout, lvl.kinds);
      expect(deal.size).toBe(lvl.layout.length);
      expect(findPair(deal, lvl.layout)).not.toBeNull();
    }
    // Synthetic click after pointerDown (within 500ms or detail > 0) must be ignored so underlying tiles are not selected
    expect(shouldIgnoreTileClick(1, 1000, 1500)).toBe(true);
    expect(shouldIgnoreTileClick(0, 1100, 1500)).toBe(true);
    expect(shouldIgnoreTileClick(0, 1600, 1500)).toBe(false);
  });
});

describe('gem row', () => {
  it('starts without matches but with a possible move', () => {
    for (let s = 1; s < 10; s++) {
      const kinds = kindsOf(newBoard(seeded(s)));
      expect(findMatches(kinds).size).toBe(0);
      expect(findMove(kinds)).not.toBeNull();
    }
  });

  it('finds rows and columns of three or more', () => {
    const k = Array.from({ length: SIZE * SIZE }, (_, i) => (i % 2) + 2 * Math.floor(i / SIZE) * 0 + (Math.floor(i / SIZE) % 2) * 2);
    k[0] = k[1] = k[2] = 5;
    k[SIZE * 3 + 4] = k[SIZE * 4 + 4] = k[SIZE * 5 + 4] = k[SIZE * 6 + 4] = 4;
    const m = findMatches(k);
    expect([0, 1, 2].every((i) => m.has(i))).toBe(true);
    expect([3, 4, 5, 6].every((y) => m.has(y * SIZE + 4))).toBe(true);
    const runs = findMatchRuns(k);
    expect(runs).toContainEqual({ axis: 'h', line: 0, from: 0, to: 2, kind: 5 });
    expect(runs).toContainEqual({ axis: 'v', line: 4, from: 3, to: 6, kind: 4 });
  });

  it('lets gems fall and records drop distances for collapsing and fresh gems', () => {
    const board = newBoard(seeded(7));
    const bottom = SIZE * (SIZE - 1);
    const above = board[bottom - SIZE];
    const { board: next, fresh, drops } = collapse(board, new Set([bottom]), seeded(8));
    expect(next[bottom].id).toBe(above.id);
    expect(fresh.size).toBe(1);
    expect(fresh.has(next[0].id)).toBe(true);
    expect(drops.get(above.id)).toBe(1);
    expect(drops.get(next[0].id)).toBe(1);
  });

  it('spawns and triggers 4-match line blasts, L/T lasers, and adjacent or swapped multicolor orbs', () => {
    const mkBoard = (): Gem[] => Array.from({ length: SIZE * SIZE }, (_, idx) => ({ id: idx + 1, kind: (idx % 5) + 1 }));

    // Horizontal 4-match -> spawns 'row' special and preserves it via collapse
    const b4 = mkBoard();
    for (let x = 1; x <= 4; x++) b4[SIZE * 2 + x] = { id: 200 + x, kind: 0 };
    const runs4 = findMatchRuns(kindsOf(b4));
    const res4 = resolveGemStep(b4, runs4, { pivots: [SIZE * 2 + 2] });
    expect(res4.spawned.get(SIZE * 2 + 2)?.special).toBe('row');
    const col4 = collapse(b4, res4.removed, seeded(1), SIZE, res4.spawned);
    expect(col4.board[SIZE * 2 + 2].special).toBe('row');

    // L/T intersection -> spawns 'laser' special
    const bLaser = mkBoard();
    for (let x = 2; x <= 4; x++) bLaser[SIZE * 3 + x] = { id: 300 + x, kind: 0 };
    for (let y = 1; y <= 3; y++) bLaser[SIZE * y + 3] = { id: 400 + y, kind: 0 };
    const resLaser = resolveGemStep(bLaser, findMatchRuns(kindsOf(bLaser)));
    expect(resLaser.spawned.get(SIZE * 3 + 3)?.special).toBe('laser');

    // 5-match -> spawns 'orb'; direct swap blasts all matching gems; adjacent match auto-detonates orb
    const b5 = mkBoard();
    for (let x = 0; x < 5; x++) b5[SIZE + x] = { id: 500 + x, kind: 0 };
    const res5 = resolveGemStep(b5, findMatchRuns(kindsOf(b5)), { pivots: [SIZE + 2] });
    expect(res5.spawned.get(SIZE + 2)?.special).toBe('orb');

    const bOrb = mkBoard();
    bOrb[0] = { id: 900, kind: 0, special: 'orb' };
    bOrb[10] = { id: 901, kind: 4 };
    const directOrbRes = resolveGemStep(bOrb, [], { directOrb: { orbIdx: 0, targetKind: 4, pairIdx: 1 }, rnd: seeded(2) });
    expect(directOrbRes.hadSpecial).toBe(true);
    expect(directOrbRes.removed.has(0)).toBe(true);
    expect(directOrbRes.removed.has(10)).toBe(true);
    expect(directOrbRes.rays.some((r) => r.type === 'orb')).toBe(true);

    const bAdj = mkBoard();
    bAdj[SIZE * 4 + 0] = { id: 910, kind: 0 };
    bAdj[SIZE * 4 + 1] = { id: 911, kind: 0 };
    bAdj[SIZE * 4 + 2] = { id: 912, kind: 0 };
    bAdj[SIZE * 3 + 1] = { id: 913, kind: 2, special: 'orb' };
    const adjOrbRes = resolveGemStep(bAdj, findMatchRuns(kindsOf(bAdj)), { rnd: seeded(3) });
    expect(adjOrbRes.hadSpecial).toBe(true);
    expect(adjOrbRes.removed.has(SIZE * 3 + 1)).toBe(true);
    expect(adjOrbRes.rays.some((r) => r.type === 'orb')).toBe(true);
  });
});

describe('paddle duel', () => {
  it('bounces off a paddle and scores when the ball passes', () => {
    let d: Duel = { ...newDuel(seeded(1)), wait: 0, ball: { x: PADDLE_X + 6, y: FIELD_H / 2, vx: -80, vy: 0 }, left: FIELD_H / 2 };
    for (let i = 0; i < 20; i++) d = step(d, 0.02).duel;
    expect(d.ball.vx).toBeGreaterThan(0);
    d = { ...d, ball: { x: FIELD_W - 2, y: 3, vx: 120, vy: 0 }, right: FIELD_H - 10 };
    for (let i = 0; i < 20; i++) d = step(d, 0.02).duel;
    expect(d.score).toEqual([1, 0]);
    expect(winner({ ...d, score: [7, 3] })).toBe('left');
  });
});

describe('brick breaker', () => {
  it('builds brisk progressive patterns across levels and advances when all bricks break', () => {
    const l1 = buildLevel(1, seeded(1));
    const l2 = buildLevel(2, seeded(2));
    const l3 = buildLevel(3, seeded(3));
    expect(l1.length).toBeGreaterThanOrEqual(14);
    expect(l1.length).toBeLessThan(l3.length);
    expect(l2.length).not.toBe(l1.length);

    expect(dragBrickPaddle(80, 10, 26)).toBe(90);
    expect(dragBrickPaddle(80, 200, 26)).toBeLessThanOrEqual(BRICK_FIELD_W);
    expect(dragBrickPaddle(80, -200, 26)).toBeGreaterThan(0);

    const g = {
      ...newBrickGame(seeded(1)),
      launched: true,
      bricks: [{ id: 1, x: 70, y: 20, w: 20, h: 6, hp: 1, maxHp: 1, color: '#f43f5e' }],
      balls: [{ x: 80, y: 27, vx: 0, vy: -80 }],
    };
    const res = stepBricks(g, 0.03, seeded(3));
    expect(res.events.some((e) => e.type === 'levelClear')).toBe(true);
    expect(res.game.level).toBe(2);
    expect(res.game.bricks.length).toBeGreaterThan(10);
  });

  it('supports pierce fireball, floor shield, and multiball power-ups', () => {
    const base = { ...newBrickGame(seeded(4)), launched: true };
    // Pierce passes straight through a brick without reversing vy
    const pierceRes = stepBricks(
      {
        ...base,
        pierceTimer: 5,
        bricks: [
          { id: 1, x: 70, y: 20, w: 20, h: 6, hp: 2, maxHp: 2, color: '#f43f5e' },
          { id: 2, x: 10, y: 10, w: 10, h: 5, hp: 1, maxHp: 1, color: '#0ea5e9' },
        ],
        balls: [{ x: 80, y: 27, vx: 0, vy: -80 }],
      },
      0.03,
    );
    expect(pierceRes.game.balls[0].vy).toBeLessThan(0);
    expect(pierceRes.events.some((e) => e.type === 'brickBreak')).toBe(true);

    // Shield bounces ball back up instead of losing a life
    const shieldRes = stepBricks(
      {
        ...base,
        shieldTimer: 5,
        balls: [{ x: 80, y: BRICK_FIELD_H - 2, vx: 0, vy: 60 }],
      },
      0.03,
    );
    expect(shieldRes.game.lives).toBe(3);
    expect(shieldRes.game.balls[0].vy).toBeLessThan(0);
    expect(shieldRes.events.some((e) => e.type === 'shield')).toBe(true);

    // Catching multiball spawns extra balls cleanly
    const multiRes = stepBricks(
      {
        ...base,
        balls: [launchBall(base.paddleX, 1, seeded(5))],
        drops: [{ id: 1, kind: 'multi', x: base.paddleX, y: 90, vy: 80 }],
      },
      0.03,
    );
    expect(multiRes.game.balls.length).toBe(3);
  });
});

describe('rocket duel', () => {
  it('converts a slingshot drag into clamped arc velocities', () => {
    expect(pullToVelocity(20, 70, 21, 70).valid).toBe(false);
    const shot = pullToVelocity(20, 70, 5, 85);
    expect(shot.valid).toBe(true);
    expect(shot.vx).toBeGreaterThan(0);
    expect(shot.vy).toBeLessThan(0);
    expect(shot.angleDeg).toBe(45);
    expect(pullToVelocity(20, 70, -100, 150).power).toBe(100);
  });

  it('carves craters on mountain impacts, scores hits on opponent, and resolves winner', () => {
    const terrain = createTerrain(seeded(10));
    expect(terrain).toHaveLength(160);
    const before = terrain[80];
    const cratered = carveCrater(terrain, 80);
    expect(before - cratered[80]).toBeGreaterThan(8);

    const s1 = rocketStageSpec(1);
    const s3 = rocketStageSpec(3);
    expect(s1.enemyHp).toBe(2);
    expect(s3.enemyHp).toBeGreaterThan(s1.enemyHp);
    const stage1Match = newRocketMatch(seeded(11), 1);
    expect(stage1Match.hp).toEqual([3, 2]);
    expect(newRocketMatch(seeded(11), 3).hp).toEqual([3, 3]);

    const m = stage1Match;
    const rightP = playerPos(m.terrain, 'right');
    const hitMatch = {
      ...m,
      rocket: { x: rightP.x - 1, y: rightP.y - 1, vx: 20, vy: 20, owner: 'left' as const },
    };
    const res = stepRocket(hitMatch, 0.02, seeded(12));
    expect(res.event).toMatchObject({ type: 'impact', hit: 'right' });
    expect(res.match.hp[1]).toBe(1);
    expect(res.match.turn).toBe('right');
    expect(rocketWinner([3, 0])).toBe('left');
    expect(rocketWinner([0, 2])).toBe('right');

    const ai = aiAimRocket(res.match, seeded(13));
    expect(ai.vx).toBeLessThan(0);
    expect(ai.vy).toBeLessThan(0);
    expect(groundYAt(m.terrain, LEFT_X)).toBeCloseTo(groundYAt(m.terrain, RIGHT_X), 0);

    // Ammo types: cluster splits near apex into 5 bomblets; heavy deals 2 HP & carves wide crater
    const firedCluster = fireRocket(stage1Match, 20, 50, 30, 8, 'cluster');
    expect(firedCluster.ammo?.[0].cluster).toBe(1);
    const splitStep = stepRocket(firedCluster, 0.02, seeded(14));
    expect(splitStep.event?.type).toBe('split');
    expect(splitStep.match.bomblets).toHaveLength(5);

    const firedHeavy = fireRocket(stage1Match, rightP.x - 1, rightP.y - 1, 10, 10, 'heavy');
    expect(firedHeavy.ammo?.[0].heavy).toBe(1);
    const heavyHit = stepRocket(firedHeavy, 0.02, seeded(15));
    expect(heavyHit.event).toMatchObject({ type: 'impact', hit: 'right', ammo: 'heavy' });
    expect(heavyHit.match.hp[1]).toBe(0);
  });
});

describe('pool billiards', () => {
  it('racks 6, 10 or 15 object balls, converts slingshot drag with punchy full power, pots balls and handles cue scratches', () => {
    expect(poolRemaining(newPoolMatch(6).balls)).toBe(6);
    expect(poolRemaining(newPoolMatch(15).balls)).toBe(15);
    const m = newPoolMatch();
    expect(m.balls).toHaveLength(11);
    expect(poolRemaining(m.balls)).toBe(10);
    expect(pullCueShot(30, 50, 31, 50).valid).toBe(false);
    const shot = pullCueShot(30, 50, 15, 50);
    expect(shot.valid).toBe(true);
    expect(shot.vx).toBeGreaterThan(0);
    // 100% power break shot is strong enough for a crisp scatter
    const fullBreak = pullCueShot(40, 50, 0, 50);
    expect(fullBreak.power).toBe(100);
    expect(fullBreak.vx).toBeGreaterThanOrEqual(190);
    // Paddle progressive solo specs ramp score & speed cleanly
    expect(PADDLE_DIFF_SPEC.easy.winScore).toBe(3);
    expect(PADDLE_DIFF_SPEC.medium.winScore).toBe(5);
    expect(PADDLE_DIFF_SPEC.hard.winScore).toBe(7);
    expect(PADDLE_DIFF_SPEC.hard.startSpeed).toBeGreaterThan(PADDLE_DIFF_SPEC.easy.startSpeed);

    // Direct pot keeps player turn
    const target = m.balls[1];
    const pk = POCKETS[2];
    const pottingMatch = {
      ...m,
      moving: true,
      balls: m.balls.map((b) => (b.id === target.id ? { ...b, x: pk.x - 1, y: pk.y - 1, vx: 30, vy: 0 } : b)),
    };
    const potRes = stepPool(pottingMatch, 0.02);
    expect(potRes.events.some((e) => e.type === 'pot')).toBe(true);
    expect(potRes.match.scores[0]).toBe(1);
    expect(potRes.match.turn).toBe('left');

    // Scratching the cue ball logs foul, switches turn, and respawns cue ball when stopped
    const scratchMatch = {
      ...m,
      moving: true,
      balls: m.balls.map((b) => (b.id === 0 ? { ...b, x: POCKETS[0].x, y: POCKETS[0].y, vx: -5, vy: 0 } : b)),
    };
    const scratchRes = stepPool(scratchMatch, 0.02);
    expect(scratchRes.events.some((e) => e.type === 'foul')).toBe(true);
    expect(scratchRes.match.balls[0].potted).toBe(false);
    expect(scratchRes.match.turn).toBe('right');
  });
});

/** the ball runs round the rim for a moment before it drops */
function untilSunk(match: GolfMatch, duo: boolean, holes?: MinigolfLength) {
  let res = stepMinigolf(match, 0.02, duo, holes);
  for (let i = 0; i < 100 && !res.holeComplete; i++) res = stepMinigolf(res.match, 0.02, duo, holes);
  return res;
}

describe('mini golf', () => {
  it('defines 9 progressive courses, computes putts, sinks ball into cup, and applies water penalty', () => {
    expect(COURSES).toHaveLength(9);
    expect(pullPuttShot(24, 50, 24.5, 50).valid).toBe(false);
    const putt = pullPuttShot(24, 50, 10, 50);
    expect(putt.valid).toBe(true);
    expect(putt.vx).toBeGreaterThan(0);

    // 3-hole sprint finishes cleanly after hole 3
    const hole3 = COURSES[2].hole;
    const sprintEnd = untilSunk(
      {
        ...newGolfMatch(),
        holeIndex: 2,
        moving: true,
        balls: [{ ...newGolfMatch().balls[0], x: hole3.x, y: hole3.y, vx: 10, vy: 0, holeStrokes: 2 }, newGolfMatch().balls[1]],
      },
      false,
      3,
    );
    expect(sprintEnd.matchComplete).toBe(true);

    // Moving gate oscillates cleanly on course 8
    const g5 = COURSES[7].gate!;
    expect(gateRect(g5, 0).y).not.toBe(gateRect(g5, 0.7).y);

    // Sinking ball on course 1 advances to course 2
    const m = newGolfMatch();
    const hole = COURSES[0].hole;
    const sunkMatch = {
      ...m,
      moving: true,
      balls: [{ ...m.balls[0], x: hole.x - 0.5, y: hole.y, vx: 15, vy: 0, holeStrokes: 2 }, m.balls[1]] as typeof m.balls,
    };
    const res = untilSunk(sunkMatch, false);
    expect(res.holeComplete).toBe(true);
    expect(res.match.holeIndex).toBe(1);

    // Water hazard on course 3 adds penalty stroke and restores ball to last safe spot
    const waterPool = COURSES[2].water[0];
    const mWater = {
      ...newGolfMatch(),
      holeIndex: 2,
      totals: [1, 0] as [number, number],
      moving: true,
      balls: [
        {
          x: waterPool.x + 2,
          y: waterPool.y + 2,
          vx: 10,
          vy: 0,
          lastX: 20,
          lastY: 50,
          sunk: false,
          holeStrokes: 1,
        },
        m.balls[1],
      ] as typeof m.balls,
    };
    const waterRes = stepMinigolf(mWater, 0.02, false);
    expect(waterRes.events.some((e) => e.type === 'water')).toBe(true);
    expect(waterRes.match.totals[0]).toBe(2);
    expect(waterRes.match.balls[0].x).toBe(20);

    // 100% power putts should be noticeably faster than older baseline while soft putts remain gentler per distance
    const soft = pullPuttShot(50, 50, 44, 50);
    const full = pullPuttShot(50, 50, 10, 50);
    expect(soft.valid && full.valid).toBe(true);
    expect(full.power).toBe(100);
    expect(Math.hypot(full.vx, full.vy)).toBeGreaterThan(165);
    expect(Math.hypot(full.vx, full.vy) / 30).toBeGreaterThan(Math.hypot(soft.vx, soft.vy) / 6);

    // Hole summary is populated when sinking a hole
    const c1Hole = COURSES[0].hole;
    const mCup = {
      ...m,
      moving: true,
      balls: [{ x: c1Hole.x, y: c1Hole.y, vx: 5, vy: 0, lastX: 24, lastY: 50, sunk: false, holeStrokes: 2 }, m.balls[1]] as typeof m.balls,
    };
    const cupRes = untilSunk(mCup, false, 3);
    expect(cupRes.holeComplete).toBe(true);
    expect(cupRes.matchComplete).toBe(false);
    expect(cupRes.holeSummary).toEqual({ hole: 1, par: COURSES[0].par, strokes: [2, 0] });
  });
});

describe('games settings', () => {
  it('the corner is on by default and stays off once switched off', () => {
    expect(parseGamesSettings(undefined)).toEqual({ enabled: true, dailyMinutes: 0, from: 0, to: 24 });
    expect(parseGamesSettings({ dailyMinutes: 30 }).enabled).toBe(true);
    expect(parseGamesSettings({ enabled: false }).enabled).toBe(false);
    expect(parseGamesThemes(undefined)).toEqual({
      mines: 'classic',
      tiles: 'classic',
      gems: 'jewels',
      paddle: 'midnight',
      bricks: 'arcade',
      rockets: 'night',
      pool: 'emerald',
      minigolf: 'modern',
      pinball: 'arcade',
      hopper: 'meadow',
      flappy: 'day',
      things: 'paper',
    });
    expect(
      parseGamesThemes({
        mines: 'volcano',
        tiles: 'ocean',
        gems: 'nope',
        paddle: 'ice',
        bricks: 'neon',
        rockets: 'cyber',
        pool: 'neon',
        minigolf: 'night',
        pinball: 'cosmic',
        hopper: 'space',
        flappy: 'neon',
        things: 'midnight',
      }),
    ).toEqual({
      mines: 'volcano',
      tiles: 'ocean',
      gems: 'jewels',
      paddle: 'ice',
      bricks: 'neon',
      rockets: 'cyber',
      pool: 'neon',
      minigolf: 'night',
      pinball: 'cosmic',
      hopper: 'space',
      flappy: 'neon',
      things: 'midnight',
    });
    expect(parseGamesThemes({ pool: 'burgundy' }).pool).toBe('emerald');
  });
});

describe('opening hours and play time', () => {
  const s = (p: Partial<GamesSettings>): GamesSettings => ({ enabled: true, dailyMinutes: 0, from: 0, to: 24, ...p });
  const at = (h: number) => new Date(2026, 10, 23, h, 30);
  it('warns for the earlier boundary and respects overnight hours and partial seconds', () => {
    const hours = s({ from: 20, to: 8, dailyMinutes: 60 });
    expect(remainingSeconds(hours, at(7), 0)).toBe(1800);
    expect(remainingSeconds(hours, at(23), 3599.75)).toBe(0.25);
    expect(remainingSeconds(s({ from: 20, to: 8 }), at(23), 0)).toBe(8.5 * 3600);
  });
  it('stops elapsed time and resumes a pending cascade with only its remaining delay', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    try {
      const clock = createGameClock();
      const done = vi.fn();
      const start = clock.now();
      const task = clock.sleep(320).then(done);
      vi.advanceTimersByTime(120);
      clock.setPaused(true);
      await vi.advanceTimersByTimeAsync(5000);
      expect(clock.now() - start).toBe(120);
      clock.setPaused(false);
      await vi.advanceTimersByTimeAsync(199);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await task;
      expect(done).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
  it('is open without limits, closed outside the hours and after the daily time', () => {
    expect(gate(s({}), at(3), 99999)).toEqual({ open: true, minutesLeft: null });
    expect(gate(s({ from: 14, to: 19 }), at(12), 0)).toEqual({ open: false, reason: 'hours' });
    expect(gate(s({ from: 14, to: 19 }), at(15), 0).open).toBe(true);
    expect(gate(s({ from: 20, to: 8 }), at(23), 0).open).toBe(true);
    expect(gate(s({ dailyMinutes: 30 }), at(15), 20 * 60)).toEqual({ open: true, minutesLeft: 10 });
    expect(gate(s({ dailyMinutes: 30 }), at(15), 30 * 60)).toEqual({ open: false, reason: 'time' });
  });

  it('lists built-in games in the configured showcase order', () => {
    expect(GAME_IDS).toEqual([
      'mines',
      'tiles',
      'gems',
      'minigolf',
      'paddle',
      'rockets',
      'pool',
      'bricks',
      'pinball',
      'hopper',
      'flappy',
      'things',
    ]);
  });
});

describe('pinball (Flipper)', () => {
  it('launches a ball from the shooter lane and enters the main playfield', () => {
    const g0 = newPinballGame();
    expect(hasWaitingBall(g0)).toBe(true);
    const { game: launched, launched: ok } = launchPlunger(g0, 0.9, seeded(7));
    expect(ok).toBe(true);
    expect(launched.balls[0].vy).toBeLessThan(-130);

    let cur = launched;
    for (let i = 0; i < 65; i++) {
      cur = stepPinball(cur, 0.016, { left: false, right: false }, seeded(i + 1)).game;
    }
    expect(cur.balls.some((b) => !b.inLane)).toBe(true);
  });

  it('strikes the ball upward with an active flipper and awards bumper & combo points', () => {
    const base = newPinballGame();
    // Place ball right over the left flipper blade and trigger left flipper
    let cur = {
      ...base,
      balls: [
        {
          id: 1,
          x: FLIPPER_LEFT_PIVOT.x + 10,
          y: FLIPPER_LEFT_PIVOT.y + 1,
          vx: 0,
          vy: 28,
          inLane: false,
          trail: [] as { x: number; y: number }[],
        },
      ],
    };
    for (let i = 0; i < 5; i++) {
      cur = stepPinball(cur, 0.016, { left: true, right: false }, seeded(2)).game;
    }
    expect(cur.balls[0].vy).toBeLessThan(0);

    // Place ball flying directly into bumper #1
    const bm = base.bumpers[0];
    const hitBumper = {
      ...base,
      balls: [{ id: 1, x: bm.x - bm.r - 1.5, y: bm.y, vx: 40, vy: 0, inLane: false, trail: [] }],
    };
    const res = stepPinball(hitBumper, 0.02, { left: false, right: false }, seeded(5));
    expect(res.events.some((e) => e.kind === 'bumper')).toBe(true);
    expect(res.game.score).toBeGreaterThanOrEqual(bm.points);
    expect(res.game.combo).toBeGreaterThanOrEqual(1);
  });

  it('rolls balls smoothly across both left and right flipper pivots without trapping', () => {
    for (const start of [
      { x: 16, y: 130, vx: 6, vy: 12 },
      { x: 74, y: 130, vx: -6, vy: 12 },
    ]) {
      let cur = {
        ...newPinballGame(),
        ballSaver: 0,
        balls: [{ id: 1, ...start, inLane: false, trail: [] as { x: number; y: number }[] }],
      };
      for (let i = 0; i < 120; i++) {
        cur = stepPinball(cur, 0.016, { left: false, right: false }, seeded(i + 1)).game;
      }
      // Ball must have rolled past the flipper pivot toward center/drain (never stuck near pivot)
      const ball = cur.balls[0];
      const stuckOnLeft = !ball.inLane && Math.hypot(ball.x - FLIPPER_LEFT_PIVOT.x, ball.y - FLIPPER_LEFT_PIVOT.y) < 6;
      const stuckOnRight = !ball.inLane && Math.hypot(ball.x - 65, ball.y - FLIPPER_LEFT_PIVOT.y) < 6;
      expect(stuckOnLeft).toBe(false);
      expect(stuckOnRight).toBe(false);
    }
  });

  it('clears all drop targets to advance stage, scale difficulty, and trigger Multiball', () => {
    expect(buildTargets(1).length).toBe(4);
    expect(buildTargets(2).length).toBe(6);
    expect(buildTargets(4).length).toBe(8);
    expect(buildBumpers(3).length).toBeGreaterThan(buildBumpers(1).length);

    const g0 = newPinballGame();
    const lastTarget = g0.targets[0];
    const almostCleared = {
      ...g0,
      targets: g0.targets.map((tg, i) => (i === 0 ? { ...tg, hit: false } : { ...tg, hit: true })),
      balls: [
        { id: 1, x: lastTarget.x + lastTarget.w + 1.4, y: lastTarget.y + lastTarget.h / 2, vx: -45, vy: 0, inLane: false, trail: [] },
      ],
    };
    const res = stepPinball(almostCleared, 0.02, { left: false, right: false }, seeded(9));
    expect(res.events.some((e) => e.kind === 'stageClear')).toBe(true);
    expect(res.game.level).toBe(2);
    expect(res.game.balls.length).toBe(2); // Multiball!
    expect(res.game.targets.length).toBe(6);
    expect(res.game.score).toBeGreaterThanOrEqual(1000);
  });

  it('rescues a drained ball while ball saver is active, then ends the game when all 3 balls drain', () => {
    const g0 = newPinballGame();
    // With ballSaver > 0, draining rescues the ball without losing a life
    const savedRes = stepPinball(
      { ...g0, ballSaver: 5, balls: [{ id: 1, x: 45, y: PINBALL_H + 10, vx: 0, vy: 40, inLane: false, trail: [] }] },
      0.016,
      { left: false, right: false },
    );
    expect(savedRes.events.some((e) => e.kind === 'ballSaved')).toBe(true);
    expect(savedRes.game.ballsLeft).toBe(3);
    expect(savedRes.game.over).toBe(false);

    // Without ballSaver on the final ball, draining finishes the game
    const overRes = stepPinball(
      { ...g0, ballsLeft: 1, ballSaver: 0, balls: [{ id: 1, x: 45, y: PINBALL_H + 10, vx: 0, vy: 40, inLane: false, trail: [] }] },
      0.016,
      { left: false, right: false },
    );
    expect(overRes.events.some((e) => e.kind === 'drain')).toBe(true);
    expect(overRes.game.ballsLeft).toBe(0);
    expect(overRes.game.over).toBe(true);

    // Nudge applies impulse and starts cooldown
    const nudged = nudgeTable({ ...g0, balls: [{ id: 1, x: 45, y: 80, vx: 0, vy: 10, inLane: false, trail: [] }] }, 1);
    expect(nudged.nudged).toBe(true);
    expect(nudged.game.balls[0].vy).toBeLessThan(0);
    expect(nudgeTable(nudged.game, 1).nudged).toBe(false);
  });
});

describe('sky hopper (Wolkenhüpfer)', () => {
  it('climbs upward, wraps horizontally, and bounces off solid, spring, and fragile platforms', () => {
    const g0 = newHopperGame(seeded(11));
    expect(g0.stage).toBe(1);
    expect(g0.vy).toBeLessThan(0);

    // Step upward -> score climbs with altitude
    const climb = stepHopper(g0, 0.03, { axis: 0 }, seeded(12));
    expect(climb.game.y).toBeLessThan(g0.y);
    expect(climb.game.score).toBeGreaterThan(0);

    // Horizontal wrap-around from left edge to right edge
    const wrapped = stepHopper({ ...g0, x: -HERO_R + 0.1 }, 0.03, { axis: -1 }, seeded(13));
    expect(wrapped.game.x).toBeGreaterThan(HOPPER_W - 5);

    // Spring super-bounce emits 'spring' and awards +30 bonus
    const springPlat = { id: 99, x: 40, y: 100, w: 22, kind: 'spring' as const, vx: 0, broken: false, springPop: 0 };
    const springRes = stepHopper({ ...g0, x: 50, y: 100 - HERO_R - 0.5, vy: 45, platforms: [springPlat] }, 0.02, { axis: 0 }, seeded(14));
    expect(springRes.events.some((e) => e.kind === 'spring')).toBe(true);
    expect(springRes.game.vy).toBeLessThan(-180);
    expect(springRes.game.bonusScore).toBe(30);

    // Fragile platform bounces hero and breaks away
    const fragilePlat = { id: 100, x: 40, y: 100, w: 22, kind: 'fragile' as const, vx: 0, broken: false, springPop: 0 };
    const breakRes = stepHopper({ ...g0, x: 50, y: 100 - HERO_R - 0.5, vy: 45, platforms: [fragilePlat] }, 0.02, { axis: 0 }, seeded(15));
    expect(breakRes.events.some((e) => e.kind === 'break')).toBe(true);
    expect(breakRes.game.vy).toBeLessThan(-100);
    expect(breakRes.game.platforms.find((p) => p.id === 100)).toBeUndefined();
  });

  it('collects stars & jetpacks, advances stages progressively, and ends on falling below the viewport', () => {
    expect(hopperStageForScore(0)).toBe(1);
    expect(hopperStageForScore(500)).toBe(2);
    expect(hopperStageForScore(1200)).toBe(3);
    expect(platformWidthForStage(4)).toBeLessThan(platformWidthForStage(1));

    const g0 = newHopperGame(seeded(21));
    const bonusPlat = {
      id: 200,
      x: 40,
      y: 100,
      w: 22,
      kind: 'solid' as const,
      vx: 0,
      broken: false,
      springPop: 0,
      hasStar: true,
      hasJetpack: true,
    };
    const pick = stepHopper({ ...g0, x: 51, y: 92.5, vy: 0, bonusScore: 460, platforms: [bonusPlat] }, 0.016, { axis: 0 }, seeded(22));
    expect(pick.events.some((e) => e.kind === 'star')).toBe(true);
    expect(pick.events.some((e) => e.kind === 'jetpack')).toBe(true);
    expect(pick.events.some((e) => e.kind === 'stageUp' && e.stage === 2)).toBe(true);
    expect(pick.game.stars).toBe(1);
    expect(pick.game.jetpack).toBeGreaterThan(1);

    // Falling below camera bottom ends game
    const fell = stepHopper({ ...g0, y: g0.camY + HOPPER_H + HERO_R + 10, vy: 80 }, 0.02, { axis: 0 }, seeded(23));
    expect(fell.game.over).toBe(true);
    expect(fell.events.some((e) => e.kind === 'fall')).toBe(true);
  });
});

describe('flappy wing (Flatterflug)', () => {
  it('hovers gently until the first flap, then launches pipes and scores gates with progressive stages', () => {
    const g0 = newFlappyGame();
    expect(g0.launched).toBe(false);
    expect(g0.pipes).toHaveLength(0);

    // Idle hover before first tap does not crash or launch
    const idle = stepFlappy(g0, 0.02, seeded(31));
    expect(idle.game.launched).toBe(false);
    expect(idle.game.over).toBe(false);

    // First flap launches flight and spawns initial pipes
    const { game: launched, flapped } = flapBird(idle.game, seeded(32));
    expect(flapped).toBe(true);
    expect(launched.launched).toBe(true);
    expect(launched.vy).toBeLessThan(0);
    expect(launched.pipes.length).toBeGreaterThanOrEqual(3);

    // Progressive stage thresholds & difficulty scaling
    expect(flappyStageForGates(0)).toBe(1);
    expect(flappyStageForGates(5)).toBe(2);
    expect(flappyStageForGates(12)).toBe(3);
    expect(flappyStageSpec(3).speed).toBeGreaterThan(flappyStageSpec(1).speed);
    expect(flappyStageSpec(3).gapH).toBeLessThan(flappyStageSpec(1).gapH);
    expect(flappyStageSpec(3).oscChance).toBeGreaterThan(0);

    // Passing the 5th gate scores +1, picks up star, and triggers Stage 2
    const gatePipe = {
      id: 7,
      x: BIRD_X - PIPE_W / 2 + 0.2,
      gapY: 46,
      baseGapY: 46,
      gapH: 31,
      passed: false,
      nearest: Infinity,
      judged: false,
      oscAmp: 0,
      oscSpeed: 1.5,
      oscPhase: 0,
      hasStar: true,
      starCollected: false,
    };
    const passRes = stepFlappy({ ...launched, y: 46, vy: 0, score: 4, gates: 4, stage: 1, pipes: [gatePipe] }, 0.02, seeded(33));
    expect(passRes.events.some((e) => e.kind === 'star')).toBe(true);
    expect(passRes.events.some((e) => e.kind === 'pass')).toBe(true);
    expect(passRes.events.some((e) => e.kind === 'stageUp' && e.stage === 2)).toBe(true);
    expect(passRes.game.score).toBe(5);
    expect(passRes.game.stage).toBe(2);
    expect(passRes.game.stars).toBe(1);
  });

  it('crashes on pipe impact and on touching the ground', () => {
    const { game: launched } = flapBird(newFlappyGame(), seeded(41));

    // Pipe collision (bird flies straight into top pipe body)
    const wallPipe = {
      id: 8,
      x: BIRD_X - 2,
      gapY: 65,
      baseGapY: 65,
      gapH: 26,
      passed: false,
      nearest: Infinity,
      judged: false,
      oscAmp: 0,
      oscSpeed: 1,
      oscPhase: 0,
    };
    const hitPipe = stepFlappy({ ...launched, y: 20, vy: 0, pipes: [wallPipe] }, 0.016, seeded(42));
    expect(hitPipe.game.over).toBe(true);
    expect(hitPipe.events.some((e) => e.kind === 'crash')).toBe(true);

    // Ground collision
    const hitGround = stepFlappy({ ...launched, y: GROUND_Y - 1, vy: 50, pipes: [] }, 0.02, seeded(43));
    expect(hitGround.game.over).toBe(true);
    expect(hitGround.events.some((e) => e.kind === 'crash')).toBe(true);
  });
});

describe('little things (Kleine Dinge)', () => {
  const shapes = [0.62, 1, 1.75];

  // one test per shape: together they take too long for a slow build machine
  it.each(shapes)('fills every picture and shows or hides what is looked for as promised (shape %s)', (aspect) => {
    for (let stage = 1; stage <= THINGS_PICTURES; stage++)
      for (let seed = 1; seed <= 6; seed++) {
        const g = newThingsGame(aspect, seeded(seed * 100 + stage), stage);
        expect(g.items.length).toBeGreaterThan(90);
        // from tiny to huge, side by side: only loose things may lie on others
        const fixed = g.items.filter((it) => !it.loose);
        const sizes = fixed.map((it) => it.r);
        expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(4);
        const bodies = fixed.map(bodyOf);
        const over = bodies.some((a, i) =>
          bodies.slice(i + 1).some((b) => a.some(([x, y, r]) => b.some(([u, v, q]) => Math.hypot(x - u, y - v) < r + q - 0.9))),
        );
        expect(over).toBe(false);
        expect(g.w / g.h).toBeCloseTo(aspect);
        const hidden = g.targets.map((tg) => {
          const mine = g.items.map((it, i) => ({ it, i })).filter(({ it }) => it.kind === tg.kind);
          // neither one too few nor one too many
          expect(mine).toHaveLength(tg.total);
          for (const { it } of mine) {
            expect(it.tone).toBe(tg.tone);
            expect(it.r).toBeGreaterThan(3);
            expect(it.x > 0 && it.x < g.w && it.y > 0 && it.y < g.h).toBe(true);
          }
          return mine.filter(({ i }) => visibleShare(g.items, i) < SEEN).length;
        });
        const under = hidden.reduce((a, b) => a + b, 0);
        if (g.mode === 'dig') expect(under).toBeGreaterThanOrEqual(2);
        else expect(under).toBe(0);
      }
  });

  it('plays a round of three pictures, digging included', () => {
    let g = newThingsGame(1.4, seeded(201));
    const modes: string[] = [];
    for (let stage = 1; stage <= THINGS_PICTURES; stage++) {
      modes.push(g.mode);
      const hinted = requestHint(g);
      expect(hinted.item?.kind).toBe(visibleTargets(g)[0].kind);
      g = hinted.game;
      for (let guard = 0; !g.stageComplete && guard < 40; guard++) {
        const kind = visibleTargets(g)[0].kind;
        const at = () => g.items.findIndex((it) => !it.found && it.kind === kind);
        const start = g.items[at()];
        // stroke round and round over the place until the thing shows
        for (let k = 0; visibleShare(g.items, at()) < SEEN && k < 400; k++) {
          const a = k * 0.5;
          const { x, y } = g.items[at()];
          g = rummage(g, x + Math.cos(a) * 3, y + Math.sin(a) * 3, -Math.sin(a) * 2, Math.cos(a) * 2);
        }
        const item = g.items[at()];
        expect(item.id).toBe(start.id);
        const res = tapThing(g, item.x, item.y);
        expect(res.kind).toBe('found');
        g = res.game;
      }
      expect(g.stageComplete).toBe(true);
      expect(g.hintItemId).toBeNull();
      if (stage < THINGS_PICTURES) g = advanceThingsStage(g, seeded(300 + stage));
    }
    expect(new Set(modes).size).toBe(3);
    expect(new Set(g.seen).size).toBe(3);
    expect(g.score).toBeGreaterThan(g.totalFound * 100);
  });

  it('does not reward tapping on what lies underneath, and only the box can be rummaged', () => {
    const box = newThingsGame(1.4, seeded(8), 3);
    const under = box.items.findIndex(
      (it, i) => visibleTargets(box).some((tg) => tg.kind === it.kind) && visibleShare(box.items, i) < SEEN,
    );
    expect(tapThing(box, box.items[under].x, box.items[under].y).kind).toBe('miss');
    const moved = rummage(box, box.items[under].x, box.items[under].y, 3, 0);
    expect(moved.items.some((it, i) => it.x !== box.items[i].x)).toBe(true);
    expect(moved.items.every((it) => it.x > 0 && it.x < box.w && it.y > 0 && it.y < box.h)).toBe(true);
    // tapping digs as well, for whoever cannot swipe
    let tapped = box;
    for (let i = 0; i < 12; i++) tapped = nudge(tapped, box.items[under].x, box.items[under].y);
    expect(visibleShare(tapped.items, under)).toBeGreaterThanOrEqual(SEEN);
    const pile = newThingsGame(1.4, seeded(8), 1);
    expect(rummage(pile, 40, 40, 3, 0)).toBe(pile);
  });
});
