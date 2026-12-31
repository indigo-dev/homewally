import { useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  BIRD_R,
  BIRD_X,
  FLAPPY_H,
  FLAPPY_W,
  GROUND_Y,
  PIPE_W,
  flapBird,
  newFlappyGame,
  stepFlappy,
  type FlappyEvent,
  type FlappyGame,
} from './logic/flappy';
import { FLAPPY_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type FlappyTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { drawFlag, useFlags } from './flags';
import { canvasScale, releaseCanvas } from './canvas';

const BOARD = 'flappy2';

const FLAPPY_THEME_SWATCHES: Record<FlappyTheme, [string, string]> = {
  day: ['#a5c9f3', '#fb7a5c'],
  sunset: ['#5b3f94', '#fdb58a'],
  night: ['#0b1030', '#dff3c8'],
  neon: ['#1b0b38', '#22d3ee'],
};

interface FlappyVisual {
  skyTop: string;
  skyBot: string;
  sunOrMoon: string;
  hillBack: string;
  hillFront: string;
  cloud: string;
  /** hedges: body, leaves catching light, blossoms at the gap (and of hedges that sway) */
  hedge: string;
  leaf: string;
  blossom: string;
  blossomSway: string;
  meadow: string;
  grass: string;
  /** butterfly: near wing, wing edge and body, far wing, spots */
  wing: string;
  wingEdge: string;
  wingFar: string;
  wingSpot: string;
  star: string;
  isNight?: boolean;
  isNeon?: boolean;
}

const FLAPPY_VISUALS: Record<FlappyTheme, FlappyVisual> = {
  day: {
    skyTop: '#a5c9f3',
    skyBot: '#fdf0dc',
    sunOrMoon: '#fde9a8',
    hillBack: '#c3d9c4',
    hillFront: '#9fc4a6',
    cloud: 'rgba(255,255,255,0.8)',
    hedge: '#2f6f57',
    leaf: '#4f9a78',
    blossom: '#f9a8d4',
    blossomSway: '#fde68a',
    meadow: '#5f9f74',
    grass: '#3f7f5c',
    wing: '#fb7a5c',
    wingEdge: '#4a2545',
    wingFar: '#c95468',
    wingSpot: '#ffe1b8',
    star: '#f6b73c',
  },
  sunset: {
    skyTop: '#5b3f94',
    skyBot: '#fdb58a',
    sunOrMoon: '#ffe0a3',
    hillBack: '#a4649b',
    hillFront: '#7d4687',
    cloud: 'rgba(254, 215, 190, 0.42)',
    hedge: '#432258',
    leaf: '#69397d',
    blossom: '#fdba8c',
    blossomSway: '#fef3c7',
    meadow: '#5a2f63',
    grass: '#3b1c49',
    wing: '#fde08a',
    wingEdge: '#38163f',
    wingFar: '#e59a5a',
    wingSpot: '#f4667a',
    star: '#fef08a',
  },
  night: {
    skyTop: '#0b1030',
    skyBot: '#2b3a67',
    sunOrMoon: '#f1f5f9',
    hillBack: '#22305a',
    hillFront: '#182345',
    cloud: 'rgba(148, 163, 184, 0.18)',
    hedge: '#12433f',
    leaf: '#1f6a61',
    blossom: '#c4b5fd',
    blossomSway: '#fde68a',
    meadow: '#163a3d',
    grass: '#0d2a2f',
    wing: '#dff3c8',
    wingEdge: '#35506b',
    wingFar: '#94b8a4',
    wingSpot: '#7c8fd9',
    star: '#fde047',
    isNight: true,
  },
  neon: {
    skyTop: '#05020f',
    skyBot: '#1b0b38',
    sunOrMoon: '#7c3aed',
    hillBack: '#24104f',
    hillFront: '#160833',
    cloud: 'rgba(34, 211, 238, 0.16)',
    hedge: '#1c1050',
    leaf: '#5b2bd1',
    blossom: '#22d3ee',
    blossomSway: '#f472b6',
    meadow: '#170b3a',
    grass: '#7c3aed',
    wing: '#22d3ee',
    wingEdge: '#e0f9ff',
    wingFar: '#db2777',
    wingSpot: '#fdf4ff',
    star: '#fde047',
    isNight: true,
    isNeon: true,
  },
};

const LEAF_STEP = 4.4;
const TAU = Math.PI * 2;

/** One circle of a path that is filled in a single go – hundreds of leaves, a handful of fills. */
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

/**
 * A hedge growing from the edge of the picture to the gap. The leaves reach a little further out than the
 * part that counts, so brushing them is fine.
 */
function drawHedge(
  ctx: CanvasRenderingContext2D,
  vis: FlappyVisual,
  x: number,
  w: number,
  tip: number,
  dir: 1 | -1,
  base: number,
  sways: boolean,
) {
  const length = Math.abs(base - tip);
  if (length <= 0) return;
  const rows = Math.ceil(length / LEAF_STEP);
  ctx.fillStyle = vis.hedge;
  ctx.beginPath();
  if (length > 3) ctx.rect(x + 1, Math.min(tip + dir * 3, base), w - 2, length - 3);
  for (let i = 0; i <= rows; i++) {
    const y = tip + dir * (1.8 + i * LEAF_STEP);
    const r = 2.5 + (i % 3) * 0.35;
    dot(ctx, x + 1.6, y, r);
    dot(ctx, x + w - 1.6, y + dir * 1.6, r);
  }
  dot(ctx, x + w * 0.35, tip + dir * 1.6, 2.9);
  dot(ctx, x + w * 0.66, tip + dir * 1.4, 3.1);
  ctx.fill();

  ctx.fillStyle = vis.leaf;
  ctx.beginPath();
  for (let i = 0; i < rows; i++) {
    const y = tip + dir * (3.4 + i * LEAF_STEP);
    dot(ctx, x + 3 + ((i * 5) % 7), y, 1.25);
    dot(ctx, x + w - 3.4 - ((i * 3) % 5), y + dir * 2, 0.95);
  }
  ctx.fill();

  // blossoms mark the gap; swaying hedges bloom in another colour
  const flowers: [number, number, number][] = [
    [x + 2.2, tip + dir * 2.2, 1.15],
    [x + w * 0.52, tip + dir * 0.9, 1.4],
    [x + w - 2, tip + dir * 3, 1.05],
    [x + w * 0.4, tip + dir * 9.5, 1],
  ];
  ctx.fillStyle = sways ? vis.blossomSway : vis.blossom;
  ctx.beginPath();
  for (const [fx, fy, r] of flowers)
    for (let k = 0; k < 5; k++) dot(ctx, fx + Math.cos((k * TAU) / 5) * r, fy + Math.sin((k * TAU) / 5) * r, r * 0.72);
  ctx.fill();
  ctx.fillStyle = sways ? vis.blossom : vis.blossomSway;
  ctx.beginPath();
  for (const [fx, fy, r] of flowers) dot(ctx, fx, fy, r * 0.55);
  ctx.fill();
}

/** One side of wings, hinged at the body: `beat` 1 = straight up, below 0 = pressed down. */
function drawWings(ctx: CanvasRenderingContext2D, beat: number, fill: string, edge: string, spot: string | null) {
  ctx.save();
  ctx.scale(1, beat);
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-0.6, 0);
  ctx.bezierCurveTo(-3.4, -1.4, -7.4, -2.2, -6.6, -4.4);
  ctx.bezierCurveTo(-5.8, -6.2, -2.4, -4.6, -0.2, -0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.2, 0);
  ctx.bezierCurveTo(-3.6, -4, -4.4, -8.6, -1.6, -9);
  ctx.bezierCurveTo(1.6, -9.4, 4.6, -5.6, 1.6, -0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (spot) {
    ctx.fillStyle = spot;
    ctx.beginPath();
    dot(ctx, -0.8, -6.4, 1.15);
    dot(ctx, 1.4, -5.2, 0.75);
    dot(ctx, -4.6, -3.7, 0.8);
    ctx.fill();
  }
  ctx.restore();
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  r: number;
  age: number;
  dur: number;
}

interface PopText {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  dur: number;
  big?: boolean;
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, spin: number, fill: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.46;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 0.5;
  ctx.stroke();
  ctx.restore();
}

/** A butterfly flutters through blooming hedges: 4 times of day, rising stages, hedges that sway. */
export function FlappyWing({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const gameRef = useRef<FlappyGame>(newFlappyGame());
  const [hud, setHud] = useState({
    stage: 1,
    score: 0,
    stars: 0,
    launched: false,
    over: false,
    record: false,
  });

  const themes = useGamesThemes();
  const records = useRecords();
  const best = records[BOARD]?.[player];

  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const fxRef = useRef<{ particles: Particle[]; pops: PopText[]; flash: number }>({
    particles: [],
    pops: [],
    flash: 0,
  });

  const flags = useFlags(BOARD, player);
  const flagsRef = useRef(flags);
  useEffect(() => {
    flagsRef.current = flags;
  }, [flags]);

  const themeRef = useRef<{ vis: FlappyVisual; font: string }>({
    vis: FLAPPY_VISUALS[themes.flappy],
    font: 'system-ui, sans-serif',
  });

  const paused = useRound(started, hud.over);
  useLiveScore(started ? BOARD : null, hud.score);
  useEffect(() => {
    const el = wrapRef.current;
    const font = el ? getComputedStyle(el).fontFamily || 'system-ui, sans-serif' : 'system-ui, sans-serif';
    themeRef.current = { vis: FLAPPY_VISUALS[themes.flappy], font };
  }, [themes.flappy, wrapRef]);

  useEffect(() => {
    const el = canvasRef.current;
    return () => {
      if (el) releaseCanvas(el);
    };
  }, []);

  const geometry = useCallback(() => {
    const s = Math.min(size.width / FLAPPY_W, size.height / FLAPPY_H);
    const ox = (size.width - FLAPPY_W * s) / 2;
    const oy = (size.height - FLAPPY_H * s) / 2;
    return { s: Math.max(0.1, s), ox, oy };
  }, [size.width, size.height]);

  const syncHud = useCallback((g: FlappyGame, record = false) => {
    setHud((prev) => {
      if (
        prev.stage === g.stage &&
        prev.score === g.score &&
        prev.stars === g.stars &&
        prev.launched === g.launched &&
        prev.over === g.over &&
        prev.record === record
      ) {
        return prev;
      }
      return { stage: g.stage, score: g.score, stars: g.stars, launched: g.launched, over: g.over, record };
    });
  }, []);

  const triggerFlap = useCallback(() => {
    if (!started || gameRef.current.over) return;
    const res = flapBird(gameRef.current);
    gameRef.current = res.game;
    if (res.flapped) {
      playSound('gameSelect', { pitch: 1.28 });
      haptic('tap');
      const fx = fxRef.current;
      const vis = themeRef.current.vis;
      for (let i = 0; i < 4; i++) {
        fx.particles.push({
          x: BIRD_X - 3.5,
          y: res.game.y + 1.5,
          vx: -14 - Math.random() * 14,
          vy: 6 + (Math.random() - 0.5) * 14,
          color: vis.wingSpot,
          r: 1.0 + Math.random() * 0.8,
          age: 0,
          dur: 0.28 + Math.random() * 0.14,
        });
      }
      syncHud(res.game);
    }
  }, [started, syncHud]);

  const handleEvents = useCallback((events: FlappyEvent[]) => {
    const fx = fxRef.current;
    const vis = themeRef.current.vis;

    for (const ev of events) {
      switch (ev.kind) {
        case 'pass':
          playSound('gameMatch', { pitch: 1.06 + Math.min(0.35, ev.score * 0.015) });
          haptic('tap');
          fx.pops.push({ x: ev.x + 2, y: ev.y - 7, text: '+1', color: '#ffffff', age: 0, dur: 0.6 });
          break;
        case 'close':
          // brushed past: leaves whirl up where it was closest
          playSound('gameCombo', { pitch: 1.3 });
          haptic('match');
          for (let i = 0; i < 9; i++) {
            fx.particles.push({
              x: ev.x + (Math.random() - 0.5) * PIPE_W,
              y: ev.y,
              vx: -8 - Math.random() * 26,
              vy: (ev.top ? 1 : -1) * (8 + Math.random() * 22),
              color: i % 3 ? vis.leaf : vis.blossom,
              r: 1.2 + Math.random() * 0.7,
              age: 0,
              dur: 0.5 + Math.random() * 0.3,
            });
          }
          fx.pops.push({
            x: BIRD_X + 4,
            y: ev.y + (ev.top ? 12 : -10),
            text: t('games.flappy.close'),
            color: '#ffffff',
            age: 0,
            dur: 0.9,
          });
          break;
        case 'star':
          playSound('gamePowerup', { pitch: 1.25 });
          haptic('match');
          for (let i = 0; i < 10; i++) {
            const a = (Math.PI * 2 * i) / 10;
            fx.particles.push({
              x: ev.x,
              y: ev.y,
              vx: Math.cos(a) * 24,
              vy: Math.sin(a) * 24,
              color: vis.star,
              r: 1.3,
              age: 0,
              dur: 0.38,
            });
          }
          fx.pops.push({ x: ev.x, y: ev.y - 5, text: '★', color: vis.star, age: 0, dur: 0.65 });
          break;
        case 'stageUp':
          playSound('gameWin', { pitch: 1.08 });
          haptic('match');
          fx.pops.push({
            x: FLAPPY_W / 2,
            y: 34,
            text: `${t('games.bricks.level', { n: ev.stage })}!`,
            color: '#fde047',
            age: 0,
            dur: 1.15,
            big: true,
          });
          break;
        case 'crash':
          playSound('gameLose');
          haptic('error');
          fx.flash = 1;
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 14 + Math.random() * 28;
            fx.particles.push({
              x: ev.x,
              y: ev.y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 8,
              color: i % 2 === 0 ? vis.wing : vis.wingSpot,
              r: 1.4,
              age: 0,
              dur: 0.45,
            });
          }
          break;
      }
    }
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width <= 0 || size.height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { dpr, cw, ch } = canvasScale(size.width, size.height);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const { s, ox, oy } = geometry();
    const g = gameRef.current;
    const { vis, font } = themeRef.current;
    const fx = fxRef.current;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0.6, 0.6, FLAPPY_W - 1.2, FLAPPY_H - 1.2, 6);
    ctx.clip();

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, vis.skyTop);
    sky.addColorStop(1, vis.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FLAPPY_W, GROUND_Y);

    // Sun / moon
    ctx.save();
    ctx.fillStyle = vis.sunOrMoon;
    ctx.globalAlpha = vis.isNeon ? 0.6 : 0.88;
    ctx.beginPath();
    if (vis.isNight && !vis.isNeon) {
      // crescent: the long way round, and back along a second circle
      ctx.arc(128, 22, 9, 0.476, 4.769);
      ctx.arc(131.5, 20, 7.6, 4.308, 0.937, true);
    } else ctx.arc(128, 22, vis.isNeon ? 12 : 9, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Stars at night / neon
    if (vis.isNight) {
      for (let i = 0; i < 24; i++) {
        const sx = (i * 23 + 7) % FLAPPY_W;
        const sy = (i * 17 + 5) % 52;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.35 + 0.55 * Math.sin(g.time * 2.4 + i);
        ctx.beginPath();
        ctx.arc(sx, sy, i % 3 === 0 ? 0.8 : 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Parallax clouds
    ctx.fillStyle = vis.cloud;
    for (let i = 0; i < 5; i++) {
      const cx = ((((i * 42 - g.scroll * 0.12) % (FLAPPY_W + 30)) + (FLAPPY_W + 30)) % (FLAPPY_W + 30)) - 15;
      const cy = 14 + (i % 3) * 12;
      ctx.beginPath();
      dot(ctx, cx, cy, 5.2);
      dot(ctx, cx + 4.8, cy - 1, 4.4);
      dot(ctx, cx - 4.4, cy + 0.6, 3.8);
      ctx.fill();
    }

    // Distant parallax hills
    const hillShiftBack = (g.scroll * 0.2) % 48;
    ctx.fillStyle = vis.hillBack;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = -48; x <= FLAPPY_W + 48; x += 24) {
      ctx.quadraticCurveTo(x - hillShiftBack + 12, GROUND_Y - 19, x - hillShiftBack + 24, GROUND_Y - 4);
    }
    ctx.lineTo(FLAPPY_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    const hillShiftFront = (g.scroll * 0.36) % 36;
    ctx.fillStyle = vis.hillFront;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = -36; x <= FLAPPY_W + 36; x += 18) {
      ctx.quadraticCurveTo(x - hillShiftFront + 9, GROUND_Y - 12, x - hillShiftFront + 18, GROUND_Y - 2);
    }
    ctx.lineTo(FLAPPY_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Hedges
    for (const p of g.pipes) {
      const sways = p.oscAmp > 0;
      drawHedge(ctx, vis, p.x, PIPE_W, p.gapY - p.gapH / 2, -1, -3, sways);
      drawHedge(ctx, vis, p.x, PIPE_W, p.gapY + p.gapH / 2, 1, GROUND_Y + 2, sways);

      // Collectible golden star in the gap
      if (p.hasStar && !p.starCollected) {
        const bob = Math.sin(g.time * 5 + p.id) * 1.3;
        drawStar(ctx, p.x + PIPE_W / 2, p.gapY + bob, 3.1, Math.sin(g.time * 2.5 + p.id) * 0.25, vis.star);
      }
    }

    // Little flags at the hedges where the others are overtaken
    const ahead = g.pipes.filter((p) => !p.passed);
    const planted = new Map<number, number>();
    for (const flag of flagsRef.current) {
      const p = ahead[flag.score - g.score];
      if (!p) continue;
      const row = planted.get(p.id) ?? 0;
      planted.set(p.id, row + 1);
      const at = { x: p.x + PIPE_W / 2 + row * 3, y: p.gapY + p.gapH / 2 + 1 + row * 11 };
      if (at.y < GROUND_Y + 4) drawFlag(ctx, flag, at, { time: g.time, font, size: 3.6, won: false });
    }

    // Meadow with blades of grass and a few flowers
    ctx.fillStyle = vis.meadow;
    ctx.fillRect(0, GROUND_Y, FLAPPY_W, FLAPPY_H - GROUND_Y);
    const blades = g.scroll % 24;
    ctx.beginPath();
    for (let i = -8; i < FLAPPY_W / 3 + 8; i++) {
      const x = i * 3 - blades;
      const tall = 1.6 + (((i % 8) + 8) % 8 === 3 ? 2 : ((i * i) % 3) * 0.55);
      ctx.moveTo(x, GROUND_Y + 0.6);
      ctx.quadraticCurveTo(x + 0.9, GROUND_Y - tall * 0.4, x + 1.9, GROUND_Y - tall);
      ctx.quadraticCurveTo(x + 2.2, GROUND_Y - tall * 0.3, x + 3, GROUND_Y + 0.6);
    }
    ctx.fill();
    ctx.fillStyle = vis.grass;
    ctx.beginPath();
    for (let i = -1; i < 8; i++) {
      const x = i * 24 - blades;
      dot(ctx, x + 5, GROUND_Y + 4.4, 0.7);
      dot(ctx, x + 13, GROUND_Y + 7, 0.9);
      dot(ctx, x + 20, GROUND_Y + 3.6, 0.6);
    }
    ctx.fill();
    ctx.fillStyle = vis.blossom;
    ctx.beginPath();
    for (let i = -1; i < 8; i++) dot(ctx, i * 24 - blades + 10.8, GROUND_Y - 2.4, 0.95);
    ctx.fill();

    // Particles
    for (const pt of fx.particles) {
      const a = Math.max(0, 1 - pt.age / pt.dur);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // The butterfly: far wings, body, near wings – both pairs beat with the flap
    ctx.save();
    ctx.translate(BIRD_X, g.y);
    const tilt = g.launched ? Math.max(-0.42, Math.min(0.7, g.vy * 0.009)) : Math.sin(g.time * 4.2) * 0.08;
    ctx.rotate(tilt);
    ctx.scale(1.3, 1.3);
    const beat = 0.32 + 0.68 * Math.cos(g.wingPhase);
    ctx.save();
    ctx.translate(0.9, -0.2);
    drawWings(ctx, 0.35 + beat * 0.6, vis.wingFar, vis.wingEdge, null);
    ctx.restore();
    ctx.strokeStyle = vis.wingEdge;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(BIRD_R * 0.8, -0.8);
    ctx.quadraticCurveTo(BIRD_R * 1.2, -3.2, BIRD_R * 1.75, -3);
    ctx.moveTo(BIRD_R * 0.8, -0.8);
    ctx.quadraticCurveTo(BIRD_R * 1.4, -2, BIRD_R * 1.95, -1.5);
    ctx.stroke();
    ctx.fillStyle = vis.wingEdge;
    ctx.beginPath();
    ctx.ellipse(-0.5, 0.1, BIRD_R * 0.98, 1.05, 0, 0, TAU);
    dot(ctx, BIRD_R * 0.78, -0.2, 1.3);
    ctx.fill();
    ctx.fillStyle = vis.wingSpot;
    ctx.beginPath();
    ctx.arc(BIRD_R * 0.92, -0.4, 0.42, 0, TAU);
    ctx.fill();
    drawWings(ctx, beat, vis.wing, vis.wingEdge, vis.wingSpot);
    ctx.restore();

    // Big crisp live score watermark at top center while playing
    if (started && !g.over) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `900 12px ${font}`;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.strokeText(String(g.score), FLAPPY_W / 2, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(g.score), FLAPPY_W / 2, 6);
      ctx.restore();
    }

    // Floating score / stage popups
    for (const pop of fx.pops) {
      const p = pop.age / pop.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p * p);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${pop.big ? 7.2 : 5.6}px ${font}`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#1e293b';
      ctx.strokeText(pop.text, pop.x, pop.y - p * 8);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - p * 8);
      ctx.restore();
    }

    // Brief white crash flash
    if (fx.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${fx.flash * 0.45})`;
      ctx.fillRect(0, 0, FLAPPY_W, FLAPPY_H);
    }

    ctx.restore(); // end clip
    ctx.restore();
  }, [geometry, size.width, size.height, started]);

  useEffect(() => {
    draw();
  }, [draw, themes.flappy, started]);

  // Keyboard flap
  useEffect(() => {
    if (paused) {
      return;
    }
    if (!started) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLButtonElement) return;
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'Enter') {
        e.preventDefault();
        triggerFlap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paused, started, triggerFlap]);

  // Main 60fps loop
  useEffect(() => {
    if (paused) {
      return;
    }
    if (!started) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;

      const fx = fxRef.current;
      fx.flash = Math.max(0, fx.flash - dt * 3.2);

      if (!gameRef.current.over) {
        const prevOver = gameRef.current.over;
        const { game: next, events } = stepFlappy(gameRef.current, dt);
        gameRef.current = next;

        if (events.length > 0) handleEvents(events);

        let isNewRecord = false;
        if (next.over && !prevOver) {
          isNewRecord = next.score > 0 && submitResult(BOARD, player, next.score, false);
          if (isNewRecord) playSound('gameRecord');
        }
        syncHud(next, isNewRecord);
      }

      for (const pt of fx.particles) {
        pt.age += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 40 * dt;
      }
      fx.particles = fx.particles.filter((pt) => pt.age < pt.dur);
      for (const pop of fx.pops) pop.age += dt;
      fx.pops = fx.pops.filter((pop) => pop.age < pop.dur);

      draw();
      if (gameRef.current.over && fx.particles.length === 0 && fx.pops.length === 0 && fx.flash <= 0.001) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!raf && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!gameRef.current.over) {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(raf);
    };
  }, [paused, started, hud.over, player, draw, handleEvents, syncHud]);

  const restart = (keepStarted: boolean) => {
    fxRef.current = { particles: [], pops: [], flash: 0 };
    gameRef.current = newFlappyGame();
    setStarted(keepStarted);
    syncHud(gameRef.current, false);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className={`game flappy ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <div className="game-bar">
          <span className="game-stat big">{t('games.bricks.level', { n: hud.stage })}</span>
          <span className="game-stat">{t('games.gems.score', { n: hud.score })}</span>
          <span className="game-stat">★ {hud.stars}</span>
          <span className="game-spacer" />
          {best !== undefined && <span className="game-stat muted">{t('games.bestScore', { n: best })}</span>}
          <RoundButton />
        </div>
      )}

      <div
        className="game-stage paddle-stage flappy-stage"
        ref={wrapRef}
        onPointerDown={(e) => {
          if (!started || gameRef.current.over) return;
          e.preventDefault();
          triggerFlap();
        }}
      >
        <canvas
          ref={canvasRef}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.flappy.name')}
        />

        {started && !hud.launched && !hud.over && (
          <div className="flappy-tap-cue" aria-hidden>
            <span>👆 {t('games.flappy.tapToFlap')}</span>
          </div>
        )}

        {!started && (
          <GameStart
            gameId="flappy"
            player={player}
            recordKey={BOARD}
            hint={t('games.flappy.hint')}
            onStart={() => {
              gameRef.current = newFlappyGame();
              syncHud(gameRef.current, false);
              setStarted(true);
            }}
            theme={
              <GameThemePicker
                value={themes.flappy}
                onChange={(flappy) => updateGamesThemes({ flappy })}
                options={FLAPPY_THEMES.map((id) => ({
                  id,
                  label: t(`games.flappy.themes.${id}`),
                  colors: FLAPPY_THEME_SWATCHES[id],
                }))}
              />
            }
          />
        )}

        {hud.over && started && (
          <Result
            won={hud.record || hud.stage >= 2}
            title={t('games.flappy.over')}
            text={hud.record ? t('games.newBest') : t('games.gems.score', { n: hud.score })}
            stats={[
              { label: t('games.stats.level'), value: String(hud.stage) },
              { label: t('games.stats.score'), value: String(hud.score), highlight: true },
              { label: t('games.hopper.stars'), value: `★ ${hud.stars}` },
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
            ]}
            record={hud.record}
            onAgain={() => restart(false)}
          />
        )}
      </div>
    </div>
  );
}
