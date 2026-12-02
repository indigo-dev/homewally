import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import {
  BALL_R,
  FIELD_H,
  FIELD_W,
  PADDLE_H,
  PADDLE_W,
  PADDLE_X,
  aiMove,
  clampPaddle,
  newDuel,
  step,
  winner,
  type Duel,
} from './logic/paddle';
import { PADDLE_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type PaddleTheme } from './store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { Result } from './shared';

type Mode = 'duo' | 'solo';
type Diff = 'easy' | 'medium' | 'hard';
const AI_SKILL: Record<Diff, number> = { easy: 0.45, medium: 0.72, hard: 0.96 };

interface PaddleVisual {
  field: string;
  line: string;
  score: string;
  ball: string;
  left: string;
  right: string;
  wallBurst: string;
}

const PADDLE_VISUALS: Record<PaddleTheme, PaddleVisual> = {
  midnight: {
    field: '#1e1b4b',
    line: 'rgba(255,255,255,.15)',
    score: 'rgba(255,255,255,.12)',
    ball: '#fff',
    left: '#fb923c',
    right: '#0ea5e9',
    wallBurst: 'rgba(255,255,255,0.7)',
  },
  court: {
    field: '#065f46',
    line: 'rgba(255,255,255,.32)',
    score: 'rgba(255,255,255,.16)',
    ball: '#bef264',
    left: '#f97316',
    right: '#38bdf8',
    wallBurst: 'rgba(236,253,245,0.7)',
  },
  ice: {
    field: '#dbeafe',
    line: 'rgba(239,68,68,.38)',
    score: 'rgba(15,23,42,.12)',
    ball: '#0f172a',
    left: '#ef4444',
    right: '#2563eb',
    wallBurst: 'rgba(59,130,246,0.55)',
  },
  retro: {
    field: '#09090b',
    line: 'rgba(34,197,94,.4)',
    score: 'rgba(34,197,94,.16)',
    ball: '#facc15',
    left: '#22c55e',
    right: '#ec4899',
    wallBurst: 'rgba(34,197,94,0.65)',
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
}

/** Paddle duel: two players (one side of the tablet each, multi-touch) or against the tablet. */
export function Paddle({ player }: { player: string }) {
  const [mode, setMode] = useState<Mode>('duo');
  const [diff, setDiff] = useState<Diff>('easy');
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready');
  const [won, setWon] = useState<'left' | 'right' | null>(null);
  const [record, setRecord] = useState(false);
  const [final, setFinal] = useState<[number, number]>([0, 0]);
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const duel = useRef<Duel>(newDuel());
  const fx = useRef<PaddleFx>({ leftGlow: 0, rightGlow: 0, bursts: [], trail: [] });
  const themes = useGamesThemes();
  const themeRef = useRef<PaddleVisual & { font: string }>({
    ...PADDLE_VISUALS[themes.paddle],
    font: 'system-ui, sans-serif',
  });
  const wins = useRecords().paddle?.[player] ?? 0;

  useEffect(() => {
    const c = canvas.current;
    const css = c ? getComputedStyle(c) : null;
    const pal = PADDLE_VISUALS[themes.paddle];
    themeRef.current = {
      ...pal,
      field: themes.paddle === 'midnight' ? css?.getPropertyValue('--field').trim() || pal.field : pal.field,
      line: themes.paddle === 'midnight' ? css?.getPropertyValue('--field-line').trim() || pal.line : pal.line,
      score: themes.paddle === 'midnight' ? css?.getPropertyValue('--field-score').trim() || pal.score : pal.score,
      ball: themes.paddle === 'midnight' ? css?.getPropertyValue('--ball').trim() || pal.ball : pal.ball,
      font: css?.fontFamily || 'system-ui, sans-serif',
    };
  }, [themes.paddle, size.width, size.height, phase, mode]);

  /** field → screen: uniform scale, centred */
  const geometry = () => {
    const s = Math.min(size.width / FIELD_W, size.height / FIELD_H);
    return { s, ox: (size.width - FIELD_W * s) / 2, oy: (size.height - FIELD_H * s) / 2 };
  };

  const draw = () => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(size.width * dpr)) {
      c.width = Math.round(size.width * dpr);
      c.height = Math.round(size.height * dpr);
    }
    const th = themeRef.current;
    const { s, ox, oy } = geometry();
    const d = duel.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    // field
    ctx.fillStyle = th.field;
    ctx.beginPath();
    ctx.roundRect(0, 0, FIELD_W, FIELD_H, 5);
    ctx.fill();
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
    // ball trail
    const trail = fx.current.trail;
    const ballColor = th.ball;
    for (let i = 0; i < trail.length; i++) {
      const frac = (i + 1) / (trail.length + 1);
      ctx.globalAlpha = frac * 0.25;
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
    // paddles (cheap layered alpha halo instead of shadowBlur so hits never spike frame time)
    const paddle = (x: number, y: number, color: string, glow: number) => {
      const extra = glow * 1.1;
      if (glow > 0.05) {
        ctx.globalAlpha = glow * 0.34;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(
          x - PADDLE_W / 2 - 1.5 - extra / 2,
          y - PADDLE_H / 2 - 1.5 - extra * 0.6,
          PADDLE_W + 3 + extra,
          PADDLE_H + 3 + extra * 1.2,
          (PADDLE_W + 3 + extra) / 2,
        );
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(
        x - PADDLE_W / 2 - extra / 2,
        y - PADDLE_H / 2 - extra * 0.6,
        PADDLE_W + extra,
        PADDLE_H + extra * 1.2,
        (PADDLE_W + extra) / 2,
      );
      ctx.fill();
      if (glow > 0.05) {
        ctx.globalAlpha = glow * 0.65;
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
  };

  // the game loop – only while playing and visible
  useEffect(() => {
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
        if (mode === 'solo') d = { ...d, right: aiMove(d, dt, AI_SKILL[diff]) };
        const r = step(d, dt);
        duel.current = r.duel;
        const curFx = fx.current;
        curFx.leftGlow = Math.max(0, curFx.leftGlow - dt * 4.5);
        curFx.rightGlow = Math.max(0, curFx.rightGlow - dt * 4.5);
        for (const b of curFx.bursts) b.age += dt;
        curFx.bursts = curFx.bursts.filter((b) => b.age < b.dur);
        if (!reduced && r.duel.wait === 0) {
          curFx.trail.push({ x: r.duel.ball.x, y: r.duel.ball.y });
          if (curFx.trail.length > 6) curFx.trail.shift();
        } else {
          curFx.trail.length = 0;
        }
        if (r.event === 'hit') {
          const hitLeft = r.duel.ball.vx > 0;
          if (hitLeft) curFx.leftGlow = 1;
          else curFx.rightGlow = 1;
          spawnBurst(r.duel.ball.x, r.duel.ball.y, hitLeft ? themeRef.current.left : themeRef.current.right, hitLeft ? 1 : -1);
          playSound('gameHit', { pitch: hitLeft ? 1 : 0.94 });
          haptic('hit');
        } else if (r.event === 'wall') {
          spawnBurst(r.duel.ball.x, r.duel.ball.y, themeRef.current.wallBurst, 0);
          playSound('gameWall');
          haptic('tap');
        } else if (r.event === 'pointLeft' || r.event === 'pointRight') {
          curFx.trail.length = 0;
          if (!winner(r.duel)) {
            playSound('gameMatch');
            haptic('score');
          }
        }
        const w = winner(r.duel);
        if (w) {
          haptic('combo');
          setWon(w);
          setFinal(r.duel.score);
          setPhase('over');
          setRecord(mode === 'solo' && w === 'left' ? submitResult('paddle', player, wins + 1, false) : false);
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() reads the latest refs; restarting the loop on every render is not wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode, diff, themes.paddle, size.width, size.height]);

  // fingers: the left half moves the left paddle, the right half the right one (solo: everything moves left)
  const onPointer = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown' && phase !== 'play') return;
    const r = e.currentTarget.getBoundingClientRect();
    const { s, oy } = geometry();
    const y = clampPaddle((e.clientY - r.top - oy) / s);
    const right = mode === 'duo' && e.clientX - r.left > r.width / 2;
    duel.current = right ? { ...duel.current, right: y } : { ...duel.current, left: y };
    if (phase !== 'play') draw();
  };

  const start = (m = mode) => {
    setMode(m);
    duel.current = newDuel();
    setWon(null);
    setRecord(false);
    setPhase('play');
  };

  const text =
    won === null
      ? ''
      : mode === 'duo'
        ? won === 'left'
          ? t('games.paddle.leftWins')
          : t('games.paddle.rightWins')
        : won === 'left'
          ? t('games.paddle.youWin')
          : t('games.paddle.tabletWins');

  return (
    <div className="game paddle" data-board-theme={themes.paddle}>
      <div className="game-bar">
        <div className="segmented small" role="tablist">
          {(['duo', 'solo'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? 'active' : ''}
              onClick={() => (setMode(m), setPhase('ready'))}
            >
              {t(`games.paddle.${m}`)}
            </button>
          ))}
        </div>
        {mode === 'solo' && (
          <div className="segmented small" role="tablist" aria-label={t('games.difficulty')}>
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                role="tab"
                aria-selected={diff === d}
                className={diff === d ? 'active' : ''}
                onClick={() => (setDiff(d), (duel.current = newDuel()), setPhase('ready'))}
              >
                {t(`games.mines.${d}`)}
              </button>
            ))}
          </div>
        )}
        <select
          className="game-theme-select"
          aria-label={t('games.theme')}
          value={themes.paddle}
          onChange={(e) => updateGamesThemes({ paddle: e.target.value as PaddleTheme })}
        >
          {PADDLE_THEMES.map((id) => (
            <option key={id} value={id}>
              {t(`games.paddle.themes.${id}`)}
            </option>
          ))}
        </select>
        <span className="game-spacer" />
        {mode === 'solo' && <span className="game-stat muted">{t('games.paddle.wins', { n: wins })}</span>}
      </div>
      <div
        className="game-stage paddle-stage"
        ref={wrapRef}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onClick={() => phase === 'ready' && start()}
      >
        <canvas
          ref={canvas}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.paddle.name')}
        />
        {phase === 'ready' && (
          <div className="paddle-start">
            <span>{t('games.paddle.tap')}</span>
            <small>{mode === 'duo' ? t('games.paddle.hint') : t('games.paddle.hintSolo')}</small>
          </div>
        )}
        {phase === 'over' && (
          <Result
            won={mode === 'duo' || won === 'left'}
            title={text}
            text={`${final[0]} : ${final[1]}`}
            record={record}
            onAgain={() => start()}
          />
        )}
      </div>
    </div>
  );
}
