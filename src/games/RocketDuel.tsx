import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  GRAVITY,
  MAX_PULL,
  ROCKET_H,
  ROCKET_W,
  START_HP,
  aiAimRocket,
  groundYAt,
  newRocketMatch,
  playerPos,
  pullToVelocity,
  rocketStageSpec,
  rocketWinner,
  stepRocket,
  type RocketMatch,
  type Turn,
} from './logic/rockets';
import { ROCKET_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type RocketTheme } from './store';
import { Result } from './shared';

type Mode = 'duo' | 'solo';

const BATTLEGROUND_THEMES: Record<
  RocketTheme,
  {
    sky: [string, string, string];
    earth: [string, string];
    ridge: string;
    stars: boolean;
    sun?: { x: number; y: number; r: number; color: string };
    grid?: boolean;
  }
> = {
  night: { sky: ['#0f172a', '#1e293b', '#334155'], earth: ['#334155', '#0f172a'], ridge: '#34d399', stars: true },
  desert: {
    sky: ['#7c2d12', '#ea580c', '#fed7aa'],
    earth: ['#b45309', '#451a03'],
    ridge: '#fbbf24',
    stars: false,
    sun: { x: 122, y: 22, r: 10, color: 'rgba(254, 240, 138, 0.85)' },
  },
  arctic: {
    sky: ['#0c4a6e', '#0284c7', '#bae6fd'],
    earth: ['#cbd5e1', '#475569'],
    ridge: '#f8fafc',
    stars: true,
  },
  cyber: {
    sky: ['#090d16', '#1e1b4b', '#3b0764'],
    earth: ['#1e1b4b', '#090d16'],
    ridge: '#e879f9',
    stars: false,
    grid: true,
  },
};

interface Explosion {
  x: number;
  y: number;
  age: number;
  dur: number;
  hit: Turn | null;
  sparks: { vx: number; vy: number; color: string }[];
}

interface Puff {
  x: number;
  y: number;
  age: number;
  r: number;
}

const STARS = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 37 + 11) % 154) + 3,
  y: ((i * 23 + 7) % 42) + 4,
  r: i % 3 === 0 ? 0.55 : 0.35,
  a: 0.25 + (i % 4) * 0.14,
}));

/** Artillery rocket duel with Angry-Birds-style slingshot aim directly from the active character. */
export function RocketDuel({ player }: { player: string }) {
  const [mode, setMode] = useState<Mode>('duo');
  const [stage, setStage] = useState(1);
  const [over, setOver] = useState<{ winner: Turn; record: boolean } | null>(null);
  const [hud, setHud] = useState(() => ({ hp: [START_HP, START_HP] as [number, number], turn: 'left' as Turn, wind: 0 }));
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const matchRef = useRef<RocketMatch>(newRocketMatch());
  const dragRef = useRef<{ pointerId: number; anchorX: number; anchorY: number; x: number; y: number } | null>(null);
  const fxRef = useRef<{ puffs: Puff[]; explosions: Explosion[]; shake: number }>({
    puffs: [],
    explosions: [],
    shake: 0,
  });
  const aiTimerRef = useRef<number | undefined>(undefined);
  const themes = useGamesThemes();
  const themeRef = useRef<RocketTheme>(themes.rockets);
  const wins = useRecords().rockets?.[player] ?? 0;

  useEffect(() => {
    themeRef.current = themes.rockets;
  }, [themes.rockets]);

  const syncHud = (m: RocketMatch) => {
    setHud((prev) =>
      prev.hp[0] === m.hp[0] && prev.hp[1] === m.hp[1] && prev.turn === m.turn && prev.wind === m.wind
        ? prev
        : { hp: m.hp, turn: m.turn, wind: m.wind },
    );
  };

  useEffect(() => {
    syncHud(matchRef.current);
    return () => window.clearTimeout(aiTimerRef.current);
  }, []);

  const geometry = () => {
    const s = Math.min(size.width / ROCKET_W, size.height / ROCKET_H);
    return { s, ox: (size.width - ROCKET_W * s) / 2, oy: (size.height - ROCKET_H * s) / 2 };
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
    const m = matchRef.current;
    const fx = fxRef.current;
    const drag = dragRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    const shakeX = fx.shake > 0 ? Math.sin(fx.shake * 45) * fx.shake * 1.4 : 0;
    const shakeY = fx.shake > 0 ? Math.cos(fx.shake * 55) * fx.shake * 1.1 : 0;
    ctx.translate(ox + shakeX * s, oy + shakeY * s);
    ctx.scale(s, s);

    // Sky gradient (themed battleground)
    const bgTheme = BATTLEGROUND_THEMES[themeRef.current];
    const sky = ctx.createLinearGradient(0, 0, 0, ROCKET_H);
    sky.addColorStop(0, bgTheme.sky[0]);
    sky.addColorStop(0.65, bgTheme.sky[1]);
    sky.addColorStop(1, bgTheme.sky[2]);
    ctx.fillStyle = sky;
    ctx.beginPath();
    ctx.roundRect(0, 0, ROCKET_W, ROCKET_H, 5);
    ctx.fill();

    if (bgTheme.grid) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 0.35;
      for (let gx = 16; gx < ROCKET_W; gx += 16) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ROCKET_H);
        ctx.stroke();
      }
      for (let gy = 16; gy < ROCKET_H; gy += 16) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(ROCKET_W, gy);
        ctx.stroke();
      }
    }

    if (bgTheme.sun) {
      ctx.fillStyle = bgTheme.sun.color;
      ctx.beginPath();
      ctx.arc(bgTheme.sun.x, bgTheme.sun.y, bgTheme.sun.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle stars / snow
    if (bgTheme.stars) {
      ctx.fillStyle = '#ffffff';
      for (const st of STARS) {
        ctx.globalAlpha = st.a;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Terrain body
    const earth = ctx.createLinearGradient(0, 40, 0, ROCKET_H);
    earth.addColorStop(0, bgTheme.earth[0]);
    earth.addColorStop(1, bgTheme.earth[1]);
    ctx.fillStyle = earth;
    ctx.beginPath();
    ctx.moveTo(0, ROCKET_H);
    for (let x = 0; x < ROCKET_W; x++) ctx.lineTo(x, groundYAt(m.terrain, x));
    ctx.lineTo(ROCKET_W, groundYAt(m.terrain, ROCKET_W - 1));
    ctx.lineTo(ROCKET_W, ROCKET_H);
    ctx.closePath();
    ctx.fill();

    // Top ridge accent
    ctx.strokeStyle = bgTheme.ridge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x < ROCKET_W; x++) {
      const gy = groundYAt(m.terrain, x);
      if (x === 0) ctx.moveTo(x, gy);
      else ctx.lineTo(x, gy);
    }
    ctx.stroke();

    // Active turn indicator + aim preview
    const leftP = playerPos(m.terrain, 'left');
    const rightP = playerPos(m.terrain, 'right');
    const aimShot = drag ? pullToVelocity(drag.anchorX, drag.anchorY, drag.x, drag.y) : null;

    if (!m.rocket && !over) {
      const act = m.turn === 'left' ? leftP : rightP;
      const actColor = m.turn === 'left' ? '#fb923c' : '#0ea5e9';
      if (!(mode === 'solo' && m.turn === 'right')) {
        ctx.strokeStyle = actColor;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 0.7;
        ctx.setLineDash([1.6, 1.6]);
        ctx.beginPath();
        ctx.arc(act.x, act.y, 8.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }

    // Slingshot band & dotted arc preview when pulling
    if (drag && aimShot) {
      const clampedDist = Math.min(MAX_PULL, Math.hypot(drag.x - drag.anchorX, drag.y - drag.anchorY));
      const angleToFinger = Math.atan2(drag.y - drag.anchorY, drag.x - drag.anchorX);
      const px = drag.anchorX + Math.cos(angleToFinger) * clampedDist;
      const py = drag.anchorY + Math.sin(angleToFinger) * clampedDist;

      // Elastic band from player to finger
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(drag.anchorX, drag.anchorY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = m.turn === 'left' ? '#fb923c' : '#0ea5e9';
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (aimShot.valid) {
        // Short Angry-Birds-style trajectory hint
        ctx.fillStyle = '#fde047';
        for (let stepIdx = 1; stepIdx <= 8; stepIdx++) {
          const tSim = stepIdx * 0.085;
          const sx = drag.anchorX + aimShot.vx * tSim + 0.5 * m.wind * tSim * tSim;
          const sy = drag.anchorY + aimShot.vy * tSim + 0.5 * GRAVITY * tSim * tSim;
          if (sy >= ROCKET_H) break;
          ctx.globalAlpha = Math.max(0.18, 0.9 - stepIdx * 0.09);
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(0.45, 0.95 - stepIdx * 0.06), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Live angle + power readout above figure
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.beginPath();
        ctx.roundRect(drag.anchorX - 11, drag.anchorY - 14.5, 22, 5.6, 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = `700 3.1px ${css.fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${aimShot.angleDeg}° · ${aimShot.power}%`, drag.anchorX, drag.anchorY - 11.7);
      }
    }

    // Draw both launcher characters
    const drawPlayer = (pos: { x: number; y: number }, side: Turn, hp: number) => {
      const color = side === 'left' ? '#fb923c' : '#0ea5e9';
      const aimingThis = drag && m.turn === side && aimShot?.valid;
      const aimAngle = aimingThis ? Math.atan2(aimShot.vy, aimShot.vx) : side === 'left' ? -Math.PI / 4 : (-Math.PI * 3) / 4;

      // Base sled / feet
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(pos.x - 4.4, pos.y + 2.2, 8.8, 2.2, 1);
      ctx.fill();

      // Turret barrel rotated cleanly in aim direction
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(aimAngle);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(0, -1.2, 6.2, 2.4, 0.9);
      ctx.fill();
      ctx.restore();

      // Dome body
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y + 0.6, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Friendly eye visor
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(pos.x + (side === 'left' ? 1.2 : -1.2), pos.y, 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Tiny hearts directly above unit (centered dynamically around unit HP)
      ctx.fillStyle = '#f43f5e';
      const totalHearts = Math.max(
        hp,
        mode === 'solo' ? (side === 'left' ? rocketStageSpec(stage).playerHp : rocketStageSpec(stage).enemyHp) : START_HP,
      );
      for (let h = 0; h < hp; h++) {
        const hx = pos.x + (h - (totalHearts - 1) / 2) * 3.1;
        const hy = pos.y - 6.2;
        ctx.beginPath();
        ctx.arc(hx, hy, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawPlayer(leftP, 'left', m.hp[0]);
    drawPlayer(rightP, 'right', m.hp[1]);

    // Smoke puffs
    for (const p of fx.puffs) {
      const a = Math.max(0, 1 - p.age / 0.55);
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + p.age * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Rocket projectile
    if (m.rocket) {
      const r = m.rocket;
      const angle = Math.atan2(r.vy, r.vx);
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(angle);
      // Flame
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-2.5, -1);
      ctx.lineTo(-5.8, 0);
      ctx.lineTo(-2.5, 1);
      ctx.closePath();
      ctx.fill();
      // Rocket body
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-2.6, -1.2, 4.4, 2.4, 1);
      ctx.fill();
      // Nose cone
      ctx.fillStyle = r.owner === 'left' ? '#fb923c' : '#0ea5e9';
      ctx.beginPath();
      ctx.moveTo(1.4, -1.2);
      ctx.lineTo(3.6, 0);
      ctx.lineTo(1.4, 1.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Impact explosions
    for (const ex of fx.explosions) {
      const p = ex.age / ex.dur;
      const a = Math.max(0, 1 - p);
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, 2 + p * 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, (1 - p * 0.5) * 3.8, 0, Math.PI * 2);
      ctx.fill();

      for (const sp of ex.sparks) {
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(ex.x + sp.vx * p, ex.y + sp.vy * p, Math.max(0.3, 1.1 * (1 - p)), 0, Math.PI * 2);
        ctx.fill();
      }
      if (ex.hit) {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fde047';
        ctx.font = `800 5.2px ${css.fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('-1 ❤️', ex.x, ex.y - 6 - p * 8);
      }
      ctx.globalAlpha = 1;
    }
  };

  // Physics loop (only advances active projectiles & explosion effects)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    let puffAccum = 0;

    const tick = (time: number) => {
      const dt = Math.min(0.035, (time - last) / 1000);
      last = time;
      if (document.visibilityState === 'visible') {
        const fx = fxRef.current;
        fx.shake = Math.max(0, fx.shake - dt * 3.5);
        for (const p of fx.puffs) p.age += dt;
        fx.puffs = fx.puffs.filter((p) => p.age < 0.55);
        for (const ex of fx.explosions) ex.age += dt;
        fx.explosions = fx.explosions.filter((ex) => ex.age < ex.dur);

        const cur = matchRef.current;
        if (cur.rocket) {
          puffAccum += dt;
          if (!reduced && puffAccum >= 0.032) {
            puffAccum = 0;
            fx.puffs.push({ x: cur.rocket.x, y: cur.rocket.y, age: 0, r: 0.7 });
          }
          const maxWind = mode === 'solo' ? rocketStageSpec(stage).maxWind : 11;
          const res = stepRocket(cur, dt, Math.random, maxWind);
          matchRef.current = res.match;
          if (res.event) {
            if (res.event.type === 'impact') {
              const hit = res.event.hit;
              if (!reduced) {
                const sparks = Array.from({ length: 10 }, (_, idx) => {
                  const a = (idx / 10) * Math.PI * 2;
                  const speed = 8 + (idx % 3) * 5;
                  return {
                    vx: Math.cos(a) * speed,
                    vy: Math.sin(a) * speed,
                    color: hit ? '#fde047' : idx % 2 === 0 ? '#fb923c' : '#94a3b8',
                  };
                });
                fx.explosions.push({ x: res.event.x, y: res.event.y, age: 0, dur: 0.48, hit, sparks });
              }
              if (hit) {
                fx.shake = 1;
                playSound('gameCombo');
                haptic('combo');
              } else {
                playSound('gameWall');
                haptic('hit');
              }
            } else if (res.event.type === 'out') {
              playSound('gameError');
              haptic('tap');
            }
            syncHud(res.match);
            const w = rocketWinner(res.match.hp);
            if (w) {
              const rec = mode === 'solo' && w === 'left' ? submitResult('rockets', player, wins + 1, false) : false;
              setOver({ winner: w, record: rec });
            }
          }
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() uses refs directly so the loop never tears down mid-flight
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, stage, size.width, size.height, player, wins, over, themes.rockets]);

  // Solo AI turn trigger
  useEffect(() => {
    window.clearTimeout(aiTimerRef.current);
    if (mode !== 'solo' || over || hud.turn !== 'right' || matchRef.current.rocket) return;
    aiTimerRef.current = window.setTimeout(() => {
      const m = matchRef.current;
      if (m.turn !== 'right' || m.rocket) return;
      const from = playerPos(m.terrain, 'right');
      const { vx, vy } = aiAimRocket(m, Math.random, rocketStageSpec(stage).aiSpread);
      matchRef.current = { ...m, rocket: { x: from.x, y: from.y, vx, vy, owner: 'right' } };
      playSound('gameHit', { pitch: 0.85 });
      haptic('tap');
    }, 650);
    return () => window.clearTimeout(aiTimerRef.current);
  }, [mode, stage, hud.turn, over, hud.hp]);

  const toField = (clientX: number, clientY: number, rect: DOMRect) => {
    const { s, ox, oy } = geometry();
    return s > 0 ? { x: (clientX - rect.left - ox) / s, y: (clientY - rect.top - oy) / s } : { x: 0, y: 0 };
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const m = matchRef.current;
    if (over || m.rocket) return;
    if (mode === 'solo' && m.turn === 'right') return;
    const p = toField(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    const anchor = playerPos(m.terrain, m.turn);
    // Generous grab area around active character (and its side of the terrain) for comfortable tablet play
    const nearChar = Math.hypot(p.x - anchor.x, p.y - anchor.y) <= 34;
    if (!nearChar) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, anchorX: anchor.x, anchorY: anchor.y, x: p.x, y: p.y };
    playSound('gameSelect');
    haptic('tap');
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const p = toField(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    drag.x = p.x;
    drag.y = p.y;
  };

  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    const m = matchRef.current;
    const shot = pullToVelocity(drag.anchorX, drag.anchorY, drag.x, drag.y);
    if (!shot.valid || m.rocket || over) return;
    matchRef.current = {
      ...m,
      rocket: { x: drag.anchorX, y: drag.anchorY, vx: shot.vx, vy: shot.vy, owner: m.turn },
    };
    playSound('gameHit', { pitch: 1.1 });
    haptic('hit');
  };

  const restart = (nextMode = mode, nextStage = nextMode === 'solo' ? (nextMode !== mode ? 1 : stage) : 1) => {
    window.clearTimeout(aiTimerRef.current);
    dragRef.current = null;
    fxRef.current = { puffs: [], explosions: [], shake: 0 };
    matchRef.current = nextMode === 'solo' ? newRocketMatch(Math.random, nextStage) : newRocketMatch();
    setMode(nextMode);
    setStage(nextStage);
    setOver(null);
    syncHud(matchRef.current);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  const resultTitle =
    over === null
      ? ''
      : mode === 'duo'
        ? over.winner === 'left'
          ? t('games.paddle.leftWins')
          : t('games.paddle.rightWins')
        : over.winner === 'left'
          ? t('games.paddle.youWin')
          : t('games.paddle.tabletWins');

  const windDir = Math.abs(hud.wind) < 1 ? '·' : hud.wind > 0 ? '→' : '←';
  const windStr = Math.abs(hud.wind).toFixed(1);

  return (
    <div className="game rockets">
      <div className="game-bar">
        <div className="segmented small" role="tablist">
          {(['duo', 'solo'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'active' : ''} onClick={() => restart(m)}>
              {t(`games.paddle.${m}`)}
            </button>
          ))}
        </div>
        {mode === 'solo' && <span className="game-stat big">{t('games.bricks.level', { n: stage })}</span>}
        <span className="game-stat">
          {t('games.rockets.wind')}: {windDir} {windStr}
        </span>
        <span className={`game-turn ${hud.turn}`}>
          {hud.turn === 'left'
            ? t('games.rockets.turnLeft')
            : mode === 'solo'
              ? t('games.rockets.turnTablet')
              : t('games.rockets.turnRight')}
        </span>
        <select
          className="game-theme-select"
          aria-label={t('games.theme')}
          value={themes.rockets}
          onChange={(e) => updateGamesThemes({ rockets: e.target.value as RocketTheme })}
        >
          {ROCKET_THEMES.map((id) => (
            <option key={id} value={id}>
              {t(`games.rockets.themes.${id}`)}
            </option>
          ))}
        </select>
        <span className="game-spacer" />
        {mode === 'solo' && <span className="game-stat muted">{t('games.paddle.wins', { n: wins })}</span>}
        <button className="btn" onClick={() => restart(mode, mode === 'solo' ? 1 : 1)}>
          {t('games.newGame')}
        </button>
      </div>
      <div
        className="game-stage paddle-stage"
        ref={wrapRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <canvas
          ref={canvasRef}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.rockets.name')}
        />
        {over && (
          <Result
            won={mode === 'duo' || over.winner === 'left'}
            title={resultTitle}
            text={`${'❤️'.repeat(Math.max(0, hud.hp[0])) || '💥'} : ${'❤️'.repeat(Math.max(0, hud.hp[1])) || '💥'}`}
            record={over.record}
            nextLabel={mode === 'solo' && over.winner === 'left' ? t('games.rockets.nextLevel') : undefined}
            onNext={mode === 'solo' && over.winner === 'left' ? () => restart('solo', stage + 1) : undefined}
            onAgain={() => restart(mode, mode === 'solo' && over.winner === 'left' ? 1 : stage)}
          />
        )}
      </div>
      <p className="game-hint">{t('games.rockets.hint')}</p>
    </div>
  );
}
