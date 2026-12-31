import { useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  HERO_R,
  HOPPER_H,
  HOPPER_W,
  PLAT_H,
  newHopperGame,
  skyAt,
  stepHopper,
  yOfHeight,
  type HopperEvent,
  type HopperGame,
} from './logic/hopper';
import { HOPPER_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type HopperTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { drawFlag, useFlags } from './flags';
import { canvasScale, releaseCanvas } from './canvas';

const HOPPER_THEME_SWATCHES: Record<HopperTheme, [string, string]> = {
  meadow: ['#7dd3fc', '#22c55e'],
  notebook: ['#fefce8', '#3b82f6'],
  space: ['#0f172a', '#a855f7'],
  candy: ['#fbcfe8', '#ec4899'],
};

interface HopperVisual {
  skyTop: string;
  skyBot: string;
  frame: string;
  solid: string;
  solidRim: string;
  moving: string;
  movingRim: string;
  fragile: string;
  fragileRim: string;
  springPad: string;
  heroBody: string;
  heroBelly: string;
  heroFeet: string;
  heroStroke: string;
  star: string;
  cloud: string;
  notebook?: boolean;
  starsBg?: boolean;
}

/** the four skies above the first one, each [top, bottom] */
const HIGH_SKIES: Record<HopperTheme, [string, string][]> = {
  meadow: [
    ['#2f80d8', '#bfe3fb'],
    ['#4a3a8f', '#f6a77c'],
    ['#101a44', '#43458c'],
    ['#04060f', '#141b3d'],
  ],
  notebook: [
    ['#e8f1fb', '#fdf8d8'],
    ['#f3dccd', '#e6e4f4'],
    ['#33415f', '#5b6b8c'],
    ['#171c2b', '#28324a'],
  ],
  space: [
    ['#0a1233', '#2a1f63'],
    ['#1a0b38', '#4b1f6b'],
    ['#07202e', '#14535c'],
    ['#020308', '#0d1024'],
  ],
  candy: [
    ['#c4b5fd', '#fbcfe8'],
    ['#8b5cf6', '#fda4af'],
    ['#4c1d95', '#a5469a'],
    ['#1e0b3a', '#4a1d63'],
  ],
};
/** from this sky on it is dark: stars come out, the clouds stay below */
const DARK_FROM = 3;

const mixHex = (a: string, b: string, t: number) => {
  const at = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t)).join(' ')})`;
};

/** What drifts by at a certain height: [height, across, picture]. The sock has been missing for years. */
const SIGHTS: [number, number, 'balloon' | 'kite' | 'moon' | 'satellite' | 'sock' | 'planet'][] = [
  [260, 22, 'kite'],
  [620, 74, 'balloon'],
  [1050, 26, 'balloon'],
  [1650, 72, 'moon'],
  [2150, 24, 'satellite'],
  [2650, 70, 'sock'],
  [3300, 28, 'planet'],
];

function drawSight(ctx: CanvasRenderingContext2D, kind: (typeof SIGHTS)[number][2], time: number) {
  const fill = (color: string, path: () => void) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    path();
    ctx.fill();
  };
  if (kind === 'kite') {
    ctx.rotate(0.35 + Math.sin(time * 1.3) * 0.12);
    fill('#f97316', () => {
      ctx.moveTo(0, -8);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-5.5, 0);
    });
    fill('#fde047', () => {
      ctx.moveTo(0, -8);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(0, 0);
    });
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.quadraticCurveTo(4 + Math.sin(time * 3) * 2, 15, -1, 22);
    ctx.stroke();
  } else if (kind === 'balloon') {
    ctx.translate(0, Math.sin(time * 0.8) * 1.5);
    fill('#f43f5e', () => ctx.arc(0, 0, 9, 0, Math.PI * 2));
    fill('#fff1d6', () => ctx.ellipse(0, 0, 4, 9, 0, 0, Math.PI * 2));
    fill('#f43f5e', () => ctx.ellipse(0, 0, 1.4, 9, 0, 0, Math.PI * 2));
    ctx.strokeStyle = 'rgba(80, 50, 30, 0.7)';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(-5, 7.5);
    ctx.lineTo(-2, 13);
    ctx.moveTo(5, 7.5);
    ctx.lineTo(2, 13);
    ctx.stroke();
    fill('#a16207', () => ctx.roundRect(-2.6, 13, 5.2, 3.6, 0.8));
  } else if (kind === 'moon') {
    fill('#f3ecd2', () => ctx.arc(0, 0, 12, 0, Math.PI * 2));
    fill('#ddd3b0', () => {
      ctx.arc(-4, -3, 2.6, 0, Math.PI * 2);
      ctx.moveTo(7.2, 4);
      ctx.arc(4, 4, 3.2, 0, Math.PI * 2);
      ctx.moveTo(6.5, -5);
      ctx.arc(5, -5, 1.5, 0, Math.PI * 2);
    });
  } else if (kind === 'satellite') {
    ctx.rotate(-0.4 + Math.sin(time * 0.6) * 0.1);
    fill('#60a5fa', () => {
      ctx.rect(-12, -2.4, 8, 4.8);
      ctx.rect(4, -2.4, 8, 4.8);
    });
    fill('#e2e8f0', () => ctx.roundRect(-3.4, -3.4, 6.8, 6.8, 1.2));
    fill(Math.sin(time * 4) > 0.4 ? '#f87171' : '#7f1d1d', () => ctx.arc(0, -4.6, 0.9, 0, Math.PI * 2));
  } else if (kind === 'sock') {
    ctx.rotate(time * 0.35);
    fill('#34d399', () => {
      ctx.roundRect(-3, -9, 6.4, 12, 1.4);
      ctx.roundRect(-3, -1, 12, 6.4, 3.2);
    });
    fill('#f8fafc', () => {
      ctx.rect(-3, -6, 6.4, 1.5);
      ctx.rect(-3, -3, 6.4, 1.5);
    });
  } else {
    fill('#fb923c', () => ctx.arc(0, 0, 9, 0, Math.PI * 2));
    fill('#fdba74', () => ctx.ellipse(0, -2.4, 8.4, 1.5, 0, 0, Math.PI * 2));
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, 1, 15, 3.6, -0.2, -0.35, Math.PI + 0.35);
    ctx.stroke();
  }
}

const HOPPER_VISUALS: Record<HopperTheme, HopperVisual> = {
  meadow: {
    skyTop: '#38bdf8',
    skyBot: '#e0f2fe',
    frame: 'rgba(15, 23, 42, 0.14)',
    solid: '#22c55e',
    solidRim: '#15803d',
    moving: '#0ea5e9',
    movingRim: '#0369a1',
    fragile: '#d97706',
    fragileRim: '#92400e',
    springPad: '#facc15',
    heroBody: '#f97316',
    heroBelly: '#ffedd5',
    heroFeet: '#c2410c',
    heroStroke: '#7c2d12',
    star: '#fbbf24',
    cloud: 'rgba(255,255,255,0.68)',
  },
  notebook: {
    skyTop: '#fefce8',
    skyBot: '#fef9c3',
    frame: 'rgba(120, 113, 108, 0.24)',
    solid: '#4ade80',
    solidRim: '#166534',
    moving: '#60a5fa',
    movingRim: '#1d4ed8',
    fragile: '#d6a468',
    fragileRim: '#78350f',
    springPad: '#f43f5e',
    heroBody: '#84cc16',
    heroBelly: '#ecfccb',
    heroFeet: '#3f6212',
    heroStroke: '#1c1917',
    star: '#f59e0b',
    cloud: 'rgba(148,163,184,0.2)',
    notebook: true,
  },
  space: {
    skyTop: '#070b1e',
    skyBot: '#1e1b4b',
    frame: 'rgba(168, 85, 247, 0.35)',
    solid: '#8b5cf6',
    solidRim: '#c4b5fd',
    moving: '#22d3ee',
    movingRim: '#a5f3fc',
    fragile: '#f43f5e',
    fragileRim: '#fda4af',
    springPad: '#fde047',
    heroBody: '#38bdf8',
    heroBelly: '#e0f2fe',
    heroFeet: '#0284c7',
    heroStroke: '#e0f2fe',
    star: '#fde047',
    cloud: 'rgba(255,255,255,0.85)',
    starsBg: true,
  },
  candy: {
    skyTop: '#f9a8d4',
    skyBot: '#fef2f2',
    frame: 'rgba(219, 39, 119, 0.2)',
    solid: '#ec4899',
    solidRim: '#be185d',
    moving: '#a855f7',
    movingRim: '#7e22ce',
    fragile: '#fb923c',
    fragileRim: '#c2410c',
    springPad: '#fde047',
    heroBody: '#14b8a6',
    heroBelly: '#ccfbf1',
    heroFeet: '#0f766e',
    heroStroke: '#134e4a',
    star: '#facc15',
    cloud: 'rgba(255,255,255,0.72)',
  },
};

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

interface Ring {
  x: number;
  y: number;
  color: string;
  age: number;
  dur: number;
  maxR: number;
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

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, spin: number, fill: string, stroke: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.48;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.55;
  ctx.stroke();
  ctx.restore();
}

/** An endless climb from the meadow into space: 4 themes, rising stages, springs, a rocket pack, the others' flags. */
export function SkyHopper({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const gameRef = useRef<HopperGame>(newHopperGame());
  const [hud, setHud] = useState({
    stage: 1,
    score: 0,
    stars: 0,
    jetpack: false,
    over: false,
    record: false,
  });

  const themes = useGamesThemes();
  const records = useRecords();
  const best = records.hopper?.[player];

  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const inputRef = useRef<{ left: boolean; right: boolean; btnLeft: boolean; btnRight: boolean; targetX: number | null }>({
    left: false,
    right: false,
    btnLeft: false,
    btnRight: false,
    targetX: null,
  });

  const fxRef = useRef<{ particles: Particle[]; rings: Ring[]; pops: PopText[]; time: number }>({
    particles: [],
    rings: [],
    pops: [],
    time: 0,
  });

  const flags = useFlags('hopper', player);
  const flagsRef = useRef(flags);
  useEffect(() => {
    flagsRef.current = flags;
  }, [flags]);
  /** where each flag stands right now (extra points pull it closer, smoothly) */
  const flagYRef = useRef(new Map<string, number>());

  const themeRef = useRef<{ vis: HopperVisual; skies: [string, string][]; font: string }>({
    skies: HIGH_SKIES[themes.hopper],
    vis: HOPPER_VISUALS[themes.hopper],
    font: 'system-ui, sans-serif',
  });

  const paused = useRound(started, hud.over);
  useLiveScore(started ? 'hopper' : null, hud.score);
  useEffect(() => {
    const el = wrapRef.current;
    const font = el ? getComputedStyle(el).fontFamily || 'system-ui, sans-serif' : 'system-ui, sans-serif';
    themeRef.current = { vis: HOPPER_VISUALS[themes.hopper], skies: HIGH_SKIES[themes.hopper], font };
  }, [themes.hopper, wrapRef]);

  useEffect(() => {
    const el = canvasRef.current;
    return () => {
      if (el) releaseCanvas(el);
    };
  }, []);

  const geometry = useCallback(() => {
    const s = Math.min(size.width / HOPPER_W, size.height / HOPPER_H);
    const ox = (size.width - HOPPER_W * s) / 2;
    const oy = (size.height - HOPPER_H * s) / 2;
    return { s: Math.max(0.1, s), ox, oy };
  }, [size.width, size.height]);

  const syncHud = useCallback((g: HopperGame, record = false) => {
    setHud((prev) => {
      const jetpack = g.jetpack > 0;
      if (
        prev.stage === g.stage &&
        prev.score === g.score &&
        prev.stars === g.stars &&
        prev.jetpack === jetpack &&
        prev.over === g.over &&
        prev.record === record
      ) {
        return prev;
      }
      return { stage: g.stage, score: g.score, stars: g.stars, jetpack, over: g.over, record };
    });
  }, []);

  const handleEvents = useCallback((events: HopperEvent[]) => {
    const fx = fxRef.current;
    const vis = themeRef.current.vis;
    const addBurst = (x: number, y: number, color: string, count: number, speed = 28) => {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const sp = speed * (0.45 + Math.random() * 0.75);
        fx.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 10,
          color,
          r: 1.1 + Math.random() * 1.1,
          age: 0,
          dur: 0.34 + Math.random() * 0.22,
        });
      }
    };

    for (const ev of events) {
      switch (ev.kind) {
        case 'bounce':
          playSound('gameHit', { pitch: ev.platform === 'moving' ? 1.15 : 1.0 });
          haptic('tap');
          addBurst(ev.x, ev.y, ev.platform === 'moving' ? vis.moving : vis.solid, 6, 20);
          break;
        case 'spring':
          playSound('gamePowerup', { pitch: 1.18 });
          haptic('match');
          addBurst(ev.x, ev.y, vis.springPad, 12, 34);
          fx.rings.push({ x: ev.x, y: ev.y, color: vis.springPad, age: 0, dur: 0.36, maxR: 13 });
          fx.pops.push({ x: ev.x, y: ev.y - 6, text: '+30', color: vis.springPad, age: 0, dur: 0.65 });
          break;
        case 'break':
          playSound('gameWall', { pitch: 0.78 });
          haptic('hit');
          addBurst(ev.x, ev.y, vis.fragile, 10, 26);
          break;
        case 'star':
          playSound('gameMatch', { pitch: 1.25 });
          haptic('tap');
          addBurst(ev.x, ev.y, vis.star, 10, 30);
          fx.rings.push({ x: ev.x, y: ev.y, color: vis.star, age: 0, dur: 0.32, maxR: 10 });
          fx.pops.push({ x: ev.x, y: ev.y - 4, text: `+${ev.points}`, color: vis.star, age: 0, dur: 0.7 });
          break;
        case 'jetpack':
          playSound('gameOrb', { pitch: 1.1 });
          haptic('match');
          addBurst(ev.x, ev.y, '#fb923c', 16, 40);
          fx.rings.push({ x: ev.x, y: ev.y, color: '#fb923c', age: 0, dur: 0.45, maxR: 16 });
          fx.pops.push({ x: ev.x, y: ev.y - 6, text: '🚀 +100', color: '#fde047', age: 0, dur: 0.9, big: true });
          break;
        case 'stageUp':
          playSound('gameWin', { pitch: 1.05 });
          haptic('match');
          fx.pops.push({
            x: HOPPER_W / 2,
            y: gameRef.current.camY + HOPPER_H * 0.34,
            text: `${t('games.bricks.level', { n: ev.stage })}!`,
            color: '#fde047',
            age: 0,
            dur: 1.15,
            big: true,
          });
          break;
        case 'fall':
          playSound('gameLose');
          haptic('error');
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
    const { vis, skies, font } = themeRef.current;
    const fx = fxRef.current;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    // Rounded playfield clip
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0.8, 0.8, HOPPER_W - 1.6, HOPPER_H - 1.6, 7);
    ctx.clip();

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, HOPPER_H);
    // the sky follows the height of the picture, not every hop of the hero
    const height = Math.max(0, -g.camY * 1.4);
    const sky = skyAt(height);
    const lower = sky.from ? skies[sky.from - 1] : ([vis.skyTop, vis.skyBot] as const);
    const upper = skies[Math.min(sky.from, skies.length - 1)];
    skyGrad.addColorStop(0, mixHex(lower[0], upper[0], sky.t));
    skyGrad.addColorStop(1, mixHex(lower[1], upper[1], sky.t));
    const dark = vis.starsBg ? 1 : Math.max(0, Math.min(1, sky.from + sky.t - DARK_FROM + 1));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, HOPPER_W, HOPPER_H);

    // Theme-specific parallax backdrop
    if (vis.notebook) {
      const gridStep = 10;
      const offsetY = (((-g.camY * 0.6) % gridStep) + gridStep) % gridStep;
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.16)';
      ctx.lineWidth = 0.35;
      for (let x = gridStep; x < HOPPER_W; x += gridStep) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, HOPPER_H);
        ctx.stroke();
      }
      for (let y = offsetY; y < HOPPER_H; y += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(HOPPER_W, y);
        ctx.stroke();
      }
      // Classic red notebook margin line
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.36)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(13, HOPPER_H);
      ctx.stroke();
    }
    if (dark > 0) {
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 37 + 11) % 94) + 3;
        const sy = (((i * 53 - g.camY * (0.18 + (i % 3) * 0.08)) % HOPPER_H) + HOPPER_H) % HOPPER_H;
        const tw = 0.45 + 0.55 * Math.sin(fx.time * 2.5 + i);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = (0.3 + tw * 0.65) * dark;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 0.95 : 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (!vis.notebook && dark < 1) {
      // Soft parallax clouds, left behind on the way up
      ctx.fillStyle = vis.cloud;
      ctx.globalAlpha = 1 - dark;
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 29 + 14) % 90) + 5;
        const cy = ((((i * 31 - g.camY * 0.22) % (HOPPER_H + 24)) + (HOPPER_H + 24)) % (HOPPER_H + 24)) - 12;
        ctx.beginPath();
        for (const [dx, dy, r] of [
          [0, 0, 7.5],
          [6.5, -1.5, 6],
          [-6, 0.5, 5.2],
        ]) {
          ctx.moveTo(cx + dx + r, cy + dy);
          ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Things that drift by far away: they pass slower than the platforms
    for (const [at, across, kind] of SIGHTS) {
      const y = HOPPER_H * 0.4 - (at - height) * 0.3;
      if (y < -30 || y > HOPPER_H + 30) continue;
      ctx.save();
      ctx.translate(across, y);
      ctx.globalAlpha = 0.85;
      drawSight(ctx, kind, fx.time);
      ctx.restore();
    }

    // Subtle stage watermark
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dark > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    ctx.font = `800 18px ${font}`;
    ctx.fillText(`S${g.stage}`, HOPPER_W / 2, HOPPER_H * 0.5);
    ctx.restore();

    // World-space entities (offset by camY)
    ctx.save();
    ctx.translate(0, -g.camY);

    // How far the others got: a line across the sky with a little flag
    for (const flag of flagsRef.current) {
      const won = g.score > flag.score;
      const wanted = yOfHeight(flag.score - g.bonusScore);
      const known = flagYRef.current.get(flag.id);
      // once overtaken it stays where it was
      const y = known === undefined ? wanted : won ? known : known + (wanted - known) * 0.12;
      flagYRef.current.set(flag.id, y);
      if (y < g.camY - 4 || y > g.camY + HOPPER_H + 16) continue;
      ctx.save();
      ctx.globalAlpha = won ? 0.35 : 0.8;
      ctx.strokeStyle = flag.color;
      ctx.lineWidth = 0.7;
      ctx.setLineDash([2.4, 2]);
      ctx.beginPath();
      ctx.moveTo(2, y);
      ctx.lineTo(HOPPER_W - 2, y);
      ctx.stroke();
      ctx.restore();
      drawFlag(ctx, flag, { x: 4, y }, { time: fx.time, font, size: 4, won });
    }

    for (const p of g.platforms) {
      if (p.broken) continue;
      if (p.y < g.camY - 18 || p.y > g.camY + HOPPER_H + 12) continue;

      const fill = p.kind === 'moving' ? vis.moving : p.kind === 'fragile' ? vis.fragile : vis.solid;
      const rim = p.kind === 'moving' ? vis.movingRim : p.kind === 'fragile' ? vis.fragileRim : vis.solidRim;

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.beginPath();
      ctx.roundRect(p.x + 0.6, p.y + 1.1, p.w, PLAT_H, 1.8);
      ctx.fill();

      // Platform body
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, PLAT_H, 1.8);
      ctx.fill();

      // Gloss highlight strip
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.roundRect(p.x + 1.2, p.y + 0.45, Math.max(2, p.w - 2.4), 0.95, 0.5);
      ctx.fill();

      ctx.strokeStyle = rim;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, PLAT_H, 1.8);
      ctx.stroke();

      // Fragile crack marks
      if (p.kind === 'fragile') {
        const mx = p.x + p.w * 0.5;
        ctx.strokeStyle = rim;
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(mx - 2.2, p.y);
        ctx.lineTo(mx - 0.6, p.y + PLAT_H * 0.52);
        ctx.lineTo(mx + 1.2, p.y + PLAT_H * 0.36);
        ctx.lineTo(mx + 2.4, p.y + PLAT_H);
        ctx.stroke();
      }

      // Moving chevrons
      if (p.kind === 'moving') {
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.font = `700 2.7px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('‹ ›', p.x + p.w / 2, p.y + PLAT_H / 2 + 0.15);
      }

      // Spring pad on top
      if (p.kind === 'spring') {
        const sx = p.x + p.w / 2;
        const lift = p.springPop * 3.4;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(sx - 2.2, p.y);
        ctx.lineTo(sx + 2.2, p.y - 1.1 - lift * 0.4);
        ctx.lineTo(sx - 2.2, p.y - 2.1 - lift * 0.8);
        ctx.stroke();

        ctx.fillStyle = vis.springPad;
        ctx.strokeStyle = '#854d0e';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.roundRect(sx - 3.6, p.y - 3.4 - lift, 7.2, 1.6, 0.8);
        ctx.fill();
        ctx.stroke();
      }

      // Floating collectible star
      if (p.hasStar) {
        const bob = Math.sin(fx.time * 4.5 + p.id) * 1.2;
        drawStar(ctx, p.x + p.w / 2, p.y - 7.5 + bob, 3.2, Math.sin(fx.time * 2 + p.id) * 0.25, vis.star, '#92400e');
      }

      // Floating jetpack pickup
      if (p.hasJetpack) {
        const jx = p.x + p.w / 2;
        const jy = p.y - 7.5 + Math.sin(fx.time * 5 + p.id) * 1.1;
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.roundRect(jx - 2.6, jy - 3.2, 2.3, 6.2, 1);
        ctx.roundRect(jx + 0.3, jy - 3.2, 2.3, 6.2, 1);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(jx - 1.45, jy + 3.4, 1.1, 0, Math.PI * 2);
        ctx.arc(jx + 1.45, jy + 3.4, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Expanding rings
    for (const r of fx.rings) {
      const p = r.age / r.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.1 * (1 - p * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2 + r.maxR * p, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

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

    // Cute squash-and-stretch hero
    const sq = g.squash;
    const stretch = g.vy < -60 ? 0.16 : 0;
    const scaleX = 1 + sq * 0.28 - stretch * 0.5;
    const scaleY = 1 - sq * 0.24 + stretch;

    const drawHeroAt = (hx: number, hy: number) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(scaleX, scaleY);

      // Jetpack strapped behind hero when active
      if (g.jetpack > 0) {
        const bx = -g.facing * 4.2;
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.roundRect(bx - 1.5, -2.5, 3, 5.4, 1);
        ctx.fill();
        ctx.stroke();

        // Animated thruster flame
        const flameH = 4 + Math.sin(fx.time * 48) * 1.8;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(bx - 1.3, 3);
        ctx.lineTo(bx + 1.3, 3);
        ctx.lineTo(bx, 3 + flameH);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(bx - 0.7, 3);
        ctx.lineTo(bx + 0.7, 3);
        ctx.lineTo(bx, 3 + flameH * 0.62);
        ctx.closePath();
        ctx.fill();
      }

      // Little bouncy feet
      ctx.fillStyle = vis.heroFeet;
      ctx.beginPath();
      ctx.ellipse(-2.1, HERO_R - 0.5, 1.8, 1.15, 0, 0, Math.PI * 2);
      ctx.ellipse(2.1, HERO_R - 0.5, 1.8, 1.15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main body pill
      ctx.fillStyle = vis.heroBody;
      ctx.strokeStyle = vis.heroStroke;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.arc(0, -0.4, HERO_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Soft belly highlight
      ctx.fillStyle = vis.heroBelly;
      ctx.beginPath();
      ctx.ellipse(g.facing * 0.5, 1.2, HERO_R * 0.55, HERO_R * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expressive directional eyes
      const eyeOff = g.facing * 1.25;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeOff - 1.3, -1.6, 1.25, 0, Math.PI * 2);
      ctx.arc(eyeOff + 1.4, -1.6, 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(eyeOff - 1.0 + g.facing * 0.25, -1.65, 0.62, 0, Math.PI * 2);
      ctx.arc(eyeOff + 1.7 + g.facing * 0.25, -1.65, 0.62, 0, Math.PI * 2);
      ctx.fill();

      // Happy smile
      ctx.strokeStyle = vis.heroStroke;
      ctx.lineWidth = 0.55;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(eyeOff + 0.1, -0.1, 1.35, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      ctx.restore();
    };

    drawHeroAt(g.x, g.y);
    // Seamless wrap-around ghost on opposite edge
    if (g.x < HERO_R * 1.5) drawHeroAt(g.x + HOPPER_W, g.y);
    else if (g.x > HOPPER_W - HERO_R * 1.5) drawHeroAt(g.x - HOPPER_W, g.y);

    // Floating score & level popups
    for (const pop of fx.pops) {
      const p = pop.age / pop.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p * p);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${pop.big ? 6.4 : 4.6}px ${font}`;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.strokeText(pop.text, pop.x, pop.y - p * 9);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - p * 9);
      ctx.restore();
    }

    ctx.restore(); // end camera transform
    ctx.restore(); // end playfield clip

    // Crisp playfield outer border
    ctx.strokeStyle = vis.frame;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(0.8, 0.8, HOPPER_W - 1.6, HOPPER_H - 1.6, 7);
    ctx.stroke();

    ctx.restore();
  }, [geometry, size.width, size.height]);

  useEffect(() => {
    draw();
  }, [draw, themes.hopper, started]);

  // Keyboard steering
  useEffect(() => {
    if (paused) {
      return;
    }
    if (!started) return;
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        inputRef.current.left = down;
        if (down) inputRef.current.targetX = null;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        inputRef.current.right = down;
        if (down) inputRef.current.targetX = null;
      }
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [paused, started]);

  // Main 60fps animation loop
  useEffect(() => {
    if (paused) {
      inputRef.current = { left: false, right: false, btnLeft: false, btnRight: false, targetX: null };
      return;
    }
    if (!started) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;

      const fx = fxRef.current;
      fx.time += dt;

      const inp = inputRef.current;
      const axis = (inp.right || inp.btnRight ? 1 : 0) - (inp.left || inp.btnLeft ? 1 : 0);

      if (!gameRef.current.over) {
        const prevOver = gameRef.current.over;
        const { game: next, events } = stepHopper(gameRef.current, dt, {
          axis,
          targetX: axis !== 0 ? null : inp.targetX,
        });
        gameRef.current = next;

        // Jetpack exhaust particles while boosting
        if (next.jetpack > 0 && Math.random() < 0.7) {
          fx.particles.push({
            x: next.x - next.facing * 4,
            y: next.y + 4,
            vx: (Math.random() - 0.5) * 14,
            vy: 34 + Math.random() * 18,
            color: Math.random() < 0.5 ? '#fb923c' : '#fde047',
            r: 1.5,
            age: 0,
            dur: 0.25,
          });
        }

        if (events.length > 0) handleEvents(events);

        let isNewRecord = false;
        if (next.over && !prevOver) {
          isNewRecord = next.score > 0 && submitResult('hopper', player, next.score, false);
          if (isNewRecord) playSound('gameRecord');
        }
        syncHud(next, isNewRecord);
      }

      // Advance VFX
      for (const pt of fx.particles) {
        pt.age += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 45 * dt;
      }
      fx.particles = fx.particles.filter((pt) => pt.age < pt.dur);
      for (const r of fx.rings) r.age += dt;
      fx.rings = fx.rings.filter((r) => r.age < r.dur);
      for (const pop of fx.pops) pop.age += dt;
      fx.pops = fx.pops.filter((pop) => pop.age < pop.dur);

      draw();
      if (gameRef.current.over && fx.particles.length === 0 && fx.rings.length === 0 && fx.pops.length === 0) {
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

  const toWorldX = (e: RPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { s, ox } = geometry();
    const wx = (e.clientX - rect.left - ox) / s;
    return Math.max(2, Math.min(HOPPER_W - 2, wx));
  };

  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started || gameRef.current.over) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    inputRef.current.targetX = toWorldX(e);
  };

  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started || gameRef.current.over || inputRef.current.targetX === null) return;
    inputRef.current.targetX = toWorldX(e);
  };

  const onStageUp = () => {
    inputRef.current.targetX = null;
  };

  const restart = (keepStarted: boolean) => {
    inputRef.current = { left: false, right: false, btnLeft: false, btnRight: false, targetX: null };
    fxRef.current = { particles: [], rings: [], pops: [], time: 0 };
    flagYRef.current.clear();
    gameRef.current = newHopperGame();
    setStarted(keepStarted);
    syncHud(gameRef.current, false);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className={`game hopper ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <div className="game-bar">
          <span className="game-stat big">{t('games.bricks.level', { n: hud.stage })}</span>
          <span className="game-stat">{t('games.gems.score', { n: hud.score })}</span>
          <span className="game-stat">★ {hud.stars}</span>
          {hud.jetpack && <span className="game-power p-pierce">🚀</span>}
          <span className="game-spacer" />
          {best !== undefined && <span className="game-stat muted">{t('games.bestScore', { n: best })}</span>}
          <RoundButton />
        </div>
      )}

      <div className="hopper-body">
        <div
          className="game-stage paddle-stage hopper-stage"
          ref={wrapRef}
          onPointerDown={onStageDown}
          onPointerMove={onStageMove}
          onPointerUp={onStageUp}
          onPointerCancel={onStageUp}
        >
          <canvas
            ref={canvasRef}
            className="paddle-canvas"
            style={{ width: size.width, height: size.height }}
            aria-label={t('games.hopper.name')}
          />

          {!started && (
            <GameStart
              gameId="hopper"
              player={player}
              recordKey="hopper"
              hint={t('games.hopper.hint')}
              onStart={() => {
                gameRef.current = newHopperGame();
                syncHud(gameRef.current, false);
                setStarted(true);
              }}
              theme={
                <GameThemePicker
                  value={themes.hopper}
                  onChange={(hopper) => updateGamesThemes({ hopper })}
                  options={HOPPER_THEMES.map((id) => ({
                    id,
                    label: t(`games.hopper.themes.${id}`),
                    colors: HOPPER_THEME_SWATCHES[id],
                  }))}
                />
              }
            />
          )}

          {hud.over && started && (
            <Result
              won={hud.record || hud.stage >= 2}
              title={t('games.hopper.over')}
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

        {started && !hud.over && (
          <div className="hopper-controls" role="group" aria-label={t('games.hopper.controls')}>
            <button
              type="button"
              className="btn pinball-flip-btn"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.btnLeft = true;
                inputRef.current.targetX = null;
              }}
              onPointerUp={() => {
                inputRef.current.btnLeft = false;
              }}
              onPointerCancel={() => {
                inputRef.current.btnLeft = false;
              }}
            >
              ◄ {t('games.pinball.left')}
            </button>
            <button
              type="button"
              className="btn pinball-flip-btn"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.btnRight = true;
                inputRef.current.targetX = null;
              }}
              onPointerUp={() => {
                inputRef.current.btnRight = false;
              }}
              onPointerCancel={() => {
                inputRef.current.btnRight = false;
              }}
            >
              {t('games.pinball.right')} ►
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
