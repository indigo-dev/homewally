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
  clampBrickPaddle,
  launchBall,
  newBrickGame,
  stepBricks,
  type BrickGame,
  type PowerUpKind,
} from './logic/bricks';
import { submitResult, useRecords } from './store';
import { Result } from './shared';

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

const POWERUP_META: Record<PowerUpKind, { color: string; badge: string }> = {
  pierce: { color: '#f97316', badge: '🔥' },
  multi: { color: '#0ea5e9', badge: '✦×3' },
  shield: { color: '#10b981', badge: '🛡' },
  wide: { color: '#a855f7', badge: '↔' },
};

/** Brick Breaker (Arkanoid style): steer the bottom paddle, clear brick patterns, catch power-ups. */
export function BrickBreaker({ player }: { player: string }) {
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
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<{ sparks: Spark[]; rings: Ring[]; paddleGlow: number; banner: { text: string; age: number } | null }>({
    sparks: [],
    rings: [],
    paddleGlow: 0,
    banner: null,
  });
  const records = useRecords();
  const best = records.bricks?.[player];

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
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(size.width * dpr);
    const ch = Math.round(size.height * dpr);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }

    const css = getComputedStyle(c);
    const { s, ox, oy } = geometry();
    const g = gameRef.current;
    const fx = fxRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    // Arena background
    ctx.fillStyle = css.getPropertyValue('--field').trim() || '#13162b';
    ctx.beginPath();
    ctx.roundRect(0, 0, BRICK_FIELD_W, BRICK_FIELD_H, 5);
    ctx.fill();

    // Subtle grid backdrop
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 0.4;
    for (let x = 20; x < BRICK_FIELD_W; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BRICK_FIELD_H);
      ctx.stroke();
    }

    // Bricks
    for (const br of g.bricks) {
      ctx.fillStyle = br.color;
      ctx.beginPath();
      ctx.roundRect(br.x, br.y, br.w, br.h, 1.2);
      ctx.fill();

      // Top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(br.x + 0.8, br.y + 0.5, br.w - 1.6, 0.9);

      // Armor border / crack on multi-hit bricks
      if (br.maxHp > 1) {
        ctx.strokeStyle = br.hp === 1 ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.roundRect(br.x + 0.3, br.y + 0.3, br.w - 0.6, br.h - 0.6, 1);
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
      ctx.font = `800 2.5px ${css.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.badge, d.x, d.y + 0.15);
    }

    // Bottom safety shield
    if (g.shieldTimer > 0) {
      const blink = g.shieldTimer > 2 || Math.floor(g.shieldTimer * 6) % 2 === 0;
      if (blink) {
        ctx.strokeStyle = '#10b981';
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 5;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(2, BRICK_FIELD_H - 1.5);
        ctx.lineTo(BRICK_FIELD_W - 2, BRICK_FIELD_H - 1.5);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }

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

    // Paddle
    const pColor = g.wideTimer > 0 ? '#a855f7' : '#38bdf8';
    ctx.fillStyle = pColor;
    ctx.shadowColor = fx.paddleGlow > 0.1 ? '#ffffff' : pColor;
    ctx.shadowBlur = 5 + fx.paddleGlow * 8;
    ctx.beginPath();
    ctx.roundRect(g.paddleX - g.paddleW / 2, PADDLE_Y - PADDLE_H / 2, g.paddleW, PADDLE_H, PADDLE_H / 2);
    ctx.fill();
    if (fx.paddleGlow > 0.05) {
      ctx.globalAlpha = fx.paddleGlow * 0.65;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(g.paddleX - g.paddleW / 2 + 1, PADDLE_Y - PADDLE_H / 2 + 0.5, g.paddleW - 2, PADDLE_H - 1, 1);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.shadowBlur = 0;

    // Balls
    const piercing = g.pierceTimer > 0;
    for (const b of g.balls) {
      ctx.fillStyle = piercing ? '#fb923c' : '#ffffff';
      ctx.shadowColor = piercing ? '#f97316' : '#ffffff';
      ctx.shadowBlur = piercing ? 8 : 4;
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
    ctx.shadowBlur = 0;

    // Level clear banner on canvas
    if (fx.banner) {
      const alpha = Math.min(1, 1.4 - fx.banner.age);
      if (alpha > 0) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(15,23,42,0.76)';
        ctx.beginPath();
        ctx.roundRect(BRICK_FIELD_W / 2 - 28, BRICK_FIELD_H / 2 - 9, 56, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = `800 6px ${css.fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fx.banner.text, BRICK_FIELD_W / 2, BRICK_FIELD_H / 2 - 1);
        ctx.globalAlpha = 1;
      }
    }
  };

  // Main 60fps simulation loop
  useEffect(() => {
    if (hud.over) {
      draw();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();

    const addSparks = (x: number, y: number, color: string, count = 6) => {
      if (reduced) return;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.3;
        const speed = 12 + (i % 3) * 8;
        fxRef.current.sparks.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, color, age: 0, dur: 0.3 });
      }
    };

    const tick = (time: number) => {
      const dt = Math.min(0.035, (time - last) / 1000);
      last = time;
      if (document.visibilityState === 'visible') {
        const fx = fxRef.current;
        fx.paddleGlow = Math.max(0, fx.paddleGlow - dt * 4.5);
        for (const sp of fx.sparks) {
          sp.age += dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
        }
        fx.sparks = fx.sparks.filter((s) => s.age < s.dur);
        for (const r of fx.rings) r.age += dt;
        fx.rings = fx.rings.filter((r) => r.age < r.dur);
        if (fx.banner) {
          fx.banner.age += dt;
          if (fx.banner.age > 1.4) fx.banner = null;
        }

        const res = stepBricks(gameRef.current, dt);
        gameRef.current = res.game;

        let gameOver = false;
        let record = false;
        for (const ev of res.events) {
          if (ev.type === 'paddle') {
            fx.paddleGlow = 1;
            if (!reduced && ev.x !== undefined && ev.y !== undefined)
              fx.rings.push({ x: ev.x, y: ev.y, color: '#38bdf8', age: 0, dur: 0.25 });
            playSound('gameHit');
            haptic('hit');
          } else if (ev.type === 'wall') {
            playSound('gameWall');
            haptic('tap');
          } else if (ev.type === 'shield') {
            if (!reduced && ev.x !== undefined && ev.y !== undefined)
              fx.rings.push({ x: ev.x, y: ev.y, color: '#10b981', age: 0, dur: 0.28 });
            playSound('gameWall', { pitch: 1.25 });
            haptic('hit');
          } else if (ev.type === 'brickHit') {
            playSound('gameSelect');
            haptic('tap');
          } else if (ev.type === 'brickBreak') {
            if (ev.x !== undefined && ev.y !== undefined) addSparks(ev.x, ev.y, ev.color ?? '#fff');
            playSound('gameMatch');
            haptic('tap');
          } else if (ev.type === 'powerup') {
            if (!reduced && ev.x !== undefined && ev.y !== undefined && ev.kind) {
              fx.rings.push({ x: ev.x, y: ev.y, color: POWERUP_META[ev.kind].color, age: 0, dur: 0.35 });
            }
            playSound('gameCombo');
            haptic('match');
          } else if (ev.type === 'lifeLost') {
            playSound('gameError');
            haptic('error');
          } else if (ev.type === 'levelClear') {
            fx.banner = { text: t('games.bricks.level', { n: res.game.level }), age: 0 };
            playSound('gameWin');
            haptic('combo');
          } else if (ev.type === 'gameOver') {
            haptic('error');
            record = res.game.score > 0 && submitResult('bricks', player, res.game.score, false);
            gameOver = true;
          }
        }
        syncHud(res.game, gameOver, record);
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() reads refs directly so the animation loop never restarts on HUD updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud.over, size.width, size.height, player]);

  const movePaddle = (clientX: number, rect: DOMRect) => {
    const { s, ox } = geometry();
    if (s <= 0) return;
    const x = clampBrickPaddle((clientX - rect.left - ox) / s, gameRef.current.paddleW);
    gameRef.current = { ...gameRef.current, paddleX: x };
  };

  const launch = () => {
    const g = gameRef.current;
    if (g.launched || g.lives <= 0) return;
    gameRef.current = { ...g, launched: true, balls: [launchBall(g.paddleX, g.level)] };
    playSound('gameSelect', { pitch: 1.15 });
    haptic('tap');
    syncHud(gameRef.current);
  };

  const onPointer = (e: RPointerEvent<HTMLDivElement>) => {
    if (hud.over) return;
    movePaddle(e.clientX, e.currentTarget.getBoundingClientRect());
    if (e.type === 'pointerup' && !gameRef.current.launched) launch();
  };

  const restart = () => {
    fxRef.current = { sparks: [], rings: [], paddleGlow: 0, banner: null };
    gameRef.current = newBrickGame();
    syncHud(gameRef.current, false, false);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className="game bricks">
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
        <button className="btn" onClick={restart}>
          {t('games.newGame')}
        </button>
      </div>
      <div className="game-stage paddle-stage" ref={wrapRef} onPointerDown={onPointer} onPointerMove={onPointer} onPointerUp={onPointer}>
        <canvas
          ref={canvasRef}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.bricks.name')}
        />
        {!hud.launched && !hud.over && (
          <div className="paddle-start">
            <span>{t('games.paddle.tap')}</span>
            <small>{t('games.bricks.hint')}</small>
          </div>
        )}
        {hud.over && (
          <Result
            won={hud.record}
            title={hud.record ? t('games.newBest') : t('games.bricks.over')}
            text={t('games.gems.score', { n: hud.score })}
            record={hud.record}
            onAgain={restart}
          />
        )}
      </div>
    </div>
  );
}
