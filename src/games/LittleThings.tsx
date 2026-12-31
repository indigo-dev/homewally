import { useGameClock, useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  MISS_COST,
  THINGS_HINT_COST,
  THINGS_PICTURES,
  THINGS_SHAPES,
  quickBonus,
  type CollageItem,
  THINGS_H,
  THINGS_W,
  advanceThingsStage,
  newThingsGame,
  requestHint,
  tapThing,
  visibleTargets,
  type SearchTarget,
  type ThingKind,
  type ThingsGame,
} from './logic/things';
import { drawSilhouetteBackdrop, drawThing, type ThingPalette } from './thingsArt';
import { THINGS_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type ThingsTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const THINGS_THEME_SWATCHES: Record<ThingsTheme, [string, string]> = {
  paper: ['#fbf7ef', '#ef4444'],
  linen: ['#ece2d0', '#d97706'],
  midnight: ['#0f172a', '#38bdf8'],
  pastel: ['#fce7f3', '#a855f7'],
};

interface ThingsVisual {
  bgTop: string;
  bgBot: string;
  silhouette: string;
  frame: string;
  foundFill: string;
  palette: ThingPalette;
}

const THINGS_VISUALS: Record<ThingsTheme, ThingsVisual> = {
  paper: {
    bgTop: '#fffdf8',
    bgBot: '#f5ede0',
    silhouette: 'rgba(120, 113, 108, 0.11)',
    frame: 'rgba(120, 113, 108, 0.22)',
    foundFill: 'rgba(34, 197, 94, 0.18)',
    palette: { stroke: '#1e293b', highlight: '#fffdf8', shadow: 'rgba(15, 23, 42, 0.12)' },
  },
  linen: {
    bgTop: '#f5ede0',
    bgBot: '#e7d9c4',
    silhouette: 'rgba(120, 53, 15, 0.1)',
    frame: 'rgba(120, 53, 15, 0.2)',
    foundFill: 'rgba(16, 185, 129, 0.2)',
    palette: { stroke: '#451a03', highlight: '#f5ede0', shadow: 'rgba(69, 26, 3, 0.14)' },
  },
  midnight: {
    bgTop: '#0f172a',
    bgBot: '#1e1b4b',
    silhouette: 'rgba(148, 163, 184, 0.14)',
    frame: 'rgba(148, 163, 184, 0.28)',
    foundFill: 'rgba(56, 189, 248, 0.22)',
    palette: { stroke: '#020617', highlight: '#1e293b', shadow: 'rgba(0, 0, 0, 0.36)' },
  },
  pastel: {
    bgTop: '#fdf2f8',
    bgBot: '#ecfeff',
    silhouette: 'rgba(168, 85, 247, 0.1)',
    frame: 'rgba(168, 85, 247, 0.2)',
    foundFill: 'rgba(168, 85, 247, 0.18)',
    palette: { stroke: '#334155', highlight: '#fdf2f8', shadow: 'rgba(51, 65, 85, 0.11)' },
  },
};

interface Spark {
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

/** Tiny HiDPI badge canvas drawing the exact same vector illustration as the main collage. */
const ThingBadge = memo(function ThingBadge({ kind, palette }: { kind: ThingKind; palette: ThingPalette }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { dpr, cw, ch } = canvasScale(30, 30);
    if (el.width !== cw || el.height !== ch) {
      el.width = cw;
      el.height = ch;
    }
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, 30, 30);
    ctx.translate(15, 15);
    drawThing(ctx, kind, 13.2, palette);
    ctx.restore();
  }, [kind, palette]);

  useEffect(() => {
    const el = ref.current;
    return () => {
      if (el) releaseCanvas(el);
    };
  }, []);

  return <canvas ref={ref} className="things-badge-canvas" style={{ width: 30, height: 30 }} aria-hidden />;
});

/** a found thing on its way up into the search bar, in pixels of the game box */
interface Flight {
  id: number;
  kind: ThingKind;
  x: number;
  y: number;
  dx: number;
  dy: number;
  scale: number;
}
const BOARD = 'things2';
const FLIGHT_MS = 520;
const randomFirst = () => Math.floor(Math.random() * THINGS_SHAPES);

/** Find the little things in three big pictures; quick finds bring more, wild tapping costs. */
export function LittleThings({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const gameRef = useRef<ThingsGame>(newThingsGame(1));
  const [hud, setHud] = useState<{
    stage: number;
    silhouette: ThingsGame['silhouette'];
    score: number;
    combo: number;
    bestCombo: number;
    stageFound: number;
    stageGoal: number;
    totalFound: number;
    stageComplete: boolean;
    record: boolean;
    targets: SearchTarget[];
    zoomed: boolean;
  }>({
    stage: 1,
    silhouette: 'heart',
    score: 0,
    combo: 0,
    bestCombo: 0,
    stageFound: 0,
    stageGoal: 0,
    totalFound: 0,
    stageComplete: false,
    record: false,
    targets: [],
    zoomed: false,
  });

  const themes = useGamesThemes();
  const records = useRecords();
  const best = records[BOARD]?.[player];

  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Smooth zoom & pan camera state (in world coordinates)
  const camRef = useRef({ zoom: 1, targetZoom: 1, cx: THINGS_W / 2, cy: THINGS_H / 2, targetCx: THINGS_W / 2, targetCy: THINGS_H / 2 });
  const dragRef = useRef<{ id: number | null; startX: number; startY: number; lastX: number; lastY: number; moved: boolean }>({
    id: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const fxRef = useRef<{ sparks: Spark[]; rings: Ring[]; pops: PopText[]; time: number }>({
    sparks: [],
    rings: [],
    pops: [],
    time: 0,
  });

  const themeRef = useRef<{ vis: ThingsVisual; font: string }>({
    vis: THINGS_VISUALS[themes.things],
    font: 'system-ui, sans-serif',
  });

  const [flights, setFlights] = useState<Flight[]>([]);
  const flightSeq = useRef(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((id) => window.clearTimeout(id));
  }, []);

  const last = hud.stage >= THINGS_PICTURES;
  const paused = useRound(started, hud.stageComplete);
  const { now: nowMs } = useGameClock(paused);
  const foundAt = useRef(0);
  useLiveScore(started ? BOARD : null, hud.score);
  useEffect(() => {
    const el = wrapRef.current;
    const font = el ? getComputedStyle(el).fontFamily || 'system-ui, sans-serif' : 'system-ui, sans-serif';
    themeRef.current = { vis: THINGS_VISUALS[themes.things], font };
  }, [themes.things, wrapRef]);

  useEffect(() => {
    const el = canvasRef.current;
    return () => {
      if (el) releaseCanvas(el);
    };
  }, []);

  /** `flying`: the bar still shows what is on its way up, and the picture is not over until it lands */
  const syncHud = useCallback((g: ThingsGame, record = false, zoomed = camRef.current.targetZoom > 1.05, flying = false) => {
    setHud((cur) => ({
      stage: g.stage,
      silhouette: g.silhouette,
      score: g.score,
      combo: g.combo,
      bestCombo: g.bestCombo,
      stageFound: g.stageFound,
      stageGoal: g.stageGoal,
      totalFound: g.totalFound,
      stageComplete: g.stageComplete && !flying,
      record,
      targets: flying ? cur.targets : visibleTargets(g),
      zoomed,
    }));
  }, []);

  const baseScale = useCallback(() => {
    const s = Math.min(size.width / THINGS_W, size.height / THINGS_H);
    return Math.max(0.1, s);
  }, [size.width, size.height]);

  const clampCamera = useCallback((cx: number, cy: number, zoom: number) => {
    const maxPanX = ((zoom - 1) / zoom) * (THINGS_W * 0.48);
    const maxPanY = ((zoom - 1) / zoom) * (THINGS_H * 0.48);
    return {
      cx: Math.max(THINGS_W / 2 - maxPanX, Math.min(THINGS_W / 2 + maxPanX, cx)),
      cy: Math.max(THINGS_H / 2 - maxPanY, Math.min(THINGS_H / 2 + maxPanY, cy)),
    };
  }, []);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const el = wrapRef.current;
      if (!el) return { x: THINGS_W / 2, y: THINGS_H / 2 };
      const rect = el.getBoundingClientRect();
      const s = baseScale() * camRef.current.zoom;
      const sx = clientX - rect.left - size.width / 2;
      const sy = clientY - rect.top - size.height / 2;
      return {
        x: camRef.current.cx + sx / s,
        y: camRef.current.cy + sy / s,
      };
    },
    [baseScale, size.width, size.height, wrapRef],
  );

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

    const g = gameRef.current;
    const { vis, font } = themeRef.current;
    const fx = fxRef.current;
    const cam = camRef.current;
    const s = baseScale() * cam.zoom;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Full canvas warm backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, size.height);
    bg.addColorStop(0, vis.bgTop);
    bg.addColorStop(1, vis.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size.width, size.height);

    // World camera transform centered in canvas
    ctx.translate(size.width / 2, size.height / 2);
    ctx.scale(s, s);
    ctx.translate(-cam.cx, -cam.cy);

    // Soft silhouette backdrop so the big iconic shape shines through
    drawSilhouetteBackdrop(ctx, g.silhouette, vis.silhouette);

    // Draw all collage items
    for (const item of g.items) {
      ctx.save();
      ctx.translate(item.x, item.y);

      if (item.found) {
        // Gently muted + subtle green check badge so silhouette stays whole and artistic
        ctx.globalAlpha = 0.22;
        ctx.rotate(item.rot);
        drawThing(ctx, item.kind, item.r, vis.palette);
        ctx.restore();

        ctx.save();
        ctx.translate(item.x, item.y);
        ctx.fillStyle = vis.foundFill;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2.6, item.r * 0.42), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 0.7;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-1.4, 0.1);
        ctx.lineTo(-0.3, 1.3);
        ctx.lineTo(1.7, -1.2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Hint golden pulsing halo if requested
      if (g.hintItemId === item.id) {
        const pulse = 1 + Math.sin(fx.time * 6) * 0.16;
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.3;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
        ctx.beginPath();
        ctx.arc(0, 0, (item.r + 2.2) * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Soft drop shadow beneath each paper cutout
      ctx.save();
      ctx.translate(0.55, 0.8);
      ctx.fillStyle = vis.palette.shadow;
      ctx.beginPath();
      ctx.arc(0, 0, item.r * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.rotate(item.rot);
      drawThing(ctx, item.kind, item.r, vis.palette);
      ctx.restore();
    }

    // Expanding rings (found & wrong-tap feedback)
    for (const r of fx.rings) {
      const p = r.age / r.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.15 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.5 + r.maxR * p, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sparkles
    for (const sp of fx.sparks) {
      const a = Math.max(0, 1 - sp.age / sp.dur);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score popups
    for (const pop of fx.pops) {
      const p = pop.age / pop.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p * p);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${pop.big ? 6.4 : 4.4}px ${font}`;
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.strokeText(pop.text, pop.x, pop.y - p * 7);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - p * 7);
      ctx.restore();
    }

    ctx.restore();
  }, [baseScale, size.width, size.height]);

  useEffect(() => {
    draw();
  }, [draw, themes.things, started, hud.stage, hud.stageFound]);

  // Smooth animation loop (camera lerp, hint pulse, sparkles, popups)
  useEffect(() => {
    if (paused) {
      dragRef.current.id = null;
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

      const cam = camRef.current;
      const lerp = 1 - Math.exp(-11 * dt);
      cam.zoom += (cam.targetZoom - cam.zoom) * lerp;
      cam.cx += (cam.targetCx - cam.cx) * lerp;
      cam.cy += (cam.targetCy - cam.cy) * lerp;

      for (const sp of fx.sparks) {
        sp.age += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 28 * dt;
      }
      fx.sparks = fx.sparks.filter((sp) => sp.age < sp.dur);
      for (const r of fx.rings) r.age += dt;
      fx.rings = fx.rings.filter((r) => r.age < r.dur);
      for (const pop of fx.pops) pop.age += dt;
      fx.pops = fx.pops.filter((pop) => pop.age < pop.dur);

      draw();
      if (hud.stageComplete && fx.sparks.length === 0 && fx.rings.length === 0 && fx.pops.length === 0) {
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
      } else if (!hud.stageComplete) {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(raf);
    };
  }, [paused, started, hud.stageComplete, draw]);

  const toggleZoom = () => {
    const cam = camRef.current;
    const nextZoom = cam.targetZoom > 1.1 ? 1 : 1.85;
    cam.targetZoom = nextZoom;
    if (nextZoom === 1) {
      cam.targetCx = THINGS_W / 2;
      cam.targetCy = THINGS_H / 2;
    }
    playSound('gameSelect', { pitch: nextZoom > 1 ? 1.15 : 0.92 });
    haptic('tap');
    syncHud(gameRef.current, hud.record, nextZoom > 1.05);
  };

  const pan = (dx: number, dy: number) => {
    const cam = camRef.current;
    const next = clampCamera(cam.targetCx + dx, cam.targetCy + dy, cam.targetZoom);
    cam.targetCx = next.cx;
    cam.targetCy = next.cy;
  };
  const triggerHint = () => {
    // a hint that is still glowing need not be bought again
    if (!started || gameRef.current.stageComplete || gameRef.current.hintItemId !== null) return;
    const res = requestHint(gameRef.current);
    gameRef.current = res.game;
    if (res.item) {
      playSound('gameOrb', { pitch: 1.05 });
      haptic('tap');
      if (camRef.current.targetZoom > 1.1) {
        const clamped = clampCamera(res.item.x, res.item.y, camRef.current.targetZoom);
        camRef.current.targetCx = clamped.cx;
        camRef.current.targetCy = clamped.cy;
      }
      fxRef.current.rings.push({ x: res.item.x, y: res.item.y, color: '#f59e0b', age: 0, dur: 0.6, maxR: 12 });
      fxRef.current.pops.push({ x: res.item.x, y: res.item.y - 8, text: `−${THINGS_HINT_COST}`, color: '#fda4af', age: 0, dur: 0.9 });
      syncHud(res.game, hud.record);
    }
  };

  /** The thing leaves the picture and lands on its card in the search bar. */
  const fly = (item: CollageItem) => {
    const box = boxRef.current?.getBoundingClientRect();
    const stage = wrapRef.current?.getBoundingClientRect();
    const chip = boxRef.current?.querySelector(`[data-kind="${item.kind}"]`)?.getBoundingClientRect();
    if (!box || !stage || !chip) return;
    const cam = camRef.current;
    const s = baseScale() * cam.zoom;
    const x = stage.left + size.width / 2 + (item.x - cam.cx) * s - box.left;
    const y = stage.top + size.height / 2 + (item.y - cam.cy) * s - box.top;
    const id = ++flightSeq.current;
    const flight = { id, kind: item.kind, x, y, dx: chip.left - box.left + 23 - x, dy: chip.top - box.top + chip.height / 2 - y };
    setFlights((f) => [...f, { ...flight, scale: Math.max(1, (item.r * s) / 13.2) }]);
  };

  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started || gameRef.current.stageComplete) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
  };

  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d.id !== e.pointerId) return;
    const dx = e.clientX - d.lastX;
    const dy = e.clientY - d.lastY;
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 9) {
      d.moved = true;
    }
    if (d.moved && camRef.current.targetZoom > 1.05) {
      const s = baseScale() * camRef.current.zoom;
      const clamped = clampCamera(camRef.current.targetCx - dx / s, camRef.current.targetCy - dy / s, camRef.current.targetZoom);
      camRef.current.targetCx = clamped.cx;
      camRef.current.targetCy = clamped.cy;
    }
    d.lastX = e.clientX;
    d.lastY = e.clientY;
  };

  const onStageUp = (e: RPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d.id !== e.pointerId) return;
    dragRef.current.id = null;
    if (d.moved || !started || gameRef.current.stageComplete) return;

    const pt = screenToWorld(e.clientX, e.clientY);
    const res = tapThing(gameRef.current, pt.x, pt.y, (nowMs() - foundAt.current) / 1000);
    gameRef.current = res.game;
    const fx = fxRef.current;

    if (res.kind === 'found') {
      const quick = quickBonus((nowMs() - foundAt.current) / 1000) >= 50;
      foundAt.current = nowMs();
      fly(res.item);
      playSound('gameMatch', { pitch: 1.05 + Math.min(0.4, res.game.combo * 0.05) });
      haptic('match');
      const colors = ['#facc15', '#22c55e', '#38bdf8', '#f472b6'];
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
        const sp = 14 + Math.random() * 18;
        fx.sparks.push({
          x: res.item.x,
          y: res.item.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 6,
          color: colors[i % colors.length],
          r: 1.15,
          age: 0,
          dur: 0.42 + Math.random() * 0.18,
        });
      }
      fx.rings.push({ x: res.item.x, y: res.item.y, color: '#22c55e', age: 0, dur: 0.38, maxR: res.item.r + 5 });
      fx.pops.push({
        x: res.item.x,
        y: res.item.y - res.item.r * 0.6,
        text: `${quick ? '⚡' : ''}+${res.points}${res.game.combo >= 3 ? ` · ${res.game.combo}×` : ''}`,
        color: '#fde047',
        age: 0,
        dur: 0.78,
      });

      let isRecord = false;
      if (res.stageComplete) {
        if (res.game.stage >= THINGS_PICTURES) isRecord = submitResult(BOARD, player, res.game.score, false);
        camRef.current.targetZoom = 1;
        camRef.current.targetCx = THINGS_W / 2;
        camRef.current.targetCy = THINGS_H / 2;
      }
      syncHud(res.game, isRecord, undefined, true);
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        setFlights((f) => f.slice(1));
        playSound('gameHit', { pitch: 1.25 });
        syncHud(gameRef.current, isRecord);
      }, FLIGHT_MS);
      timers.current.add(id);
    } else {
      playSound('gameError', { pitch: 0.92 });
      haptic('tap');
      fx.rings.push({ x: pt.x, y: pt.y, color: '#f43f5e', age: 0, dur: 0.3, maxR: 5.5 });
      fx.pops.push({ x: pt.x, y: pt.y - 3, text: `−${MISS_COST}`, color: '#fda4af', age: 0, dur: 0.6 });
      syncHud(res.game, hud.record, undefined, flights.length > 0);
    }
  };

  const nextPicture = () => {
    const next = advanceThingsStage(gameRef.current);
    gameRef.current = next;
    foundAt.current = nowMs();
    fxRef.current = { sparks: [], rings: [], pops: [], time: 0 };
    camRef.current = { zoom: 1, targetZoom: 1, cx: THINGS_W / 2, cy: THINGS_H / 2, targetCx: THINGS_W / 2, targetCy: THINGS_H / 2 };
    playSound('gameStart');
    haptic('tap');
    syncHud(next, false, false);
  };

  const restart = (keepStarted: boolean) => {
    const fresh = newThingsGame(1, Math.random, randomFirst());
    gameRef.current = fresh;
    fxRef.current = { sparks: [], rings: [], pops: [], time: 0 };
    camRef.current = { zoom: 1, targetZoom: 1, cx: THINGS_W / 2, cy: THINGS_H / 2, targetCx: THINGS_W / 2, targetCy: THINGS_H / 2 };
    setStarted(keepStarted);
    syncHud(fresh, false, false);
    playSound('gameSelect');
    haptic('tap');
  };

  const activeVis = THINGS_VISUALS[themes.things];

  return (
    <div ref={boxRef} className={`game things ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <>
          <div className="game-bar">
            <span className="game-stat big">
              {t('games.things.picture', { n: hud.stage, total: THINGS_PICTURES })} · {t(`games.things.shapes.${hud.silhouette}`)}
            </span>
            <span className="game-stat">{t('games.gems.score', { n: hud.score })}</span>
            <span className="game-stat muted">
              {hud.stageFound}/{hud.stageGoal}
            </span>
            {hud.combo >= 2 && <span className="game-power p-pierce">{hud.combo}×</span>}
            <span className="game-spacer" />
            <button type="button" className={`btn small ${hud.zoomed ? 'primary' : ''}`} onClick={toggleZoom}>
              🔍 {hud.zoomed ? '2×' : '1×'}
            </button>
            {hud.zoomed && (
              <>
                <button className="btn" aria-label={t('games.moveLeft')} onClick={() => pan(-15, 0)}>
                  ←
                </button>
                <button className="btn" aria-label={t('games.moveUp')} onClick={() => pan(0, -15)}>
                  ↑
                </button>
                <button className="btn" aria-label={t('games.moveDown')} onClick={() => pan(0, 15)}>
                  ↓
                </button>
                <button className="btn" aria-label={t('games.moveRight')} onClick={() => pan(15, 0)}>
                  →
                </button>
              </>
            )}
            <button type="button" className="btn small" onClick={triggerHint} disabled={hud.stageComplete}>
              💡 {t('games.things.hintBtn')} <small className="tile-cost">−{THINGS_HINT_COST}</small>
            </button>
            <RoundButton />
          </div>

          <div className="things-targets" role="list" aria-label={t('games.things.findList')}>
            {hud.targets.map((tg) => {
              const left = tg.total - tg.found;
              return (
                <div key={tg.kind} className="things-target-chip" role="listitem" data-kind={tg.kind}>
                  <ThingBadge kind={tg.kind} palette={activeVis.palette} />
                  <span className="things-target-name">{t(`games.things.items.${tg.kind}`)}</span>
                  {left > 1 && (
                    <span key={left} className="things-target-count">
                      ×{left}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {flights.map((f) => (
            <span
              key={f.id}
              className="things-flight"
              aria-hidden
              style={{ left: f.x, top: f.y, '--dx': `${f.dx}px`, '--dy': `${f.dy}px`, '--s': f.scale } as CSSProperties}
            >
              <span>
                <ThingBadge kind={f.kind} palette={activeVis.palette} />
              </span>
            </span>
          ))}
        </>
      )}

      <div
        className={`game-stage paddle-stage things-stage ${hud.zoomed ? 'is-zoomed' : ''}`}
        ref={wrapRef}
        onPointerDown={onStageDown}
        onPointerMove={onStageMove}
        onPointerUp={onStageUp}
        onPointerCancel={() => {
          dragRef.current.id = null;
        }}
      >
        <canvas
          ref={canvasRef}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.things.name')}
        />

        {!started && (
          <GameStart
            gameId="things"
            player={player}
            recordKey={BOARD}
            hint={t('games.things.hint')}
            onStart={() => {
              const fresh = newThingsGame(1, Math.random, randomFirst());
              gameRef.current = fresh;
              foundAt.current = nowMs();
              syncHud(fresh, false, false);
              setStarted(true);
            }}
            theme={
              <GameThemePicker
                value={themes.things}
                onChange={(things) => updateGamesThemes({ things })}
                options={THINGS_THEMES.map((id) => ({
                  id,
                  label: t(`games.things.themes.${id}`),
                  colors: THINGS_THEME_SWATCHES[id],
                }))}
              />
            }
          />
        )}

        {hud.stageComplete && started && (
          <Result
            won
            interim={!last}
            icon={last ? undefined : '✨'}
            title={last ? t('games.things.roundDone') : t('games.things.stageClear', { shape: t(`games.things.shapes.${hud.silhouette}`) })}
            text={t('games.things.stageBonus', { n: 250 * hud.stage })}
            stats={[
              { label: t('games.things.pictures'), value: `${hud.stage}/${THINGS_PICTURES}` },
              { label: t('games.stats.score'), value: String(hud.score), highlight: true },
              { label: t('games.things.foundTotal'), value: String(hud.totalFound) },
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
            ]}
            record={hud.record}
            nextLabel={last ? undefined : `${t('games.things.nextPicture')} →`}
            onNext={last ? undefined : nextPicture}
            onAgain={() => restart(false)}
          />
        )}
      </div>
    </div>
  );
}
