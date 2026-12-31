import { litColor, useDuelColors, useDuelNames, useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import {
  BALL_R,
  FIELD_H,
  FIELD_W,
  PADDLE_DIFF_SPEC,
  PADDLE_H,
  PADDLE_W,
  PADDLE_X,
  WIN_SCORE,
  aiMove,
  clampPaddle,
  newDuel,
  rallyHeat,
  step,
  winner,
  type Duel,
  type PaddleDiff,
} from './logic/paddle';
import { PADDLE_THEMES, submitWin, updateGamesThemes, useGamesThemes, useRecords, type PaddleTheme } from './store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { GameStart, GameThemePicker, Result } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const PADDLE_THEME_SWATCHES: Record<PaddleTheme, [string, string]> = {
  midnight: ['#090d1f', '#22d3ee'],
  court: ['#065f46', '#bef264'],
  ice: ['#dbeafe', '#ef4444'],
  retro: ['#07090c', '#22c55e'],
};

type Mode = 'duo' | 'solo';
type Diff = PaddleDiff;

interface PaddleVisual {
  field: string;
  line: string;
  score: string;
  ball: string;
  left: string;
  right: string;
  wallBurst: string;
  material: 'neon' | 'court' | 'ice' | 'retro';
}

const PADDLE_VISUALS: Record<PaddleTheme, PaddleVisual> = {
  midnight: {
    field: '#090d1f',
    line: 'rgba(56,189,248,.24)',
    score: 'rgba(148,163,184,.12)',
    ball: '#f8fafc',
    left: '#fb923c',
    right: '#22d3ee',
    wallBurst: 'rgba(34,211,238,0.75)',
    material: 'neon',
  },
  court: {
    field: '#065f46',
    line: 'rgba(255,255,255,.32)',
    score: 'rgba(255,255,255,.16)',
    ball: '#bef264',
    left: '#f97316',
    right: '#38bdf8',
    wallBurst: 'rgba(236,253,245,0.7)',
    material: 'court',
  },
  ice: {
    field: '#dbeafe',
    line: 'rgba(239,68,68,.38)',
    score: 'rgba(15,23,42,.12)',
    ball: '#0f172a',
    left: '#ef4444',
    right: '#2563eb',
    wallBurst: 'rgba(59,130,246,0.55)',
    material: 'ice',
  },
  retro: {
    field: '#07090c',
    line: 'rgba(34,197,94,.42)',
    score: 'rgba(34,197,94,.16)',
    ball: '#facc15',
    left: '#22c55e',
    right: '#ec4899',
    wallBurst: 'rgba(34,197,94,0.7)',
    material: 'retro',
  },
};

interface Burst {
  x: number;
  y: number;
  color: string;
  age: number;
  dur: number;
  sparks: { vx: number; vy: number }[];
}

interface PaddleFx {
  leftGlow: number;
  rightGlow: number;
  bursts: Burst[];
  trail: { x: number; y: number }[];
  /** where the paddles were a frame ago, to know how fast they swipe */
  before: [number, number];
  /** the number of a long rally pops up in the middle */
  shout: number;
}

const freshFx = (): PaddleFx => ({ leftGlow: 0, rightGlow: 0, bursts: [], trail: [], before: [FIELD_H / 2, FIELD_H / 2], shout: 0 });
const HOT = [
  [251, 146, 60],
  [239, 68, 68],
] as const;

/** Paddle duel: two players (one side of the tablet each, multi-touch) or against the tablet. */
export function Paddle({ player, initialBoard }: { player: string; initialBoard?: string }) {
  const [mode, setMode] = useState<Mode>(initialBoard && initialBoard !== 'duo' ? 'solo' : 'duo');
  const [diff, setDiff] = useState<Diff>('easy');
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [won, setWon] = useState<'left' | 'right' | null>(null);
  const [record, setRecord] = useState(false);
  const [final, setFinal] = useState<[number, number]>([0, 0]);
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const duel = useRef<Duel>(newDuel());
  const fx = useRef<PaddleFx>(freshFx());
  const stageRectRef = useRef<DOMRect | null>(null);
  const themes = useGamesThemes();
  const themeRef = useRef<PaddleVisual & { font: string }>({
    ...PADDLE_VISUALS[themes.paddle],
    font: 'system-ui, sans-serif',
  });
  const wins = useRecords().paddle?.[player] ?? 0;

  const paused = useRound(phase !== 'ready', phase === 'over');
  const names = useDuelNames();
  const [leftColor, rightColor] = useDuelColors(mode === 'solo');
  const [longest, setLongest] = useState(0);
  // every point is a part of the next win, so the own face moves during the round, not only at its end
  const [points, setPoints] = useState(0);
  useLiveScore(
    phase !== 'ready' && mode === 'solo' ? 'paddle' : null,
    wins + (phase === 'play' ? points / PADDLE_DIFF_SPEC[diff].winScore : 0),
  );
  useEffect(() => {
    const c = canvas.current;
    const css = c ? getComputedStyle(c) : null;
    const pal = PADDLE_VISUALS[themes.paddle];
    themeRef.current = {
      ...pal,
      left: leftColor ? litColor(leftColor, pal.field) : pal.left,
      right: rightColor ? litColor(rightColor, pal.field) : pal.right,
      field: themes.paddle === 'midnight' ? css?.getPropertyValue('--field').trim() || pal.field : pal.field,
      line: themes.paddle === 'midnight' ? css?.getPropertyValue('--field-line').trim() || pal.line : pal.line,
      score: themes.paddle === 'midnight' ? css?.getPropertyValue('--field-score').trim() || pal.score : pal.score,
      ball: themes.paddle === 'midnight' ? css?.getPropertyValue('--ball').trim() || pal.ball : pal.ball,
      font: css?.fontFamily || 'system-ui, sans-serif',
    };
  }, [themes.paddle, size.width, size.height, phase, mode, leftColor, rightColor]);

  useEffect(() => {
    const element = canvas.current;
    return () => releaseCanvas(element);
  }, []);

  /** field → screen: uniform scale, centred */
  const geometry = () => {
    const s = Math.min(size.width / FIELD_W, size.height / FIELD_H);
    return { s, ox: (size.width - FIELD_W * s) / 2, oy: (size.height - FIELD_H * s) / 2 };
  };

  const draw = () => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const { dpr, cw, ch } = canvasScale(size.width, size.height);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    const th = themeRef.current;
    const { s, ox, oy } = geometry();
    const d = duel.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    // field with theme-specific material surface
    ctx.fillStyle = th.field;
    ctx.beginPath();
    ctx.roundRect(0, 0, FIELD_W, FIELD_H, 5);
    ctx.fill();

    if (th.material === 'neon') {
      // Cyber grid + outer neon border halo
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 0.35;
      for (let gx = 10; gx < FIELD_W; gx += 10) {
        ctx.beginPath();
        ctx.moveTo(gx, 2);
        ctx.lineTo(gx, FIELD_H - 2);
        ctx.stroke();
      }
      for (let gy = 10; gy < FIELD_H; gy += 10) {
        ctx.beginPath();
        ctx.moveTo(2, gy);
        ctx.lineTo(FIELD_W - 2, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(0.6, 0.6, FIELD_W - 1.2, FIELD_H - 1.2, 5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
      ctx.lineWidth = 0.45;
      ctx.stroke();
    } else if (th.material === 'ice') {
      // Frosted specular ice sheen + hockey blue/red zones & center faceoff circle
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, FIELD_W, FIELD_H, 5);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      for (let sx = -10; sx < FIELD_W + 30; sx += 26) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 10, 0);
        ctx.lineTo(sx - 18, FIELD_H);
        ctx.lineTo(sx - 28, FIELD_H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(FIELD_W * 0.32, 1);
      ctx.lineTo(FIELD_W * 0.32, FIELD_H - 1);
      ctx.moveTo(FIELD_W * 0.68, 1);
      ctx.lineTo(FIELD_W * 0.68, FIELD_H - 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(FIELD_W / 2, FIELD_H / 2, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (th.material === 'retro') {
      // Dark phosphor CRT scanlines & frame
      ctx.fillStyle = 'rgba(34, 197, 94, 0.045)';
      for (let sy = 3; sy < FIELD_H - 2; sy += 3) {
        ctx.fillRect(2, sy, FIELD_W - 4, 1);
      }
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.roundRect(1, 1, FIELD_W - 2, FIELD_H - 2, 4);
      ctx.stroke();
    } else if (th.material === 'court') {
      // Tennis court sidelines & service box markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 0.55;
      ctx.strokeRect(4, 6, FIELD_W - 8, FIELD_H - 12);
      ctx.strokeRect(22, 6, FIELD_W - 44, FIELD_H - 12);
      ctx.beginPath();
      ctx.moveTo(22, FIELD_H / 2);
      ctx.lineTo(FIELD_W - 22, FIELD_H / 2);
      ctx.stroke();
    }

    ctx.strokeStyle = th.line;
    ctx.lineWidth = 0.6;
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.moveTo(FIELD_W / 2, 3);
    ctx.lineTo(FIELD_W / 2, FIELD_H - 3);
    ctx.stroke();
    ctx.setLineDash([]);
    // score, large and faint in the background
    ctx.fillStyle = th.score;
    ctx.font = `800 26px ${th.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(d.score[0]), FIELD_W / 4, FIELD_H / 2);
    ctx.fillText(String(d.score[1]), (FIELD_W * 3) / 4, FIELD_H / 2);
    // a long rally warms up the whole field from its edges
    const heat = rallyHeat(d.rally);
    if (heat > 0) {
      const glow = ctx.createRadialGradient(FIELD_W / 2, FIELD_H / 2, 30, FIELD_W / 2, FIELD_H / 2, 95);
      glow.addColorStop(0, 'rgba(249, 115, 22, 0)');
      glow.addColorStop(1, `rgba(249, 115, 22, ${heat * 0.42})`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.roundRect(0, 0, FIELD_W, FIELD_H, 5);
      ctx.fill();
    }
    if ((d.rally ?? 0) >= 5) {
      const pop = 1 + fx.current.shout * 0.35;
      ctx.globalAlpha = 0.5 + heat * 0.4;
      ctx.fillStyle = th.material === 'ice' ? '#c2410c' : '#fdba74';
      ctx.font = `900 ${11 * pop}px ${th.font}`;
      ctx.fillText(String(d.rally), FIELD_W / 2, 12);
      ctx.globalAlpha = 1;
    }
    // ball trail: with heat it turns into a tail of fire
    const trail = fx.current.trail;
    const hot = HOT[heat > 0.6 ? 1 : 0];
    const ballColor = heat > 0.05 ? `rgb(${hot.join(',')})` : th.ball;
    for (let i = 0; i < trail.length; i++) {
      const frac = (i + 1) / (trail.length + 1);
      ctx.globalAlpha = frac * (0.25 + heat * 0.45);
      ctx.fillStyle = ballColor;
      ctx.beginPath();
      ctx.arc(trail[i].x, trail[i].y, BALL_R * (0.45 + frac * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // impact bursts (paddle & wall hits)
    for (const b of fx.current.bursts) {
      const p = b.age / b.dur;
      const alpha = Math.max(0, 1 - p);
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = Math.max(0.35, 1.1 * (1 - p));
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R + p * 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = b.color;
      for (const sp of b.sparks) {
        ctx.beginPath();
        ctx.arc(b.x + sp.vx * p, b.y + sp.vy * p, Math.max(0.3, 0.85 * (1 - p)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // paddles (translucent glowing glass for neon/retro, solid + frosted sheen for ice/court)
    const isGlowMat = th.material === 'neon' || th.material === 'retro';
    const paddle = (x: number, y: number, color: string, glow: number) => {
      const extra = glow * 1.1;
      const rx = x - PADDLE_W / 2 - extra / 2;
      const ry = y - PADDLE_H / 2 - extra * 0.6;
      const rw = PADDLE_W + extra;
      const rh = PADDLE_H + extra * 1.2;
      if (isGlowMat || glow > 0.05) {
        ctx.globalAlpha = isGlowMat ? 0.24 + glow * 0.25 : glow * 0.34;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(rx - 1.5, ry - 1.5, rw + 3, rh + 3, (rw + 3) / 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (isGlowMat) {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, rw / 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, rw / 2);
        ctx.fill();
        // a person's colour may be close to the field: a fine edge keeps the paddle visible
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 0.4;
        ctx.stroke();
      }
      if (glow > 0.05 || isGlowMat) {
        ctx.globalAlpha = glow > 0.05 ? glow * 0.65 : 0.45;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(x - PADDLE_W / 4, y - PADDLE_H / 2 + 1, PADDLE_W / 2, PADDLE_H - 2, PADDLE_W / 4);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };
    paddle(PADDLE_X, d.left, th.left, fx.current.leftGlow);
    paddle(FIELD_W - PADDLE_X, d.right, th.right, fx.current.rightGlow);
    // ball (subtle translucent outer halo, no expensive shadowBlur)
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = ballColor;
    ctx.beginPath();
    ctx.arc(d.ball.x, d.ball.y, BALL_R * 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ballColor;
    ctx.beginPath();
    ctx.arc(d.ball.x, d.ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    if (heat > 0.05) {
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(d.ball.x, d.ball.y, BALL_R * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    // spin shows as two small arcs turning around the ball
    const spin = d.ball.spin ?? 0;
    if (Math.abs(spin) > 0.2) {
      const turn = (performance.now() / 1000) * spin * 9;
      ctx.strokeStyle = ballColor;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 0.55;
      for (const at of [0, Math.PI]) {
        ctx.beginPath();
        ctx.arc(d.ball.x, d.ball.y, BALL_R * 1.75, turn + at, turn + at + 1.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  };

  // the game loop – only while playing and visible
  useEffect(() => {
    if (paused) {
      return;
    }
    if (phase !== 'play') {
      draw();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    const spawnBurst = (x: number, y: number, color: string, dirX: number) => {
      if (reduced) return;
      const sparks = Array.from({ length: 6 }, (_, idx) => {
        const spread = ((idx - 2.5) / 2.5) * 0.95;
        const speed = 7 + (idx % 2) * 4;
        return { vx: Math.cos(spread) * dirX * speed, vy: Math.sin(spread) * speed };
      });
      fx.current.bursts.push({ x, y, color, age: 0, dur: 0.28, sparks });
    };
    const tick = (time: number) => {
      const dt = Math.min(0.033, Math.max(0, (time - last) / 1000));
      last = time;
      if (document.visibilityState === 'visible') {
        let d = duel.current;
        const spec = PADDLE_DIFF_SPEC[diff];
        const targetScore = mode === 'solo' ? spec.winScore : WIN_SCORE;
        const startSpeed = mode === 'solo' ? spec.startSpeed : undefined;
        if (mode === 'solo') d = { ...d, right: aiMove(d, dt, spec.aiSkill) };
        const curFx = fx.current;
        if (dt > 0) {
          // smoothed over a few frames: a finger reports in jumps
          const swing = d.swing ?? [0, 0];
          const now: [number, number] = [d.left, d.right];
          const next = now.map((y, i) => swing[i] * 0.7 + ((y - curFx.before[i]) / dt) * 0.3) as [number, number];
          if (mode === 'solo') next[1] = 0;
          curFx.before = now;
          d = { ...d, swing: next };
        }
        const r = step(d, dt, Math.random, startSpeed);
        duel.current = r.duel;
        curFx.shout = Math.max(0, curFx.shout - dt * 4);
        curFx.leftGlow = Math.max(0, curFx.leftGlow - dt * 4.5);
        curFx.rightGlow = Math.max(0, curFx.rightGlow - dt * 4.5);
        for (const b of curFx.bursts) b.age += dt;
        curFx.bursts = curFx.bursts.filter((b) => b.age < b.dur);
        if (!reduced && r.duel.wait === 0) {
          curFx.trail.push({ x: r.duel.ball.x, y: r.duel.ball.y });
          if (curFx.trail.length > 6 + rallyHeat(r.duel.rally) * 10) curFx.trail.shift();
        } else {
          curFx.trail.length = 0;
        }
        if (r.event === 'hit') {
          const hitLeft = r.duel.ball.vx > 0;
          if (hitLeft) curFx.leftGlow = 1;
          else curFx.rightGlow = 1;
          spawnBurst(r.duel.ball.x, r.duel.ball.y, hitLeft ? themeRef.current.left : themeRef.current.right, hitLeft ? 1 : -1);
          const rally = r.duel.rally ?? 0;
          curFx.shout = 1;
          setLongest((n) => Math.max(n, rally));
          // the longer it goes on, the higher it sounds
          playSound(r.duel.ball.spin ? 'gameSplit' : 'gameHit', { pitch: (hitLeft ? 1 : 0.94) + rallyHeat(rally) * 0.45 });
          haptic('hit');
        } else if (r.event === 'wall') {
          spawnBurst(r.duel.ball.x, r.duel.ball.y, themeRef.current.wallBurst, 0);
          playSound('gameWall');
          haptic('tap');
        } else if (r.event === 'pointLeft' || r.event === 'pointRight') {
          curFx.trail.length = 0;
          setPoints(r.duel.score[0]);
          if (!winner(r.duel, targetScore)) {
            playSound('gameMatch');
            haptic('score');
          }
        }
        const w = winner(r.duel, targetScore);
        if (w) {
          haptic('combo');
          setWon(w);
          setFinal(r.duel.score);
          setPhase('over');
          setRecord(mode === 'solo' && w === 'left' ? submitWin('paddle', player) : false);
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() reads the latest refs; restarting the loop on every render is not wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, phase, mode, diff, player, wins, themes.paddle, size.width, size.height]);

  // fingers: the left half moves the left paddle, the right half the right one (solo: everything moves left)
  const onPointer = (e: RPointerEvent<HTMLDivElement>) => {
    if (phase !== 'play') return;
    if (e.type === 'pointerdown' || !stageRectRef.current) {
      stageRectRef.current = e.currentTarget.getBoundingClientRect();
    }
    const r = stageRectRef.current;
    const { s, oy } = geometry();
    const y = clampPaddle((e.clientY - r.top - oy) / s);
    const right = mode === 'duo' && e.clientX - r.left > r.width / 2;
    duel.current = right ? { ...duel.current, right: y } : { ...duel.current, left: y };
  };

  useEffect(() => {
    if (paused || phase !== 'play') return;
    const move = (e: KeyboardEvent) => {
      const right = mode === 'duo' && e.key.startsWith('Arrow');
      const side = right ? 'right' : 'left';
      const delta = e.key === 'ArrowUp' || e.code === 'KeyW' ? -6 : e.key === 'ArrowDown' || e.code === 'KeyS' ? 6 : 0;
      if (!delta) return;
      e.preventDefault();
      duel.current = { ...duel.current, [side]: clampPaddle(duel.current[side] + delta) };
    };
    window.addEventListener('keydown', move);
    return () => window.removeEventListener('keydown', move);
  }, [paused, phase, mode]);
  const resetToSetup = () => {
    playSound('gameSelect');
    haptic('tap');
    duel.current = newDuel();
    fx.current = freshFx();
    stageRectRef.current = null;
    setWon(null);
    setRecord(false);
    setPhase('ready');
  };

  const start = (m = mode, d: Diff = diff) => {
    setMode(m);
    setDiff(d);
    duel.current = newDuel(Math.random, m === 'solo' ? PADDLE_DIFF_SPEC[d].startSpeed : undefined);
    fx.current = freshFx();
    stageRectRef.current = null;
    setWon(null);
    setRecord(false);
    setPoints(0);
    setLongest(0);
    setPhase('play');
  };

  const text = won === null ? '' : mode === 'duo' ? undefined : won === 'left' ? t('games.paddle.youWin') : t('games.paddle.tabletWins');

  return (
    <div className={`game paddle ${phase !== 'ready' ? 'is-playing' : 'is-start'}`} data-board-theme={themes.paddle}>
      {phase !== 'ready' && (
        <div className="game-bar">
          {mode === 'solo' ? (
            <span className="game-stat muted">{t('games.paddle.wins', { n: wins })}</span>
          ) : (
            <span className="game-stat">{t('games.duel.versus', { a: names[0], b: names[1] })}</span>
          )}
          <span className="game-spacer" />
          <RoundButton />
        </div>
      )}
      <div className="game-stage paddle-stage" ref={wrapRef} onPointerDown={onPointer} onPointerMove={onPointer}>
        <canvas
          ref={canvas}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.paddle.name')}
        />
        {phase === 'ready' && (
          <GameStart
            gameId="paddle"
            player={player}
            recordKey={mode === 'solo' ? 'paddle' : null}
            hint={mode === 'duo' ? t('games.paddle.hint') : t('games.paddle.hintSolo')}
            onStart={() => start()}
            theme={
              <GameThemePicker
                value={themes.paddle}
                onChange={(paddle) => updateGamesThemes({ paddle })}
                options={PADDLE_THEMES.map((id) => ({ id, label: t(`games.paddle.themes.${id}`), colors: PADDLE_THEME_SWATCHES[id] }))}
              />
            }
            settings={
              <>
                <div className="game-start-row">
                  <span>{t('games.start.mode')}</span>
                  <OptionGroup<'duo' | 'solo'>
                    label={t('games.start.mode')}
                    value={mode}
                    onChange={(m) => (setMode(m), (duel.current = newDuel()))}
                    options={(['duo', 'solo'] as const).map((m) => ({ value: m, label: t(`games.paddle.${m}`) }))}
                  />
                </div>
                {mode === 'solo' && (
                  <div className="game-start-row">
                    <span>{t('games.difficulty')}</span>
                    <OptionGroup<'easy' | 'medium' | 'hard'>
                      label={t('games.difficulty')}
                      value={diff}
                      onChange={(d) => (setDiff(d), (duel.current = newDuel()))}
                      options={(['easy', 'medium', 'hard'] as const).map((d) => ({ value: d, label: t(`games.mines.${d}`) }))}
                    />
                  </div>
                )}
              </>
            }
          />
        )}
        {phase === 'over' && (
          <Result
            won={mode === 'duo' || won === 'left'}
            title={text}
            duel={mode === 'duo' ? (won ?? 'draw') : undefined}
            text={`${final[0]} : ${final[1]}`}
            stats={[
              { label: t('games.stats.result'), value: `${final[0]} : ${final[1]}`, highlight: true },
              {
                label: t('games.stats.difficulty'),
                value: mode === 'duo' ? t('games.paddle.duo') : t(`games.mines.${diff}`),
              },
              { label: t('games.paddle.rally'), value: String(longest) },
              ...(mode === 'solo' ? [{ label: t('games.stats.wins'), value: String(wins) }] : []),
            ]}
            record={record}
            nextLabel={
              mode === 'solo' && won === 'left' && diff !== 'hard'
                ? `${t('games.nextStage')}: ${t(`games.mines.${diff === 'easy' ? 'medium' : 'hard'}`)}`
                : undefined
            }
            onNext={
              mode === 'solo' && won === 'left' && diff !== 'hard'
                ? () => {
                    const nextDiff: Diff = diff === 'easy' ? 'medium' : 'hard';
                    start('solo', nextDiff);
                  }
                : undefined
            }
            onAgain={resetToSetup}
          />
        )}
      </div>
    </div>
  );
}
