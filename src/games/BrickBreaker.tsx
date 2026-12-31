import { useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  BALL_R,
  BRICK_FIELD_H,
  BRICK_FIELD_W,
  PADDLE_H,
  PADDLE_Y,
  closingIn,
  dragBrickPaddle,
  launchBall,
  newBrickGame,
  stepBricks,
  touching,
  type Brick,
  type BrickGame,
  type PowerUpKind,
} from './logic/bricks';
import { BRICK_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type BrickTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const BRICK_THEME_SWATCHES: Record<BrickTheme, [string, string]> = {
  arcade: ['#0f172a', '#f97316'],
  neon: ['#050814', '#22d3ee'],
  pastel: ['#fdf2f8', '#a78bfa'],
  sunset: ['#451a03', '#fb7185'],
};

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  dur: number;
}

interface Ring {
  x: number;
  y: number;
  color: string;
  age: number;
  dur: number;
}

/** a piece of a broken brick */
interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  turn: number;
  /** corners around its middle */
  shape: [number, number][];
  color: string;
  age: number;
  dur: number;
}
/** how far a shoved brick is away from its place, on a spring */
interface Shove {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
interface Fx {
  sparks: Spark[];
  rings: Ring[];
  shards: Shard[];
  shoves: Map<number, Shove>;
  paddleGlow: number;
  /** 1 = normal time; the last brick slows it down */
  pace: number;
  /** after the last brick: the field as it was, until its pieces have fallen */
  finale: { left: number; show: BrickGame; done: () => void } | null;
}
const freshFx = (): Fx => ({ sparks: [], rings: [], shards: [], shoves: new Map(), paddleGlow: 0, pace: 1, finale: null });
const SLOW = 0.28;
const FINALE_S = 1.15;

/** Breaks a brick into triangles that fly on in the direction of the blow. */
function shatter(brick: Brick, vx: number, vy: number, color: string, slow: boolean): Shard[] {
  const { x, y, w, h } = brick;
  const cx = x + w * (0.35 + Math.random() * 0.3);
  const cy = y + h * (0.35 + Math.random() * 0.3);
  const rim: [number, number][] = [
    [x, y],
    [x + w * 0.36, y],
    [x + w * 0.7, y],
    [x + w, y],
    [x + w, y + h],
    [x + w * 0.62, y + h],
    [x + w * 0.3, y + h],
    [x, y + h],
  ];
  const speed = Math.hypot(vx, vy) || 1;
  return rim.map((a, i) => {
    const b = rim[(i + 1) % rim.length];
    const mx = (a[0] + b[0] + cx) / 3;
    const my = (a[1] + b[1] + cy) / 3;
    return {
      x: mx,
      y: my,
      vx: (mx - cx) * 3.2 + (vx / speed) * 13 + (Math.random() - 0.5) * 10,
      vy: (my - cy) * 3.2 + (vy / speed) * 13 - 6 * Math.random(),
      angle: 0,
      turn: (Math.random() - 0.5) * 12,
      shape: [a, b, [cx, cy]].map(([px, py]) => [px - mx, py - my] as [number, number]),
      color,
      age: 0,
      dur: slow ? 1.4 : 0.75,
    };
  });
}

const POWERUP_META: Record<PowerUpKind, { color: string; badge: string }> = {
  pierce: { color: '#f97316', badge: '🔥' },
  multi: { color: '#0ea5e9', badge: '✦×3' },
  shield: { color: '#10b981', badge: '🛡' },
  wide: { color: '#a855f7', badge: '↔' },
};

const BASE_BRICK_COLORS = ['#f43f5e', '#fb923c', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6'];

interface BrickVisual {
  field: string;
  grid: string;
  bricks: string[];
  paddle: string;
  paddleWide: string;
  ball: string;
}

const BRICK_VISUALS: Record<BrickTheme, BrickVisual> = {
  arcade: {
    field: '#13162b',
    grid: 'rgba(255,255,255,0.04)',
    bricks: BASE_BRICK_COLORS,
    paddle: '#38bdf8',
    paddleWide: '#a855f7',
    ball: '#ffffff',
  },
  neon: {
    field: '#090d16',
    grid: 'rgba(34,211,238,0.07)',
    bricks: ['#ec4899', '#a855f7', '#06b6d4', '#22c55e', '#eab308', '#38bdf8'],
    paddle: '#22d3ee',
    paddleWide: '#ec4899',
    ball: '#f0abfc',
  },
  pastel: {
    field: '#2d2640',
    grid: 'rgba(255,255,255,0.05)',
    bricks: ['#fda4af', '#fdba74', '#fde68a', '#86efac', '#93c5fd', '#d8b4fe'],
    paddle: '#6ee7b7',
    paddleWide: '#f9a8d4',
    ball: '#fef3c7',
  },
  sunset: {
    field: '#261429',
    grid: 'rgba(251,146,60,0.06)',
    bricks: ['#e11d48', '#f97316', '#fbbf24', '#f472b6', '#c084fc', '#fb7185'],
    paddle: '#fbbf24',
    paddleWide: '#fb7185',
    ball: '#fff7ed',
  },
};

const brickColorFor = (raw: string, palette: string[]) => {
  const idx = BASE_BRICK_COLORS.indexOf(raw);
  return idx >= 0 ? palette[idx] : raw;
};

/** Brick breaker: steer the bottom paddle, clear brick patterns, catch power-ups. */
export function BrickBreaker({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const gameRef = useRef<BrickGame>(newBrickGame());
  const [hud, setHud] = useState(() => ({
    level: 1,
    score: 0,
    lives: 3,
    launched: false,
    pierce: 0,
    shield: 0,
    wide: 0,
    over: false,
    record: false,
  }));
  const [stageClear, setStageClear] = useState<{
    level: number;
    nextLevel: number;
    score: number;
    lives: number;
    record: boolean;
  } | null>(null);
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<Fx>(freshFx());
  const dragRef = useRef<{ pointerId: number; lastClientX: number; moved: boolean } | null>(null);
  const themes = useGamesThemes();
  const themeRef = useRef<BrickVisual & { font: string }>({
    ...BRICK_VISUALS[themes.bricks],
    font: 'system-ui, sans-serif',
  });
  const records = useRecords();
  const best = records.bricks?.[player];

  useEffect(() => {
    const element = canvasRef.current;
    return () => releaseCanvas(element);
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    const css = c ? getComputedStyle(c) : null;
    const pal = BRICK_VISUALS[themes.bricks];
    themeRef.current = {
      ...pal,
      field: themes.bricks === 'arcade' ? css?.getPropertyValue('--field').trim() || pal.field : pal.field,
      font: css?.fontFamily || 'system-ui, sans-serif',
    };
  }, [themes.bricks, size.width, size.height, hud.over, stageClear]);

  const syncHud = (g: BrickGame, over = false, record = false) => {
    const next = {
      level: g.level,
      score: g.score,
      lives: g.lives,
      launched: g.launched,
      pierce: Math.ceil(g.pierceTimer),
      shield: Math.ceil(g.shieldTimer),
      wide: Math.ceil(g.wideTimer),
      over,
      record,
    };
    setHud((prev) =>
      prev.level === next.level &&
      prev.score === next.score &&
      prev.lives === next.lives &&
      prev.launched === next.launched &&
      prev.pierce === next.pierce &&
      prev.shield === next.shield &&
      prev.wide === next.wide &&
      prev.over === next.over &&
      prev.record === next.record
        ? prev
        : next,
    );
  };

  const geometry = () => {
    const s = Math.min(size.width / BRICK_FIELD_W, size.height / BRICK_FIELD_H);
    return { s, ox: (size.width - BRICK_FIELD_W * s) / 2, oy: (size.height - BRICK_FIELD_H * s) / 2 };
  };

  const draw = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx || size.width <= 0 || size.height <= 0) return;
    const { dpr, cw, ch } = canvasScale(size.width, size.height);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }

    const th = themeRef.current;
    const { s, ox, oy } = geometry();
    const fx = fxRef.current;
    const g = fx.finale?.show ?? gameRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    // Arena background
    ctx.fillStyle = th.field;
    ctx.beginPath();
    ctx.roundRect(0, 0, BRICK_FIELD_W, BRICK_FIELD_H, 5);
    ctx.fill();

    // Subtle grid backdrop (full tech grid for Neon, vertical guides otherwise)
    ctx.strokeStyle = th.grid;
    ctx.lineWidth = 0.4;
    for (let x = 20; x < BRICK_FIELD_W; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BRICK_FIELD_H);
      ctx.stroke();
    }
    const isNeon = themes.bricks === 'neon';
    const isPastel = themes.bricks === 'pastel';
    if (isNeon) {
      for (let y = 20; y < BRICK_FIELD_H; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(BRICK_FIELD_W, y);
        ctx.stroke();
      }
    }

    // Bricks (refined modern finish: zero per-brick gradient or save/restore allocations for 60-120fps WebView stability)
    for (const brick of g.bricks) {
      const shove = fx.shoves.get(brick.id);
      const br = shove ? { ...brick, x: brick.x + shove.x, y: brick.y + shove.y } : brick;
      const col = brickColorFor(br.color, th.bricks);
      if (isNeon) {
        // Subtle outer neon glow
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.roundRect(br.x - 0.15, br.y - 0.15, br.w + 0.3, br.h + 0.3, 1.5);
        ctx.stroke();
        // Translucent tinted glass body
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 1.5);
        ctx.fill();
        // Ultra-crisp thin neon rim
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.36;
        ctx.stroke();
        // Fine top edge sheen
        ctx.globalAlpha = 0.26;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(br.x + 1.2, br.y + 0.35, br.w - 2.4, 0.35);
        ctx.globalAlpha = 1;
      } else if (isPastel) {
        // Frosted satin matte glass with hairline rim
        ctx.globalAlpha = 0.84;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 1.7);
        ctx.fill();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 0.28;
        ctx.stroke();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(br.x + 1.2, br.y + 0.35, br.w - 2.4, 0.4);
        ctx.globalAlpha = 1;
      } else {
        // Sleek modern satin bricks with top light sheen, bottom shade & hairline rim (Arcade & Sunset)
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 1.5);
        ctx.fill();
        // Soft top highlight & subtle bottom depth without allocating Skia gradients per brick
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(br.x + 0.7, br.y + 0.3, br.w - 1.4, br.h * 0.36);
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(br.x + 0.7, br.y + br.h * 0.72, br.w - 1.4, br.h * 0.24);
        // Ultra-thin refined rim
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 0.3;
        ctx.stroke();
      }

      // Armor border / crack on multi-hit bricks
      if (br.maxHp > 1) {
        ctx.strokeStyle = br.hp === 1 ? 'rgba(255,255,255,0.82)' : isNeon ? '#ffffff' : 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 0.36;
        ctx.beginPath();
        ctx.roundRect(br.x + 0.25, br.y + 0.25, br.w - 0.5, br.h - 0.5, 1.3);
        ctx.stroke();
        if (br.hp === 1) {
          ctx.beginPath();
          ctx.moveTo(br.x + br.w * 0.28, br.y + 0.8);
          ctx.lineTo(br.x + br.w * 0.48, br.y + br.h * 0.55);
          ctx.lineTo(br.x + br.w * 0.66, br.y + br.h - 0.8);
          ctx.stroke();
        }
      }

      if (br.powerUp) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(br.x + br.w / 2, br.y + br.h / 2, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Falling power-up capsules
    for (const d of g.drops) {
      const meta = POWERUP_META[d.kind];
      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.roundRect(d.x - 4.4, d.y - 2.1, 8.8, 4.2, 2.1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 0.45;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `800 2.5px ${th.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.badge, d.x, d.y + 0.15);
    }

    // Bottom safety shield
    if (g.shieldTimer > 0) {
      const blink = g.shieldTimer > 2 || Math.floor(g.shieldTimer * 6) % 2 === 0;
      if (blink) {
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(2, BRICK_FIELD_H - 1.5);
        ctx.lineTo(BRICK_FIELD_W - 2, BRICK_FIELD_H - 1.5);
        ctx.stroke();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(2, BRICK_FIELD_H - 1.5);
        ctx.lineTo(BRICK_FIELD_W - 2, BRICK_FIELD_H - 1.5);
        ctx.stroke();
      }
    }

    // Pieces of broken bricks
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, BRICK_FIELD_W, BRICK_FIELD_H);
    ctx.clip();
    for (const sh of fx.shards) {
      ctx.globalAlpha = Math.min(1, (1 - sh.age / sh.dur) * 2.2);
      ctx.fillStyle = sh.color;
      const cos = Math.cos(sh.angle);
      const sin = Math.sin(sh.angle);
      ctx.beginPath();
      for (const [px, py] of sh.shape) ctx.lineTo(sh.x + px * cos - py * sin, sh.y + px * sin + py * cos);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rings & sparks
    for (const r of fx.rings) {
      const p = r.age / r.dur;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 0.85 * (1 - p);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.5 + p * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const sp of fx.sparks) {
      const p = sp.age / sp.dur;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(0.25, 0.9 * (1 - p)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Paddle (translucent plasma glass in Neon, solid metallic pill otherwise)
    const pColor = g.wideTimer > 0 ? th.paddleWide : th.paddle;
    const baseGlow = isNeon ? Math.max(0.55, fx.paddleGlow) : fx.paddleGlow;
    if (baseGlow > 0.05) {
      ctx.globalAlpha = baseGlow * 0.34;
      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.roundRect(g.paddleX - g.paddleW / 2 - 1.5, PADDLE_Y - PADDLE_H / 2 - 1.2, g.paddleW + 3, PADDLE_H + 2.4, PADDLE_H);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (isNeon) {
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.roundRect(g.paddleX - g.paddleW / 2, PADDLE_Y - PADDLE_H / 2, g.paddleW, PADDLE_H, PADDLE_H / 2);
      ctx.fill();
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = pColor;
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.roundRect(g.paddleX - g.paddleW / 2, PADDLE_Y - PADDLE_H / 2, g.paddleW, PADDLE_H, PADDLE_H / 2);
      ctx.fill();
    }
    if (fx.paddleGlow > 0.05) {
      ctx.globalAlpha = fx.paddleGlow * 0.65;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(g.paddleX - g.paddleW / 2 + 1, PADDLE_Y - PADDLE_H / 2 + 0.5, g.paddleW - 2, PADDLE_H - 1, 1);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Balls
    const piercing = g.pierceTimer > 0;
    for (const b of g.balls) {
      ctx.globalAlpha = piercing ? 0.32 : 0.2;
      ctx.fillStyle = piercing ? '#f97316' : th.ball;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R * 1.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = piercing ? '#fb923c' : th.ball;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      if (piercing) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Main 60fps simulation loop
  const paused = useRound(started, hud.over || !!stageClear);
  useLiveScore(started ? 'bricks' : null, hud.score);
  useEffect(() => {
    if (paused) {
      dragRef.current = null;
      return;
    }
    if (!started || hud.over || stageClear) {
      dragRef.current = null;
      draw();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();

    const addSparks = (x: number, y: number, color: string, count = 6) => {
      if (reduced) return;
      const sparks = fxRef.current.sparks;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.3;
        const speed = 12 + (i % 3) * 8;
        sparks.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, color, age: 0, dur: 0.3 });
      }
      if (sparks.length > 96) sparks.splice(0, sparks.length - 96);
    };

    const tick = (time: number) => {
      const real = Math.min(0.035, (time - last) / 1000);
      last = time;
      if (document.visibilityState === 'visible') {
        const fx = fxRef.current;
        const wanted = !reduced && (fx.finale || closingIn(gameRef.current)) ? SLOW : 1;
        fx.pace += (wanted - fx.pace) * Math.min(1, real * 14);
        const dt = real * fx.pace;
        for (const sh of fx.shards) {
          sh.age += dt;
          sh.vy += 120 * dt;
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.angle += sh.turn * dt;
        }
        fx.shards = fx.shards.filter((sh) => sh.age < sh.dur && sh.y < BRICK_FIELD_H + 8);
        for (const [id, sv] of fx.shoves) {
          sv.vx += (-260 * sv.x - 15 * sv.vx) * dt;
          sv.vy += (-260 * sv.y - 15 * sv.vy) * dt;
          sv.x += sv.vx * dt;
          sv.y += sv.vy * dt;
          if (Math.abs(sv.x) + Math.abs(sv.y) < 0.02 && Math.abs(sv.vx) + Math.abs(sv.vy) < 0.4) fx.shoves.delete(id);
        }
        fx.paddleGlow = Math.max(0, fx.paddleGlow - dt * 4.5);
        for (const sp of fx.sparks) {
          sp.age += dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
        }
        fx.sparks = fx.sparks.filter((s) => s.age < s.dur);
        for (const r of fx.rings) r.age += dt;
        fx.rings = fx.rings.filter((r) => r.age < r.dur);

        if (fx.finale) {
          const { finale } = fx;
          finale.left -= real;
          for (const b of finale.show.balls) {
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            if (b.x < BALL_R || b.x > BRICK_FIELD_W - BALL_R) b.vx = b.x < BALL_R ? Math.abs(b.vx) : -Math.abs(b.vx);
            if (b.y < BALL_R) b.vy = Math.abs(b.vy);
          }
          if (finale.left <= 0) {
            fx.finale = null;
            finale.done();
          }
          draw();
          raf = requestAnimationFrame(tick);
          return;
        }

        const before = gameRef.current;
        const res = stepBricks(before, dt);
        gameRef.current = res.game;

        let gameOver = false;
        let record = false;
        let cleared: { level: number; nextLevel: number; score: number; lives: number; record: boolean } | null = null;
        const roundEnding = res.events.some((e) => e.type === 'gameOver');
        const played = new Set<string>();
        for (const ev of res.events) {
          if (ev.type === 'paddle') {
            fx.paddleGlow = 1;
            if (!reduced && ev.x !== undefined && ev.y !== undefined)
              fx.rings.push({ x: ev.x, y: ev.y, color: '#38bdf8', age: 0, dur: 0.25 });
            if (!played.has('paddle')) {
              played.add('paddle');
              playSound('gameHit');
              haptic('hit');
            }
          } else if (ev.type === 'wall') {
            if (!played.has('wall')) {
              played.add('wall');
              playSound('gameWall');
              haptic('tap');
            }
          } else if (ev.type === 'shield') {
            if (!reduced && ev.x !== undefined && ev.y !== undefined)
              fx.rings.push({ x: ev.x, y: ev.y, color: '#10b981', age: 0, dur: 0.28 });
            if (!played.has('shield')) {
              played.add('shield');
              playSound('gameWall', { pitch: 1.25 });
              haptic('hit');
            }
          } else if (ev.type === 'brickHit') {
            if (!played.has('brickHit')) {
              played.add('brickHit');
              playSound('gameSelect');
              haptic('tap');
            }
          } else if (ev.type === 'brickBreak') {
            if (ev.x !== undefined && ev.y !== undefined) {
              const color = brickColorFor(ev.color ?? '#fff', themeRef.current.bricks);
              addSparks(ev.x, ev.y, color, 4);
              if (!reduced && ev.brick) {
                const { brick, vx = 0, vy = 0 } = ev;
                fx.shards.push(...shatter(brick, vx, vy, color, res.game.level !== before.level));
                if (fx.shards.length > 110) fx.shards.splice(0, fx.shards.length - 110);
                for (const nb of touching(before.bricks, brick)) {
                  const dx = nb.x + nb.w / 2 - ev.x;
                  const dy = nb.y + nb.h / 2 - ev.y;
                  const len = Math.hypot(dx, dy) || 1;
                  fx.shoves.set(nb.id, { x: 0, y: 0, vx: (dx / len) * 26, vy: (dy / len) * 26 });
                }
              }
            }
            if (!roundEnding && !played.has('brickBreak')) {
              played.add('brickBreak');
              playSound('gameMatch');
              haptic('tap');
            }
          } else if (ev.type === 'powerup') {
            if (!reduced && ev.x !== undefined && ev.y !== undefined && ev.kind) {
              fx.rings.push({ x: ev.x, y: ev.y, color: POWERUP_META[ev.kind].color, age: 0, dur: 0.35 });
            }
            if (!played.has('powerup')) {
              played.add('powerup');
              playSound('gamePowerup');
              haptic('match');
            }
          } else if (ev.type === 'lifeLost') {
            if (!roundEnding && !played.has('lifeLost')) {
              played.add('lifeLost');
              playSound('gameError');
              haptic('error');
            }
          } else if (ev.type === 'levelClear') {
            record = res.game.score > 0 && submitResult('bricks', player, res.game.score, false);
            haptic('combo');
            cleared = {
              level: res.game.level - 1,
              nextLevel: res.game.level,
              score: res.game.score,
              lives: res.game.lives,
              record,
            };
          } else if (ev.type === 'gameOver') {
            haptic('error');
            record = res.game.score > 0 && submitResult('bricks', player, res.game.score, false);
            gameOver = true;
          }
        }
        const next = cleared;
        const goOn = () => {
          syncHud(res.game, gameOver, record);
          if (next) setStageClear(next);
        };
        if (!next || reduced) goOn();
        else {
          // the old level stays in sight until its last pieces have fallen
          syncHud({ ...before, score: res.game.score });
          fx.shoves.clear();
          const show = { ...before, bricks: [], drops: [], balls: before.balls.map((b) => ({ ...b })) };
          fx.finale = { left: FINALE_S, show, done: goOn };
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() reads refs directly so the animation loop never restarts on HUD updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, started, hud.over, stageClear, themes.bricks, size.width, size.height, player]);

  const launch = () => {
    const g = gameRef.current;
    if (!started || g.launched || g.lives <= 0 || stageClear || hud.over || fxRef.current.finale) return;
    gameRef.current = { ...g, launched: true, balls: [launchBall(g.paddleX, g.level)] };
    playSound('gameSelect', { pitch: 1.15 });
    haptic('tap');
    syncHud(gameRef.current);
  };

  const move = (delta: number) => {
    const g = gameRef.current;
    gameRef.current = { ...g, paddleX: dragBrickPaddle(g.paddleX, delta, g.paddleW) };
  };
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started || hud.over || stageClear || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, lastClientX: e.clientX, moved: false };
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!started || hud.over || stageClear || !drag || drag.pointerId !== e.pointerId) return;
    const { s } = geometry();
    if (s <= 0) return;
    const dxPx = e.clientX - drag.lastClientX;
    drag.lastClientX = e.clientX;
    if (Math.abs(dxPx) > 1.5) drag.moved = true;
    move(dxPx / s);
  };

  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (!hud.over && !gameRef.current.launched && !drag.moved) launch();
  };

  const restart = (keepStarted = true) => {
    dragRef.current = null;
    fxRef.current = freshFx();
    gameRef.current = newBrickGame();
    setStageClear(null);
    setStarted(keepStarted);
    syncHud(gameRef.current, false, false);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className={`game bricks ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <div className="game-bar">
          <span className="game-stat big">{t('games.bricks.level', { n: hud.level })}</span>
          <span className="game-stat">{t('games.gems.score', { n: hud.score })}</span>
          <span className="game-stat" aria-label={t('games.bricks.lives', { n: hud.lives })}>
            {'❤️'.repeat(Math.max(0, hud.lives))}
          </span>
          {hud.pierce > 0 && <span className="game-power p-pierce">🔥 {hud.pierce}s</span>}
          {hud.shield > 0 && <span className="game-power p-shield">🛡 {hud.shield}s</span>}
          {hud.wide > 0 && <span className="game-power p-wide">↔ {hud.wide}s</span>}
          <span className="game-spacer" />
          {best !== undefined && <span className="game-stat muted">{t('games.bestScore', { n: best })}</span>}
          {!hud.over && !stageClear && (
            <>
              <button className="btn" aria-label={t('games.moveLeft')} onClick={() => move(-10)}>
                ←
              </button>
              {!hud.launched && (
                <button className="btn" onClick={launch}>
                  {t('games.shoot')}
                </button>
              )}
              <button className="btn" aria-label={t('games.moveRight')} onClick={() => move(10)}>
                →
              </button>
            </>
          )}
          <RoundButton />
        </div>
      )}
      <div
        className="game-stage paddle-stage"
        ref={wrapRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        <canvas
          ref={canvasRef}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.bricks.name')}
        />
        {!started && (
          <GameStart
            gameId="bricks"
            player={player}
            recordKey="bricks"
            hint={t('games.bricks.hint')}
            onStart={() => setStarted(true)}
            theme={
              <GameThemePicker
                value={themes.bricks}
                onChange={(bricks) => updateGamesThemes({ bricks })}
                options={BRICK_THEMES.map((id) => ({ id, label: t(`games.bricks.themes.${id}`), colors: BRICK_THEME_SWATCHES[id] }))}
              />
            }
          />
        )}
        {started && !hud.launched && !hud.over && !stageClear && (
          <div className="paddle-start">
            <span>{t('games.paddle.tap')}</span>
            <small>{t('games.bricks.hint')}</small>
          </div>
        )}
        {stageClear && !hud.over && started && (
          <Result
            won
            interim
            title={t('games.levelCleared', { n: stageClear.level })}
            text={t('games.gems.score', { n: stageClear.score })}
            stats={[
              { label: t('games.stats.level'), value: String(stageClear.level) },
              { label: t('games.stats.score'), value: String(stageClear.score), highlight: true },
              { label: t('games.stats.lives'), value: String(stageClear.lives) },
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
            ]}
            record={stageClear.record}
            nextLabel={t('games.nextLevelN', { n: stageClear.nextLevel })}
            onNext={() => {
              playSound('gameSelect');
              haptic('tap');
              setStageClear(null);
            }}
            onAgain={() => restart(false)}
          />
        )}
        {hud.over && started && (
          <Result
            won={false}
            title={t('games.bricks.over')}
            text={hud.record ? t('games.newBest') : t('games.gems.score', { n: hud.score })}
            stats={[
              { label: t('games.stats.level'), value: String(hud.level) },
              { label: t('games.stats.score'), value: String(hud.score), highlight: true },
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
