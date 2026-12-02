import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  BALL_R,
  MAX_PULL,
  POCKETS,
  POCKET_R,
  POOL_H,
  POOL_W,
  RAIL,
  newPoolMatch,
  poolRemaining,
  pullCueShot,
  stepPool,
  type PoolMatch,
  type PoolRackSize,
} from './logic/pool';
import { POOL_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type PoolTheme } from './store';
import { Result } from './shared';

type Mode = 'solo' | 'duo';

interface Ring {
  x: number;
  y: number;
  color: string;
  age: number;
  dur: number;
}

interface PoolVisual {
  rail: string;
  felt: string;
  cue: string;
  pocket: string;
}

const POOL_VISUALS: Record<PoolTheme, PoolVisual> = {
  emerald: { rail: '#5c3a21', felt: '#146c43', cue: '#e6c08a', pocket: '#090d16' },
  tournament: { rail: '#3b2820', felt: '#1d4ed8', cue: '#fde68a', pocket: '#090d16' },
  burgundy: { rail: '#451a03', felt: '#881337', cue: '#f5deb3', pocket: '#090d16' },
  slate: { rail: '#1e293b', felt: '#0f766e', cue: '#cbd5e1', pocket: '#020617' },
};

/** Pocket billiards with direct slingshot cue pull on the cue ball (solo few-strokes challenge or duo turn-based). */
export function Pool({ player }: { player: string }) {
  const [mode, setMode] = useState<Mode>('solo');
  const [rackSize, setRackSize] = useState<PoolRackSize>(6);
  const [over, setOver] = useState<{ won: boolean; title: string; text: string; record: boolean } | null>(null);
  const [hud, setHud] = useState(() => ({
    strokes: 0,
    scores: [0, 0] as [number, number],
    turn: 'left' as 'left' | 'right',
    leftBalls: 6,
    foul: false,
  }));
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matchRef = useRef<PoolMatch>(newPoolMatch(6));
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const ringsRef = useRef<Ring[]>([]);
  const themes = useGamesThemes();
  const themeRef = useRef<PoolVisual & { font: string }>({
    ...POOL_VISUALS[themes.pool],
    font: 'system-ui, sans-serif',
  });
  const records = useRecords();
  const recordKey = rackSize === 6 ? 'pool:quick' : 'pool';
  const best = records[recordKey]?.[player];

  useEffect(() => {
    const c = canvasRef.current;
    const css = c ? getComputedStyle(c) : null;
    themeRef.current = {
      ...POOL_VISUALS[themes.pool],
      font: css?.fontFamily || 'system-ui, sans-serif',
    };
  }, [themes.pool, size.width, size.height, over]);

  const syncHud = (m: PoolMatch, foul = false) => {
    const leftBalls = poolRemaining(m.balls);
    setHud((prev) =>
      prev.strokes === m.strokes &&
      prev.scores[0] === m.scores[0] &&
      prev.scores[1] === m.scores[1] &&
      prev.turn === m.turn &&
      prev.leftBalls === leftBalls &&
      prev.foul === foul
        ? prev
        : { strokes: m.strokes, scores: m.scores, turn: m.turn, leftBalls, foul },
    );
  };

  const geometry = () => {
    const s = Math.min(size.width / POOL_W, size.height / POOL_H);
    return { s, ox: (size.width - POOL_W * s) / 2, oy: (size.height - POOL_H * s) / 2 };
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

    const th = themeRef.current;
    const { s, ox, oy } = geometry();
    const m = matchRef.current;
    const drag = dragRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    // Table rail
    ctx.fillStyle = th.rail;
    ctx.beginPath();
    ctx.roundRect(0, 0, POOL_W, POOL_H, 6);
    ctx.fill();

    // Inner felt surface
    ctx.fillStyle = th.felt;
    ctx.beginPath();
    ctx.roundRect(RAIL, RAIL, POOL_W - RAIL * 2, POOL_H - RAIL * 2, 3);
    ctx.fill();

    // Felt head string & spot
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(POOL_W * 0.27, RAIL);
    ctx.lineTo(POOL_W * 0.27, POOL_H - RAIL);
    ctx.stroke();

    // Pockets
    ctx.fillStyle = th.pocket;
    for (const pk of POCKETS) {
      ctx.beginPath();
      ctx.arc(pk.x, pk.y, POCKET_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // Visual impact & pocket rings
    for (const r of ringsRef.current) {
      const p = r.age / r.dur;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 0.9 * (1 - p);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.5 + p * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Balls
    for (const b of m.balls) {
      if (b.potted) continue;
      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(b.x + 0.5, b.y + 0.7, BALL_R, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();

      // Gloss highlight
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(b.x - BALL_R * 0.3, b.y - BALL_R * 0.3, BALL_R * 0.32, 0, Math.PI * 2);
      ctx.fill();

      if (b.id > 0) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = `800 1.9px ${th.font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.id), b.x, b.y + 0.12);
      }
    }

    // Active cue indicator & slingshot aim line
    const cue = m.balls[0];
    if (!m.moving && !over && !cue.potted) {
      if (!drag) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 0.5;
        ctx.setLineDash([1.4, 1.4]);
        ctx.beginPath();
        ctx.arc(cue.x, cue.y, BALL_R + 2.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const shot = pullCueShot(cue.x, cue.y, drag.x, drag.y);
        const dist = Math.min(MAX_PULL, Math.hypot(drag.x - cue.x, drag.y - cue.y));
        const pullAng = Math.atan2(drag.y - cue.y, drag.x - cue.x);
        const tailX = cue.x + Math.cos(pullAng) * (dist + 2);
        const tailY = cue.y + Math.sin(pullAng) * (dist + 2);

        // Cue stick drawn behind the cue ball along the pull line
        ctx.strokeStyle = th.cue;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cue.x + Math.cos(pullAng) * (BALL_R + 1.5 + dist * 0.3), cue.y + Math.sin(pullAng) * (BALL_R + 1.5 + dist * 0.3));
        ctx.lineTo(tailX + Math.cos(pullAng) * 18, tailY + Math.sin(pullAng) * 18);
        ctx.stroke();

        if (shot.valid) {
          const dirLen = Math.hypot(shot.vx, shot.vy) || 1;
          const nx = shot.vx / dirLen;
          const ny = shot.vy / dirLen;
          ctx.strokeStyle = 'rgba(255,255,255,0.68)';
          ctx.lineWidth = 0.65;
          ctx.setLineDash([1.8, 1.8]);
          ctx.beginPath();
          ctx.moveTo(cue.x, cue.y);
          ctx.lineTo(cue.x + nx * 46, cue.y + ny * 46);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = 'rgba(15,23,42,0.78)';
          ctx.beginPath();
          ctx.roundRect(cue.x - 7, cue.y - 11, 14, 5, 2);
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.font = `800 2.9px ${th.font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${shot.power}%`, cue.x, cue.y - 8.5);
        }
      }
    }
  };

  useEffect(() => {
    if (over) {
      draw();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();

    const tick = (time: number) => {
      const dt = Math.min(0.035, (time - last) / 1000);
      last = time;
      if (document.visibilityState === 'visible') {
        for (const r of ringsRef.current) r.age += dt;
        ringsRef.current = ringsRef.current.filter((r) => r.age < r.dur);

        if (matchRef.current.moving) {
          const res = stepPool(matchRef.current, dt);
          matchRef.current = res.match;
          let foul = false;
          for (const ev of res.events) {
            if (ev.type === 'ballHit') {
              if (!reduced && ev.x !== undefined && ev.y !== undefined) {
                ringsRef.current.push({ x: ev.x, y: ev.y, color: '#fff', age: 0, dur: 0.18 });
              }
              playSound('gameSelect', { pitch: 1.25 });
              haptic('tap');
            } else if (ev.type === 'rail') {
              playSound('gameWall');
              haptic('tap');
            } else if (ev.type === 'pot') {
              if (!reduced && ev.x !== undefined && ev.y !== undefined) {
                ringsRef.current.push({ x: ev.x, y: ev.y, color: ev.color ?? '#fde047', age: 0, dur: 0.35 });
              }
              playSound('gameMatch');
              haptic('match');
            } else if (ev.type === 'foul') {
              foul = true;
              playSound('gameError');
              haptic('error');
            }
          }
          syncHud(res.match, foul);

          const remaining = poolRemaining(res.match.balls);
          if (remaining === 0 && !res.match.moving) {
            if (mode === 'solo') {
              const rec = submitResult(recordKey, player, res.match.strokes, true);
              haptic('combo');
              setOver({
                won: true,
                title: t('games.won'),
                text: t('games.pool.strokesResult', { n: res.match.strokes }),
                record: rec,
              });
            } else {
              const [s0, s1] = res.match.scores;
              haptic('combo');
              setOver({
                won: true,
                title: s0 === s1 ? t('games.pool.draw') : s0 > s1 ? t('games.paddle.leftWins') : t('games.paddle.rightWins'),
                text: `${s0} : ${s1}`,
                record: false,
              });
            }
          }
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() uses refs directly so physics stays uninterrupted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, rackSize, themes.pool, over, size.width, size.height, player]);

  const toField = (clientX: number, clientY: number, rect: DOMRect) => {
    const { s, ox, oy } = geometry();
    return s > 0 ? { x: (clientX - rect.left - ox) / s, y: (clientY - rect.top - oy) / s } : { x: 0, y: 0 };
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const m = matchRef.current;
    if (over || m.moving) return;
    const cue = m.balls[0];
    const p = toField(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    if (Math.hypot(p.x - cue.x, p.y - cue.y) > 28) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, x: p.x, y: p.y };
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
    const cue = m.balls[0];
    const shot = pullCueShot(cue.x, cue.y, drag.x, drag.y);
    if (!shot.valid || m.moving || over) return;
    const nextBalls = m.balls.map((b, idx) => (idx === 0 ? { ...b, vx: shot.vx, vy: shot.vy } : b));
    matchRef.current = { ...m, balls: nextBalls, strokes: m.strokes + 1, moving: true, pocketedThisTurn: 0, cueFoul: false };
    syncHud(matchRef.current, false);
    playSound('gameHit', { pitch: 0.9 + (shot.power / 100) * 0.35 });
    haptic('hit');
  };

  const restart = (nextMode = mode, nextRack = rackSize) => {
    dragRef.current = null;
    ringsRef.current = [];
    matchRef.current = newPoolMatch(nextRack);
    setMode(nextMode);
    setRackSize(nextRack);
    setOver(null);
    syncHud(matchRef.current, false);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className="game pool">
      <div className="game-bar">
        <div className="segmented small" role="tablist">
          {(['solo', 'duo'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? 'active' : ''}
              onClick={() => restart(m, rackSize)}
            >
              {m === 'solo' ? t('games.pool.solo') : t('games.paddle.duo')}
            </button>
          ))}
        </div>
        <div className="segmented small" role="tablist" aria-label={t('games.pool.rack')}>
          {([6, 10] as const).map((sz) => (
            <button
              key={sz}
              role="tab"
              aria-selected={rackSize === sz}
              className={rackSize === sz ? 'active' : ''}
              onClick={() => restart(mode, sz)}
            >
              {t(`games.pool.rack${sz}`)}
            </button>
          ))}
        </div>
        {mode === 'solo' ? (
          <>
            <span className="game-stat">{t('games.pool.strokes', { n: hud.strokes })}</span>
            <span className="game-stat muted">{t('games.pool.left', { n: hud.leftBalls })}</span>
          </>
        ) : (
          <>
            <span className={`game-turn ${hud.turn}`}>
              {hud.turn === 'left' ? t('games.rockets.turnLeft') : t('games.rockets.turnRight')}
            </span>
            <span className="game-stat">
              {hud.scores[0]} : {hud.scores[1]}
            </span>
          </>
        )}
        {hud.foul && <span className="game-stat warn">{t('games.pool.foul')}</span>}
        <select
          className="game-theme-select"
          aria-label={t('games.theme')}
          value={themes.pool}
          onChange={(e) => updateGamesThemes({ pool: e.target.value as PoolTheme })}
        >
          {POOL_THEMES.map((id) => (
            <option key={id} value={id}>
              {t(`games.pool.themes.${id}`)}
            </option>
          ))}
        </select>
        <span className="game-spacer" />
        {mode === 'solo' && best !== undefined && <span className="game-stat muted">{t('games.pool.best', { n: best })}</span>}
        <button className="btn" onClick={() => restart(mode, rackSize)}>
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
          aria-label={t('games.pool.name')}
        />
        {over && <Result won={over.won} title={over.title} text={over.text} record={over.record} onAgain={() => restart(mode, rackSize)} />}
      </div>
      <p className="game-hint">{t('games.pool.hint')}</p>
    </div>
  );
}
