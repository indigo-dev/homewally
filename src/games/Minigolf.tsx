import { useDuelNames, useRound, type Side } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { AimControls } from './AimControls';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  COURSES,
  MG_BALL_R,
  MG_COURSE_LENGTHS,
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
  type MinigolfLength,
} from './logic/minigolf';
import { MINIGOLF_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type MinigolfTheme } from './store';
import { GameStart, GameThemePicker, Result, type ResultStat } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const MINIGOLF_THEME_SWATCHES: Record<MinigolfTheme, [string, string]> = {
  modern: ['#10b981', '#1e293b'],
  club: ['#22c55e', '#14532d'],
  dune: ['#84cc16', '#f59e0b'],
  night: ['#0f172a', '#ec4899'],
};

type Mode = 'solo' | 'duo';

interface Ring {
  x: number;
  y: number;
  color: string;
  age: number;
  dur: number;
}

interface MinigolfVisual {
  frame: [string, string];
  turf: [string, string, string];
  bumper: string;
  bumperStroke: string;
  gate: string;
  gateStroke: string;
  flag: string;
  material: MinigolfTheme;
}

const MINIGOLF_VISUALS: Record<MinigolfTheme, MinigolfVisual> = {
  modern: {
    frame: ['#1e293b', '#0f172a'],
    turf: ['#10b981', '#059669', '#047857'],
    bumper: '#334155',
    bumperStroke: 'rgba(255,255,255,0.32)',
    gate: '#f97316',
    gateStroke: '#fed7aa',
    flag: '#fb7185',
    material: 'modern',
  },
  club: {
    frame: ['#14532d', '#052e16'],
    turf: ['#22c55e', '#16a34a', '#15803d'],
    bumper: '#e2e8f0',
    bumperStroke: '#64748b',
    gate: '#ef4444',
    gateStroke: '#fecaca',
    flag: '#ef4444',
    material: 'club',
  },
  dune: {
    frame: ['#44403c', '#292524'],
    turf: ['#84cc16', '#65a30d', '#4d7c0f'],
    bumper: '#78716c',
    bumperStroke: 'rgba(254,243,199,0.45)',
    gate: '#f59e0b',
    gateStroke: '#fef08a',
    flag: '#f97316',
    material: 'dune',
  },
  night: {
    frame: ['#0b1224', '#020617'],
    turf: ['#0f172a', '#0a1026', '#050816'],
    bumper: '#06b6d4',
    bumperStroke: '#67e8f9',
    gate: '#ec4899',
    gateStroke: '#fbcfe8',
    flag: '#22d3ee',
    material: 'night',
  },
};

/** Modern Mini Golf course (3 / 6 / 9 holes) with slingshot putting, sand traps, water hazards, and moving gates. */
export function Minigolf({ player, initialBoard }: { player: string; initialBoard?: string }) {
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>(initialBoard === 'duo' ? 'duo' : 'solo');
  const [courseLength, setCourseLength] = useState<MinigolfLength>(initialBoard === 'minigolf:9' ? 9 : initialBoard === 'minigolf' ? 6 : 3);
  const [over, setOver] = useState<{
    won: boolean;
    title?: string;
    duel?: Side | 'draw';
    text: string;
    record: boolean;
    stats?: ResultStat[];
    nextLabel?: string;
    onNext?: () => void;
  } | null>(null);
  const [hud, setHud] = useState(() => ({
    hole: 1,
    par: COURSES[0].par,
    totals: [0, 0] as [number, number],
    turn: 0 as 0 | 1,
  }));
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matchRef = useRef<GolfMatch>(newGolfMatch());
  const dragRef = useRef<{ pointerId: number; x: number; y: number; rect: DOMRect } | null>(null);
  const fxRef = useRef<{ rings: Ring[]; trail: { x: number; y: number }[]; banner: { text: string; age: number } | null }>({
    rings: [],
    trail: [],
    banner: null,
  });
  const themes = useGamesThemes();
  const themeRef = useRef<MinigolfVisual & { font: string }>({
    ...MINIGOLF_VISUALS[themes.minigolf],
    font: 'system-ui, sans-serif',
  });
  const records = useRecords();
  const recordKey = courseLength === 6 ? 'minigolf' : `minigolf:${courseLength}`;
  const best = records[recordKey]?.[player];

  const paused = useRound(started, !!over);
  const names = useDuelNames();
  useLiveScore(started && mode === 'solo' ? recordKey : null, hud.totals[0]);
  useEffect(() => {
    const c = canvasRef.current;
    const css = c ? getComputedStyle(c) : null;
    themeRef.current = {
      ...MINIGOLF_VISUALS[themes.minigolf],
      font: css?.fontFamily || 'system-ui, sans-serif',
    };
  }, [themes.minigolf, size.width, size.height, over]);

  const syncHud = (m: GolfMatch) => {
    const hole = m.holeIndex + 1;
    const par = COURSES[m.holeIndex].par;
    setHud((prev) =>
      prev.hole === hole && prev.par === par && prev.totals[0] === m.totals[0] && prev.totals[1] === m.totals[1] && prev.turn === m.turn
        ? prev
        : { hole, par, totals: m.totals, turn: m.turn },
    );
  };

  useEffect(() => {
    const element = canvasRef.current;
    return () => releaseCanvas(element);
  }, []);

  const geometry = () => {
    const s = Math.min(size.width / MG_W, size.height / MG_H);
    return { s, ox: (size.width - MG_W * s) / 2, oy: (size.height - MG_H * s) / 2 };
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
    const m = matchRef.current;
    const course = COURSES[m.holeIndex];
    const drag = dragRef.current;
    const fx = fxRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    // Modern architectural border (no traditional brown wood)
    const frameGrad = ctx.createLinearGradient(0, 0, MG_W, MG_H);
    frameGrad.addColorStop(0, th.frame[0]);
    frameGrad.addColorStop(1, th.frame[1]);
    ctx.fillStyle = frameGrad;
    ctx.beginPath();
    ctx.roundRect(0, 0, MG_W, MG_H, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Fresh modern putting surface
    const turfGrad = ctx.createLinearGradient(MG_RAIL, MG_RAIL, MG_W - MG_RAIL, MG_H - MG_RAIL);
    turfGrad.addColorStop(0, th.turf[0]);
    turfGrad.addColorStop(0.55, th.turf[1]);
    turfGrad.addColorStop(1, th.turf[2]);
    ctx.fillStyle = turfGrad;
    ctx.beginPath();
    ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 4);
    ctx.fill();

    // Subtle surface texture: cyber grid for neon night, mown strips for club, dot matrix otherwise
    if (th.material === 'night') {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.1)';
      ctx.lineWidth = 0.35;
      for (let gx = MG_RAIL + 10; gx < MG_W - MG_RAIL; gx += 10) {
        ctx.beginPath();
        ctx.moveTo(gx, MG_RAIL);
        ctx.lineTo(gx, MG_H - MG_RAIL);
        ctx.stroke();
      }
      for (let gy = MG_RAIL + 10; gy < MG_H - MG_RAIL; gy += 10) {
        ctx.beginPath();
        ctx.moveTo(MG_RAIL, gy);
        ctx.lineTo(MG_W - MG_RAIL, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 4);
      ctx.stroke();
    } else if (th.material === 'club') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      for (let sx = MG_RAIL; sx < MG_W - MG_RAIL; sx += 16) {
        ctx.fillRect(sx, MG_RAIL, Math.min(8, MG_W - MG_RAIL - sx), MG_H - MG_RAIL * 2);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      for (let gx = MG_RAIL + 8; gx < MG_W - MG_RAIL; gx += 12) {
        for (let gy = MG_RAIL + 8; gy < MG_H - MG_RAIL; gy += 12) {
          ctx.moveTo(gx + 0.45, gy);
          ctx.arc(gx, gy, 0.45, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
    ctx.strokeStyle = th.material === 'night' ? 'rgba(103, 232, 249, 0.7)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 4);
    ctx.stroke();

    // Sculpted warm travertine sand bunkers
    for (const b of course.sand) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.roundRect(b.x + 0.5, b.y + 0.7, b.w, b.h, 5);
      ctx.fill();

      const sandGrad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      sandGrad.addColorStop(0, '#fef3c7');
      sandGrad.addColorStop(1, '#fde68a');
      ctx.fillStyle = sandGrad;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    // Translucent azure water lagoons with clean shoreline highlight
    for (const w of course.water) {
      const waterGrad = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
      waterGrad.addColorStop(0, '#38bdf8');
      waterGrad.addColorStop(1, '#0284c7');
      ctx.fillStyle = waterGrad;
      ctx.beginPath();
      ctx.roundRect(w.x, w.y, w.w, w.h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(w.x + 4, w.y + w.h * 0.38);
      ctx.quadraticCurveTo(w.x + w.w * 0.5, w.y + w.h * 0.25, w.x + w.w - 4, w.y + w.h * 0.38);
      ctx.moveTo(w.x + 5, w.y + w.h * 0.68);
      ctx.quadraticCurveTo(w.x + w.w * 0.5, w.y + w.h * 0.55, w.x + w.w - 5, w.y + w.h * 0.68);
      ctx.stroke();
    }

    // Moving gate slide track
    if (course.gate) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([1.6, 1.6]);
      ctx.beginPath();
      ctx.moveTo(course.gate.cx, course.gate.cy - course.gate.spanY - course.gate.h / 2);
      ctx.lineTo(course.gate.cx, course.gate.cy + course.gate.spanY + course.gate.h / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Architectural bumpers (+ moving gate) — translucent glowing glass in night mode
    const gateR = course.gate ? gateRect(course.gate, m.time) : null;
    const isNight = th.material === 'night';
    const drawBlock = (rx: number, ry: number, rw: number, rh: number, fill: string, stroke: string) => {
      if (isNight) {
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, 2);
        ctx.stroke();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.roundRect(rx + 0.7, ry + 0.9, rw, rh, 2);
        ctx.fill();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, 2);
        ctx.fill();
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isNight ? 0.65 : 0.5;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 2);
      ctx.stroke();
    };
    for (const bl of course.walls) {
      drawBlock(bl.x, bl.y, bl.w, bl.h, th.bumper, th.bumperStroke);
    }
    if (gateR) {
      drawBlock(gateR.x, gateR.y, gateR.w, gateR.h, th.gate, th.gateStroke);
    }

    // Sleek modern tee pad
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(course.tee.x - 4.5, course.tee.y - 7.5, 9, 15, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.45;
    ctx.stroke();

    // Recessed cup & crisp modern pennant flag
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(course.hole.x, course.hole.y, MG_HOLE_R + 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(course.hole.x, course.hole.y, MG_HOLE_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 0.55;
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(course.hole.x, course.hole.y);
    ctx.lineTo(course.hole.x, course.hole.y - 12.5);
    ctx.stroke();
    ctx.fillStyle = th.flag;
    ctx.beginPath();
    ctx.roundRect(course.hole.x, course.hole.y - 12.5, 6.5, 4.4, 1.2);
    ctx.fill();

    // Subtle rolling ball trail
    for (let i = 0; i < fx.trail.length; i++) {
      const frac = (i + 1) / (fx.trail.length + 1);
      ctx.globalAlpha = frac * 0.24;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(fx.trail[i].x, fx.trail[i].y, MG_BALL_R * (0.45 + frac * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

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
          ctx.font = `800 2.9px ${th.font}`;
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
        ctx.font = `800 5.5px ${th.font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fx.banner.text, MG_W / 2, MG_H / 2 - 0.5);
        ctx.globalAlpha = 1;
      }
    }
  };

  useEffect(() => {
    if (paused) {
      dragRef.current = null;
      return;
    }
    if (!started || over) {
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

        const res = stepMinigolf(matchRef.current, dt, mode === 'duo', courseLength);
        matchRef.current = res.match;
        if (!reduced && res.match.moving) {
          const act = res.match.balls[res.match.turn];
          fx.trail.push({ x: act.x, y: act.y });
          if (fx.trail.length > 7) fx.trail.shift();
        } else {
          fx.trail.length = 0;
        }

        let playedWall = false;
        for (const ev of res.events) {
          if (ev.type === 'wall') {
            if (!playedWall) {
              playedWall = true;
              playSound('gameWall');
              haptic('tap');
            }
          } else if (ev.type === 'water') {
            if (!reduced) fx.rings.push({ x: ev.x, y: ev.y, color: '#7dd3fc', age: 0, dur: 0.35 });
            playSound('gameSplash');
            haptic('error');
          } else if (ev.type === 'cup') {
            if (!reduced) fx.rings.push({ x: ev.x, y: ev.y, color: '#fde047', age: 0, dur: 0.42 });
            if (ev.strokes === 1) {
              fx.banner = { text: t('games.minigolf.holeInOne'), age: 0 };
              if (!res.holeComplete) playSound('gameCombo');
              haptic('combo');
            } else {
              if (!res.holeComplete) playSound('gameMatch');
              haptic('match');
            }
          }
        }
        syncHud(res.match);

        if (res.matchComplete) {
          haptic('combo');
          const totalPar = COURSES.slice(0, courseLength).reduce((sum, c) => sum + c.par, 0);
          if (mode === 'solo') {
            const total = res.match.totals[0];
            const rec = submitResult(recordKey, player, total, true);
            const nextBest = rec ? total : best;
            setOver({
              won: true,
              title: t('games.won'),
              text: t('games.minigolf.courseDone', { n: courseLength }),
              record: rec,
              stats: [
                { label: t('games.stats.strokes'), value: String(total), highlight: true },
                { label: t('games.stats.par'), value: String(totalPar) },
                { label: t('games.stats.hole'), value: String(courseLength) },
                ...(nextBest !== undefined ? [{ label: t('games.stats.best'), value: String(nextBest) }] : []),
              ],
            });
          } else {
            const [s0, s1] = res.match.totals;
            setOver({
              won: true,
              duel: s0 === s1 ? 'draw' : s0 < s1 ? 'left' : 'right',
              text: t('games.minigolf.courseDone', { n: courseLength }),
              record: false,
              stats: [
                { label: t('games.stats.result'), value: `${s0} : ${s1}`, highlight: true },
                { label: t('games.stats.par'), value: String(totalPar) },
                { label: t('games.stats.hole'), value: String(courseLength) },
              ],
            });
          }
        } else if (res.holeComplete && res.holeSummary) {
          const { hole, par, strokes } = res.holeSummary;
          const s0 = strokes[0];
          const s1 = strokes[1];
          const holeCallout =
            mode === 'solo'
              ? s0 === 1
                ? t('games.minigolf.holeInOne')
                : s0 <= par - 2
                  ? t('games.minigolf.eagle', { strokes: s0, par })
                  : s0 === par - 1
                    ? t('games.minigolf.birdie', { strokes: s0, par })
                    : s0 === par
                      ? t('games.minigolf.onPar', { strokes: s0 })
                      : t('games.minigolf.overPar', { strokes: s0, par })
              : `${s0} : ${s1} (Par ${par})`;
          haptic('combo');
          setOver({
            won: true,
            title: t('games.minigolf.holeCleared', { n: hole }),
            text: holeCallout,
            record: false,
            stats:
              mode === 'solo'
                ? [
                    { label: t('games.stats.strokes'), value: String(s0), highlight: true },
                    { label: t('games.stats.par'), value: String(par) },
                    { label: t('games.stats.total'), value: String(res.match.totals[0]) },
                  ]
                : [
                    { label: t('games.stats.strokes'), value: `${s0} : ${s1}`, highlight: true },
                    { label: t('games.stats.par'), value: String(par) },
                    { label: t('games.stats.total'), value: `${res.match.totals[0]} : ${res.match.totals[1]}` },
                  ],
            nextLabel: t('games.minigolf.nextHole', { n: hole + 1, total: courseLength }),
            onNext: () => {
              playSound('gameSelect');
              haptic('tap');
              setOver(null);
            },
          });
        }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // draw() reads refs directly so active putts never stutter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, started, mode, courseLength, themes.minigolf, over, size.width, size.height, player]);

  const toField = (clientX: number, clientY: number, rect: DOMRect) => {
    const { s, ox, oy } = geometry();
    return s > 0 ? { x: (clientX - rect.left - ox) / s, y: (clientY - rect.top - oy) / s } : { x: 0, y: 0 };
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const m = matchRef.current;
    if (!started || over || m.moving) return;
    const b = m.balls[m.turn];
    const rect = e.currentTarget.getBoundingClientRect();
    const p = toField(e.clientX, e.clientY, rect);
    if (Math.hypot(p.x - b.x, p.y - b.y) > 28) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, x: p.x, y: p.y, rect };
    playSound('gameSelect');
    haptic('tap');
  };

  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const p = toField(e.clientX, e.clientY, drag.rect);
    drag.x = p.x;
    drag.y = p.y;
  };

  const onPointerUp = (e: RPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    shoot(drag.x, drag.y);
  };
  const shoot = (x: number, y: number) => {
    const m = matchRef.current;
    const b = m.balls[m.turn];
    const shot = pullPuttShot(b.x, b.y, x, y);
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

  const restart = (nextMode = mode, nextLen = courseLength, keepStarted = true) => {
    dragRef.current = null;
    fxRef.current = { rings: [], trail: [], banner: null };
    matchRef.current = newGolfMatch();
    setMode(nextMode);
    setCourseLength(nextLen);
    setOver(null);
    setStarted(keepStarted);
    syncHud(matchRef.current);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className={`game minigolf ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <div className="game-bar">
          <span className="game-stat big">
            {t('games.minigolf.hole', { n: hud.hole, total: courseLength })} · Par {hud.par}
          </span>
          {mode === 'solo' ? (
            <span className="game-stat">{t('games.pool.strokes', { n: hud.totals[0] })}</span>
          ) : (
            <>
              <span className={`game-turn ${hud.turn === 0 ? 'left' : 'right'}`}>
                {hud.turn === 0 ? t('games.duel.turn', { name: names[0] }) : t('games.duel.turn', { name: names[1] })}
              </span>
              <span className="game-stat">
                {hud.totals[0]} : {hud.totals[1]}
              </span>
            </>
          )}
          <span className="game-spacer" />
          {mode === 'solo' && best !== undefined && <span className="game-stat muted">{t('games.pool.best', { n: best })}</span>}
          {!over && (
            <AimControls
              maxPull={MG_MAX_PULL}
              onShoot={(dx, dy) => {
                const m = matchRef.current;
                const b = m.balls[m.turn];
                shoot(b.x + dx, b.y + dy);
              }}
            />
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
          aria-label={t('games.minigolf.name')}
        />
        {!started && (
          <GameStart
            gameId="minigolf"
            player={player}
            recordKey={mode === 'solo' ? recordKey : null}
            hint={t('games.minigolf.hint')}
            onStart={() => setStarted(true)}
            theme={
              <GameThemePicker
                value={themes.minigolf}
                onChange={(minigolf) => updateGamesThemes({ minigolf })}
                options={MINIGOLF_THEMES.map((id) => ({
                  id,
                  label: t(`games.minigolf.themes.${id}`),
                  colors: MINIGOLF_THEME_SWATCHES[id],
                }))}
              />
            }
            settings={
              <>
                <div className="game-start-row">
                  <span>{t('games.start.mode')}</span>
                  <OptionGroup<'solo' | 'duo'>
                    label={t('games.start.mode')}
                    value={mode}
                    onChange={(m) => restart(m, courseLength, false)}
                    options={[
                      { value: 'solo', label: t('games.pool.solo') },
                      { value: 'duo', label: t('games.paddle.duo') },
                    ]}
                  />
                </div>
                <div className="game-start-row">
                  <span>{t('games.minigolf.holes')}</span>
                  <OptionGroup
                    label={t('games.minigolf.holes')}
                    value={courseLength}
                    onChange={(len) => restart(mode, len, false)}
                    options={MG_COURSE_LENGTHS.map((len) => ({ value: len, label: t('games.minigolf.holesCount', { n: len }) }))}
                  />
                </div>
              </>
            }
          />
        )}
        {over && started && (
          <Result
            won={over.won}
            title={over.title}
            duel={over.duel}
            interim={!!over.onNext}
            text={over.text}
            stats={over.stats}
            record={over.record}
            nextLabel={over.nextLabel}
            onNext={over.onNext}
            onAgain={() => restart(mode, courseLength, false)}
          />
        )}
      </div>
    </div>
  );
}
