import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  COURSES,
  MG_BALL_R,
  MG_H,
  MG_HOLE_R,
  MG_MAX_PULL,
  MG_RAIL,
  MG_W,
  gateRect,
  newGolfMatch,
  pullPuttShot,
  stepMinigolf,
  type GolfMatch,
} from './logic/minigolf';
import { submitResult, useRecords } from './store';
import { Result } from './shared';

type Mode = 'solo' | 'duo';

interface Ring {
  x: number;
  y: number;
  color: string;
  age: number;
  dur: number;
}

/** 6-hole Mini Golf course with slingshot putting, sand traps, water hazards, and moving gate. */
export function Minigolf({ player }: { player: string }) {
  const [mode, setMode] = useState<Mode>('solo');
  const [over, setOver] = useState<{ won: boolean; title: string; text: string; record: boolean } | null>(null);
  const [hud, setHud] = useState(() => ({
    hole: 1,
    par: COURSES[0].par,
    totals: [0, 0] as [number, number],
    turn: 0 as 0 | 1,
  }));
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matchRef = useRef<GolfMatch>(newGolfMatch());
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const fxRef = useRef<{ rings: Ring[]; banner: { text: string; age: number } | null }>({ rings: [], banner: null });
  const best = useRecords().minigolf?.[player];

  const syncHud = (m: GolfMatch) => {
    const hole = m.holeIndex + 1;
    const par = COURSES[m.holeIndex].par;
    setHud((prev) =>
      prev.hole === hole && prev.par === par && prev.totals[0] === m.totals[0] && prev.totals[1] === m.totals[1] && prev.turn === m.turn
        ? prev
        : { hole, par, totals: m.totals, turn: m.turn },
    );
  };

  const geometry = () => {
    const s = Math.min(size.width / MG_W, size.height / MG_H);
    return { s, ox: (size.width - MG_W * s) / 2, oy: (size.height - MG_H * s) / 2 };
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
    const course = COURSES[m.holeIndex];
    const drag = dragRef.current;
    const fx = fxRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    // Outer wooden border
    ctx.fillStyle = '#784b2a';
    ctx.beginPath();
    ctx.roundRect(0, 0, MG_W, MG_H, 6);
    ctx.fill();

    // Grass turf + alternating stripes
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 3);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let x = MG_RAIL; x < MG_W - MG_RAIL; x += 16) {
      ctx.fillRect(x, MG_RAIL, 8, MG_H - MG_RAIL * 2);
    }

    // Sand bunkers
    for (const b of course.sand) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }

    // Water ponds
    for (const w of course.water) {
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(w.x, w.y, w.w, w.h, 4);
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    // Wooden obstacle blocks (+ moving gate)
    const blocks = course.gate ? [...course.walls, gateRect(course.gate, m.time)] : course.walls;
    for (const bl of blocks) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.roundRect(bl.x + 0.7, bl.y + 0.9, bl.w, bl.h, 1.4);
      ctx.fill();

      ctx.fillStyle = '#a16207';
      ctx.beginPath();
      ctx.roundRect(bl.x, bl.y, bl.w, bl.h, 1.4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(bl.x + 0.6, bl.y + 0.5, bl.w - 1.2, 0.9);
    }

    // Tee mat
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(course.tee.x - 4, course.tee.y - 7, 8, 14, 2);
    ctx.fill();

    // Hole & flag
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(course.hole.x, course.hole.y, MG_HOLE_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Flag pole
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(course.hole.x, course.hole.y);
    ctx.lineTo(course.hole.x, course.hole.y - 12);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(course.hole.x, course.hole.y - 12);
    ctx.lineTo(course.hole.x + 6, course.hole.y - 9.8);
    ctx.lineTo(course.hole.x, course.hole.y - 7.5);
    ctx.closePath();
    ctx.fill();

    // Impact / splash / cup rings
    for (const r of fx.rings) {
      const p = r.age / r.dur;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 0.9 * (1 - p);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.5 + p * 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Balls (duo renders both; solo renders ball 0)
    const count = mode === 'duo' ? 2 : 1;
    for (let idx = 0; idx < count; idx++) {
      const b = m.balls[idx];
      if (b.sunk) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(b.x + 0.5, b.y + 0.6, MG_BALL_R, 0, Math.PI * 2);
      ctx.fill();

      const ballColor = idx === 0 ? '#ffffff' : '#38bdf8';
      ctx.fillStyle = ballColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, MG_BALL_R, 0, Math.PI * 2);
      ctx.fill();
      if (mode === 'duo') {
        ctx.strokeStyle = idx === 0 ? '#fb923c' : '#0284c7';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Active aim slingshot
    const active = m.balls[m.turn];
    if (!m.moving && !over && !active.sunk) {
      if (!drag) {
        ctx.strokeStyle = m.turn === 0 ? '#fb923c' : '#38bdf8';
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 0.6;
        ctx.setLineDash([1.4, 1.4]);
        ctx.beginPath();
        ctx.arc(active.x, active.y, MG_BALL_R + 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      } else {
        const shot = pullPuttShot(active.x, active.y, drag.x, drag.y);
        const dist = Math.min(MG_MAX_PULL, Math.hypot(drag.x - active.x, drag.y - active.y));
        const ang = Math.atan2(drag.y - active.y, drag.x - active.x);
        const px = active.x + Math.cos(ang) * dist;
        const py = active.y + Math.sin(ang) * dist;

        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(active.x, active.y);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = m.turn === 0 ? '#fb923c' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(px, py, 2, 0, Math.PI * 2);
        ctx.fill();

        if (shot.valid) {
          const dLen = Math.hypot(shot.vx, shot.vy) || 1;
          const nx = shot.vx / dLen;
          const ny = shot.vy / dLen;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 0.7;
          ctx.setLineDash([1.6, 1.6]);
          ctx.beginPath();
          ctx.moveTo(active.x, active.y);
          ctx.lineTo(active.x + nx * (14 + (shot.power / 100) * 28), active.y + ny * (14 + (shot.power / 100) * 28));
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = 'rgba(15,23,42,0.8)';
          ctx.beginPath();
          ctx.roundRect(active.x - 7, active.y - 11, 14, 5, 2);
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.font = `800 2.9px ${css.fontFamily}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${shot.power}%`, active.x, active.y - 8.5);
        }
      }
    }

    if (fx.banner) {
      const alpha = Math.min(1, 1.25 - fx.banner.age);
      if (alpha > 0) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.beginPath();
        ctx.roundRect(MG_W / 2 - 26, MG_H / 2 - 8, 52, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = `800 5.5px ${css.fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fx.banner.text, MG_W / 2, MG_H / 2 - 0.5);
        ctx.globalAlpha = 1;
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
        const fx = fxRef.current;
        for (const r of fx.rings) r.age += dt;
        fx.rings = fx.rings.filter((r) => r.age < r.dur);
        if (fx.banner) {
          fx.banner.age += dt;
          if (fx.banner.age > 1.25) fx.banner = null;
        }

        const res = stepMinigolf(matchRef.current, dt, mode === 'duo');
        matchRef.current = res.match;

        for (const ev of res.events) {
          if (ev.type === 'wall') {
            playSound('gameWall');
            haptic('tap');
          } else if (ev.type === 'water') {
            if (!reduced) fx.rings.push({ x: ev.x, y: ev.y, color: '#7dd3fc', age: 0, dur: 0.35 });
            playSound('gameError');
            haptic('error');
          } else if (ev.type === 'cup') {
            if (!reduced) fx.rings.push({ x: ev.x, y: ev.y, color: '#fde047', age: 0, dur: 0.42 });
            if (ev.strokes === 1) {
              fx.banner = { text: t('games.minigolf.holeInOne'), age: 0 };
              playSound('gameCombo');
              haptic('combo');
            } else {
              playSound('gameMatch');
              haptic('match');
            }
          }
        }
        syncHud(res.match);

        if (res.matchComplete) {
          haptic('combo');
          if (mode === 'solo') {
            const total = res.match.totals[0];
            const rec = submitResult('minigolf', player, total, true);
            setOver({
              won: true,
              title: t('games.won'),
              text: t('games.pool.strokesResult', { n: total }),
              record: rec,
            });
          } else {
            const [s0, s1] = res.match.totals;
            setOver({
              won: true,
              title: s0 === s1 ? t('games.pool.draw') : s0 < s1 ? t('games.paddle.leftWins') : t('games.paddle.rightWins'),
              text: `${s0} : ${s1}`,
              record: false,
            });
          }
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() reads refs directly so active putts never stutter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, over, size.width, size.height, player]);

  const toField = (clientX: number, clientY: number, rect: DOMRect) => {
    const { s, ox, oy } = geometry();
    return s > 0 ? { x: (clientX - rect.left - ox) / s, y: (clientY - rect.top - oy) / s } : { x: 0, y: 0 };
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const m = matchRef.current;
    if (over || m.moving) return;
    const b = m.balls[m.turn];
    const p = toField(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    if (Math.hypot(p.x - b.x, p.y - b.y) > 28) return;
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
    const b = m.balls[m.turn];
    const shot = pullPuttShot(b.x, b.y, drag.x, drag.y);
    if (!shot.valid || m.moving || over) return;

    const nextBalls: [typeof b, typeof b] = [{ ...m.balls[0] }, { ...m.balls[1] }];
    const active = nextBalls[m.turn];
    active.lastX = active.x;
    active.lastY = active.y;
    active.vx = shot.vx;
    active.vy = shot.vy;
    active.holeStrokes += 1;

    const totals: [number, number] = [...m.totals];
    totals[m.turn] += 1;
    matchRef.current = { ...m, balls: nextBalls, totals, moving: true };
    syncHud(matchRef.current);
    playSound('gameHit', { pitch: 0.9 + (shot.power / 100) * 0.35 });
    haptic('hit');
  };

  const restart = (nextMode = mode) => {
    dragRef.current = null;
    fxRef.current = { rings: [], banner: null };
    matchRef.current = newGolfMatch();
    setMode(nextMode);
    setOver(null);
    syncHud(matchRef.current);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className="game minigolf">
      <div className="game-bar">
        <div className="segmented small" role="tablist">
          {(['solo', 'duo'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'active' : ''} onClick={() => restart(m)}>
              {m === 'solo' ? t('games.pool.solo') : t('games.paddle.duo')}
            </button>
          ))}
        </div>
        <span className="game-stat big">
          {t('games.minigolf.hole', { n: hud.hole, total: COURSES.length })} · Par {hud.par}
        </span>
        {mode === 'solo' ? (
          <span className="game-stat">{t('games.pool.strokes', { n: hud.totals[0] })}</span>
        ) : (
          <>
            <span className={`game-turn ${hud.turn === 0 ? 'left' : 'right'}`}>
              {hud.turn === 0 ? t('games.rockets.turnLeft') : t('games.rockets.turnRight')}
            </span>
            <span className="game-stat">
              {hud.totals[0]} : {hud.totals[1]}
            </span>
          </>
        )}
        <span className="game-spacer" />
        {mode === 'solo' && best !== undefined && <span className="game-stat muted">{t('games.pool.best', { n: best })}</span>}
        <button className="btn" onClick={() => restart(mode)}>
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
          aria-label={t('games.minigolf.name')}
        />
        {over && <Result won={over.won} title={over.title} text={over.text} record={over.record} onAgain={() => restart(mode)} />}
      </div>
      <p className="game-hint">{t('games.minigolf.hint')}</p>
    </div>
  );
}
