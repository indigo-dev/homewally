import { useGameClock, useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as RPointerEvent,
} from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  HAND,
  MISS_COST,
  THINGS_HINT_COST,
  THINGS_MODES,
  THINGS_PICTURES,
  advanceThingsStage,
  newThingsGame,
  nudge,
  quickBonus,
  requestHint,
  rummage,
  tapThing,
  visibleTargets,
  type CollageItem,
  type SearchTarget,
  type ThingKind,
  type ThingsGame,
  type ThingsMode,
  type ToneId,
} from './logic/things';
import { drawThing, thingSprite } from './thingsArt';
import type { PictureId } from './logic/thingsPictures';
import { THINGS_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type ThingsTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const THINGS_THEME_SWATCHES: Record<ThingsTheme, [string, string]> = {
  paper: ['#fbf7ef', '#ef4444'],
  linen: ['#ece2d0', '#d97706'],
  midnight: ['#0f172a', '#38bdf8'],
  pastel: ['#fce7f3', '#a855f7'],
};

/** The stage stays calm: all the colour comes from the things. */
const THINGS_VISUALS: Record<ThingsTheme, { bgTop: string; bgBot: string }> = {
  paper: { bgTop: '#fffdf8', bgBot: '#f8f0e2' },
  linen: { bgTop: '#efe3cf', bgBot: '#e4d3b8' },
  midnight: { bgTop: '#141d38', bgBot: '#1c1a47' },
  pastel: { bgTop: '#fdeef6', bgBot: '#e2f9fb' },
};
const LID_SHADOW = 'rgba(15, 23, 42, 0.5)';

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

const BADGE = 34;
/** The very same drawing as in the picture, for the list of things to find. */
const ThingBadge = memo(function ThingBadge({ kind, tone }: { kind: ThingKind; tone: ToneId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { cw } = canvasScale(BADGE, BADGE);
    const sprite = thingSprite(kind, tone, cw);
    el.width = el.height = cw;
    el.getContext('2d')?.drawImage(sprite, 0, 0);
    releaseCanvas(sprite);
    return () => releaseCanvas(el);
  }, [kind, tone]);
  return <canvas ref={ref} className="things-badge-canvas" style={{ width: BADGE, height: BADGE }} aria-hidden />;
});

/** a found thing on its way up into the search bar, in pixels of the game box */
interface Flight {
  id: number;
  kind: ThingKind;
  tone: ToneId;
  x: number;
  y: number;
  dx: number;
  dy: number;
  scale: number;
}
const BOARD = 'things3';
const FLIGHT_MS = 520;
/** after the last find the picture stays for a moment: the light goes on */
const FINALE_MS = 1300;
const LIGHT = 21;
const LAMP = 13;
const NIGHT = '#060818';

interface Hud {
  stage: number;
  mode: ThingsMode;
  picture: PictureId;
  score: number;
  combo: number;
  stageFound: number;
  stageGoal: number;
  totalFound: number;
  stageComplete: boolean;
  record: boolean;
  targets: SearchTarget[];
}
const hudOf = (g: ThingsGame): Hud => ({
  stage: g.stage,
  mode: g.mode,
  picture: g.picture,
  score: g.score,
  combo: g.combo,
  stageFound: g.stageFound,
  stageGoal: g.stageGoal,
  totalFound: g.totalFound,
  stageComplete: g.stageComplete,
  record: false,
  targets: visibleTargets(g),
});

interface Light {
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** what has been found keeps glowing */
  lamps: { x: number; y: number; age: number }[];
  /** 0 = night, 1 = the light is on */
  day: number;
}
const lightAt = (g: ThingsGame): Light => ({ x: g.w / 2, y: g.h / 2, toX: g.w / 2, toY: g.h / 2, lamps: [], day: 0 });

/** Find the little things in three big pictures made of them: by eye, by torchlight and by rummaging. */
export function LittleThings({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const [first] = useState(() => newThingsGame());
  const gameRef = useRef<ThingsGame>(first);
  const [hud, setHud] = useState<Hud>(() => hudOf(first));
  const [cue, setCue] = useState(false);

  const themes = useGamesThemes();
  const vis = THINGS_VISUALS[themes.things];
  const records = useRecords();
  const best = records[BOARD]?.[player];

  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<{ sparks: Spark[]; rings: Ring[]; pops: PopText[]; time: number }>({ sparks: [], rings: [], pops: [], time: 0 });
  const lightRef = useRef<Light>(lightAt(first));
  const dragRef = useRef({ id: -1, startX: 0, startY: 0, x: 0, y: 0, moved: false, inDark: false });

  // the picture is drawn once and only again when something in it has changed
  const pileRef = useRef<HTMLCanvasElement | null>(null);
  const nightRef = useRef<HTMLCanvasElement | null>(null);
  const sprites = useRef(new Map<string, HTMLCanvasElement>());
  const dirty = useRef(true);
  const fontRef = useRef('system-ui, sans-serif');

  const [flights, setFlights] = useState<Flight[]>([]);
  const flightSeq = useRef(0);
  const timers = useRef(new Set<number>());
  const later = (ms: number, act: () => void) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      act();
    }, ms);
    timers.current.add(id);
  };
  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current.clear();
  };

  const last = hud.stage >= THINGS_PICTURES;
  const paused = useRound(started, hud.stageComplete);
  const { now: nowMs } = useGameClock(paused);
  const foundAt = useRef(0);
  useLiveScore(started ? BOARD : null, hud.score);

  const dropSprites = useCallback(() => {
    sprites.current.forEach((c) => releaseCanvas(c));
    sprites.current.clear();
    dirty.current = true;
  }, []);
  useLayoutEffect(() => {
    if (wrapRef.current) fontRef.current = getComputedStyle(wrapRef.current).fontFamily || fontRef.current;
    dropSprites();
  }, [vis, size.width, size.height, wrapRef, dropSprites]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const pending = timers.current;
    return () => {
      pending.forEach((id) => window.clearTimeout(id));
      releaseCanvas(canvas);
      releaseCanvas(pileRef.current);
      releaseCanvas(nightRef.current);
      dropSprites();
    };
  }, [dropSprites]);

  /** The picture fills the stage; if the screen is turned during a round it is fitted into it. */
  const view = useCallback(() => {
    const g = gameRef.current;
    const s = Math.max(0.1, Math.min(size.width / g.w, size.height / g.h));
    return { s, ox: (size.width - g.w * s) / 2, oy: (size.height - g.h * s) / 2 };
  }, [size.width, size.height]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || size.width <= 0 || size.height <= 0) return;
    const { dpr, cw, ch } = canvasScale(size.width, size.height);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      dirty.current = true;
    }
    const g = gameRef.current;
    const { s, ox, oy } = view();
    const toWorld = (c: CanvasRenderingContext2D) => c.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);

    const pile = (pileRef.current ??= document.createElement('canvas'));
    if (dirty.current || pile.width !== cw || pile.height !== ch) {
      dirty.current = false;
      if (pile.width !== cw || pile.height !== ch) {
        pile.width = cw;
        pile.height = ch;
      }
      const pc = pile.getContext('2d');
      if (!pc) return;
      pc.setTransform(1, 0, 0, 1, 0, 0);
      const bg = pc.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, vis.bgTop);
      bg.addColorStop(1, vis.bgBot);
      pc.fillStyle = bg;
      pc.fillRect(0, 0, cw, ch);
      for (const item of g.items) {
        if (item.loose) continue;
        toWorld(pc);
        pc.translate(item.x, item.y);
        pc.rotate(item.rot);
        // what has been found leaves a trace, and once everything is found the picture is whole again
        pc.globalAlpha = item.found && !g.stageComplete ? 0.16 : 1;
        drawThing(pc, item.kind, item.r, item.tone, Math.min(0.6, 25 / (item.r * s * dpr)));
      }
      pc.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(pile, 0, 0);
    // what lies on top moves, so it is drawn from finished little pictures
    for (const item of g.items) {
      if (!item.loose) continue;
      const key = String(item.id);
      let sprite = sprites.current.get(key);
      if (!sprite) sprites.current.set(key, (sprite = thingSprite(item.kind, item.tone, Math.ceil(2.4 * item.r * s * dpr), LID_SHADOW)));
      toWorld(ctx);
      ctx.translate(item.x, item.y);
      ctx.rotate(item.rot);
      ctx.drawImage(sprite, -1.2 * item.r, -1.2 * item.r, 2.4 * item.r, 2.4 * item.r);
    }
    toWorld(ctx);

    const fx = fxRef.current;
    const light = lightRef.current;
    if (g.mode === 'dark' && light.day < 1) {
      // the night lies over everything; the torch and the lamps of the things found cut holes into it
      const night = (nightRef.current ??= document.createElement('canvas'));
      const nw = Math.max(1, Math.round(size.width / 3));
      const nh = Math.max(1, Math.round(size.height / 3));
      if (night.width !== nw || night.height !== nh) {
        night.width = nw;
        night.height = nh;
      }
      const nc = night.getContext('2d');
      if (nc) {
        nc.setTransform(1, 0, 0, 1, 0, 0);
        nc.globalCompositeOperation = 'source-over';
        nc.clearRect(0, 0, nw, nh);
        nc.fillStyle = NIGHT;
        nc.fillRect(0, 0, nw, nh);
        nc.globalCompositeOperation = 'destination-out';
        nc.setTransform(s / 3, 0, 0, s / 3, ox / 3, oy / 3);
        const hole = (x: number, y: number, r: number, strength: number) => {
          const grad = nc.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(0,0,0,${strength})`);
          grad.addColorStop(0.62, `rgba(0,0,0,${strength * 0.94})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          nc.fillStyle = grad;
          nc.beginPath();
          nc.arc(x, y, r, 0, Math.PI * 2);
          nc.fill();
        };
        hole(light.x, light.y, LIGHT, 1);
        for (const lamp of light.lamps) hole(lamp.x, lamp.y, LAMP * Math.min(1, lamp.age * 3), 0.72);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = (1 - light.day) * 0.985;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(night, 0, 0, cw, ch);
      ctx.globalAlpha = 1;
      toWorld(ctx);
      // warm glow
      const warm = (x: number, y: number, r: number, a: number) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(255, 214, 120, ${a * (1 - light.day)})`);
        grad.addColorStop(1, 'rgba(255, 214, 120, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      warm(light.x, light.y, LIGHT, 0.2);
      for (const lamp of light.lamps) warm(lamp.x, lamp.y, LAMP, 0.5);
    }

    const hinted = g.hintItemId === null ? undefined : g.items.find((it) => it.id === g.hintItemId);
    if (hinted) {
      const pulse = 1 + Math.sin(fx.time * 6) * 0.14;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hinted.x, hinted.y, (hinted.r + 2.4) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    for (const r of fx.rings) {
      const p = r.age / r.dur;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.5 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.5 + r.maxR * p, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const sp of fx.sparks) {
      const a = Math.max(0, 1 - sp.age / sp.dur);
      ctx.globalAlpha = a;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * a, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const pop of fx.pops) {
      const p = pop.age / pop.dur;
      ctx.globalAlpha = Math.max(0, 1 - p * p);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.max(5.4, 19 / s)}px ${fontRef.current}`;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(pop.text, pop.x, pop.y - p * 7);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - p * 7);
    }
    ctx.globalAlpha = 1;
  }, [view, vis, size.width, size.height]);

  // resting pictures cost nothing: a frame is only drawn when something moves
  useEffect(() => {
    if (!started) return;
    draw();
    if (paused) {
      dragRef.current.id = -1;
      return;
    }
    let raf = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - before) / 1000));
      before = now;
      const fx = fxRef.current;
      const light = lightRef.current;
      const g = gameRef.current;
      fx.time += dt;
      let moving = dirty.current || g.hintItemId !== null || fx.sparks.length + fx.rings.length + fx.pops.length > 0;
      if (g.mode === 'dark') {
        const k = 1 - Math.exp(-16 * dt);
        if (Math.hypot(light.toX - light.x, light.toY - light.y) > 0.05) {
          light.x += (light.toX - light.x) * k;
          light.y += (light.toY - light.y) * k;
          moving = true;
        }
        for (const lamp of light.lamps) {
          if (lamp.age < 1) moving = true;
          lamp.age += dt;
        }
        if (g.stageComplete && light.day < 1) {
          light.day = Math.min(1, light.day + dt * 1.3);
          moving = true;
        }
      }
      for (const sp of fx.sparks) {
        sp.age += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 28 * dt;
      }
      for (const r of fx.rings) r.age += dt;
      for (const pop of fx.pops) pop.age += dt;
      fx.sparks = fx.sparks.filter((sp) => sp.age < sp.dur);
      fx.rings = fx.rings.filter((r) => r.age < r.dur);
      fx.pops = fx.pops.filter((pop) => pop.age < pop.dur);
      if (moving) draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, started, draw]);

  const toWorldPoint = (clientX: number, clientY: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    const { s, ox, oy } = view();
    return { x: (clientX - (rect?.left ?? 0) - ox) / s, y: (clientY - (rect?.top ?? 0) - oy) / s };
  };

  /** shows a new picture from its beginning */
  const show = (g: ThingsGame) => {
    clearTimers();
    gameRef.current = g;
    fxRef.current = { sparks: [], rings: [], pops: [], time: 0 };
    lightRef.current = lightAt(g);
    dropSprites();
    dirty.current = true;
    foundAt.current = nowMs();
    setFlights([]);
    setHud(hudOf(g));
    setCue(true);
    later(5200, () => setCue(false));
  };
  // only now is it known how much room there is: the picture gets the shape of the stage
  const open = useRef(show);
  const touched = useRef(false);
  useLayoutEffect(() => {
    open.current = show;
  });
  useLayoutEffect(() => {
    touched.current = false;
    const rect = started ? wrapRef.current?.getBoundingClientRect() : undefined;
    if (rect) open.current(newThingsGame(rect.width / rect.height));
  }, [started, wrapRef]);
  // the bars around the stage may still settle: as long as nothing has been touched, the picture follows
  useLayoutEffect(() => {
    if (!started || touched.current || size.width <= 0 || size.height <= 0) return;
    const g = gameRef.current;
    const aspect = size.width / size.height;
    if (g.stage === 1 && Math.abs(g.w / g.h / aspect - 1) > 0.02) open.current(newThingsGame(aspect));
  }, [started, size.width, size.height]);

  const triggerHint = () => {
    // a hint that is still glowing need not be bought again
    if (!started || gameRef.current.stageComplete || gameRef.current.hintItemId !== null) return;
    const { game, item } = requestHint(gameRef.current);
    if (!item) return;
    touched.current = true;
    gameRef.current = game;
    playSound('gameOrb', { pitch: 1.05 });
    haptic('tap');
    lightRef.current.toX = item.x;
    lightRef.current.toY = item.y;
    fxRef.current.pops.push({ x: item.x, y: Math.max(12, item.y - 8), text: `−${THINGS_HINT_COST}`, color: '#fda4af', age: 0, dur: 0.9 });
    setHud((cur) => ({ ...hudOf(game), targets: cur.targets }));
  };

  /** The thing leaves the picture and lands on its card in the search bar. */
  const fly = (item: CollageItem) => {
    const box = boxRef.current?.getBoundingClientRect();
    const stage = wrapRef.current?.getBoundingClientRect();
    const chip = boxRef.current?.querySelector(`[data-kind="${item.kind}"] canvas`)?.getBoundingClientRect();
    if (!box || !stage || !chip) return;
    const { s, ox, oy } = view();
    const x = stage.left + ox + item.x * s - box.left;
    const y = stage.top + oy + item.y * s - box.top;
    const flight = {
      id: ++flightSeq.current,
      kind: item.kind,
      tone: item.tone,
      x,
      y,
      dx: chip.left + chip.width / 2 - box.left - x,
      dy: chip.top + chip.height / 2 - box.top - y,
      scale: Math.max(1, (2.4 * item.r * s) / BADGE),
    };
    setFlights((f) => [...f, flight]);
  };

  const sparkle = (x: number, y: number, n: number) => {
    const colors = ['#facc15', '#22c55e', '#38bdf8', '#f472b6'];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.3;
      const sp = 18 + Math.random() * 24;
      fxRef.current.sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 6,
        color: colors[i % colors.length],
        r: 1.4,
        age: 0,
        dur: 0.45 + Math.random() * 0.3,
      });
    }
  };

  const moveLight = (x: number, y: number) => {
    const g = gameRef.current;
    if (g.mode !== 'dark') return;
    lightRef.current.toX = Math.max(0, Math.min(g.w, x));
    lightRef.current.toY = Math.max(0, Math.min(g.h, y));
  };

  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started || gameRef.current.stageComplete || dragRef.current.id >= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touched.current = true;
    const pt = toWorldPoint(e.clientX, e.clientY);
    const light = lightRef.current;
    // a tap into the dark only brings the light there: nobody can be blamed for what cannot be seen
    const inDark = gameRef.current.mode === 'dark' && Math.hypot(light.x - pt.x, light.y - pt.y) > LIGHT * 0.85;
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: pt.x, y: pt.y, moved: false, inDark };
    moveLight(pt.x, pt.y);
    setCue(false);
  };

  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started) return;
    const d = dragRef.current;
    const pt = toWorldPoint(e.clientX, e.clientY);
    if (d.id !== e.pointerId) {
      // with a mouse the light simply follows
      if (d.id < 0 && e.pointerType === 'mouse') moveLight(pt.x, pt.y);
      return;
    }
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 9) d.moved = true;
    moveLight(pt.x, pt.y);
    if (d.moved && gameRef.current.mode === 'dig') {
      // a quick swipe is a chain of small ones
      const dx = pt.x - d.x;
      const dy = pt.y - d.y;
      const steps = Math.min(12, Math.ceil(Math.hypot(dx, dy) / HAND));
      let g = gameRef.current;
      for (let i = 1; i <= steps; i++) g = rummage(g, d.x + (dx * i) / steps, d.y + (dy * i) / steps, dx / steps, dy / steps);
      gameRef.current = g;
      dirty.current = true;
    }
    d.x = pt.x;
    d.y = pt.y;
  };

  const onStageUp = (e: RPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d.id !== e.pointerId) return;
    d.id = -1;
    if (d.moved || d.inDark || !started || gameRef.current.stageComplete) return;

    const pt = toWorldPoint(e.clientX, e.clientY);
    const seconds = (nowMs() - foundAt.current) / 1000;
    const res = tapThing(gameRef.current, pt.x, pt.y, seconds);
    gameRef.current = res.game;
    const fx = fxRef.current;

    if (res.kind === 'miss') {
      // whoever cannot swipe digs by tapping
      gameRef.current = nudge(res.game, pt.x, pt.y);
      dirty.current = true;
      playSound('gameError', { pitch: 0.92 });
      haptic('tap');
      fx.rings.push({ x: pt.x, y: pt.y, color: '#f43f5e', age: 0, dur: 0.35, maxR: 7 });
      fx.pops.push({ x: pt.x, y: Math.max(12, pt.y - 4), text: `−${MISS_COST}`, color: '#fda4af', age: 0, dur: 0.7 });
      setHud((cur) => ({ ...hudOf(res.game), targets: cur.targets }));
      return;
    }

    const { item, game, stageComplete } = res;
    foundAt.current = nowMs();
    dirty.current = true;
    fly(item);
    playSound('gameMatch', { pitch: 1.05 + Math.min(0.4, game.combo * 0.05) });
    haptic('match');
    sparkle(item.x, item.y, 12);
    if (game.mode === 'dark') lightRef.current.lamps.push({ x: item.x, y: item.y, age: 0 });
    fx.rings.push({ x: item.x, y: item.y, color: '#22c55e', age: 0, dur: 0.4, maxR: item.r + 6 });
    fx.pops.push({
      x: item.x,
      y: Math.max(14, item.y - item.r),
      text: `${quickBonus(seconds) >= 50 ? '⚡' : ''}+${res.points}${game.combo >= 3 ? ` · ${game.combo}×` : ''}`,
      color: '#fde047',
      age: 0,
      dur: 0.9,
    });

    const record = stageComplete && game.stage >= THINGS_PICTURES && submitResult(BOARD, player, game.score, false);
    // the bar still shows what is on its way up
    setHud((cur) => ({ ...hudOf(game), targets: cur.targets, stageComplete: false }));
    later(FLIGHT_MS, () => {
      setFlights((f) => f.slice(1));
      playSound('gameHit', { pitch: 1.25 });
      setHud({ ...hudOf(gameRef.current), stageComplete: false });
      if (stageComplete) for (let i = 0; i < 5; i++) sparkle(game.w * (0.1 + i * 0.2), game.h * (0.3 + Math.random() * 0.4), 14);
    });
    if (stageComplete) later(FINALE_MS, () => setHud({ ...hudOf(gameRef.current), record }));
  };

  const nextPicture = () => {
    playSound('gameStart');
    haptic('tap');
    show(advanceThingsStage(gameRef.current));
  };

  const next = THINGS_MODES[hud.stage % THINGS_MODES.length];

  return (
    <div ref={boxRef} className={`game things ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <>
          <div className="game-bar">
            <span className="game-stat big">{t(`games.things.modes.${hud.mode}`)}</span>
            <span className="game-stat muted">
              {t('games.things.picture', { n: hud.stage, total: THINGS_PICTURES })} · {hud.stageFound}/{hud.stageGoal}
            </span>
            <span className="game-stat">{t('games.gems.score', { n: hud.score })}</span>
            {hud.combo >= 2 && <span className="game-power p-pierce">{hud.combo}×</span>}
            <span className="game-spacer" />
            <button type="button" className="btn small things-hint" onClick={triggerHint} disabled={hud.stageComplete}>
              💡 {t('games.things.hintBtn')} <small className="tile-cost">−{THINGS_HINT_COST}</small>
            </button>
            <RoundButton />
          </div>

          <div className="things-targets" role="list" aria-label={t('games.things.findList')}>
            {hud.targets.map((tg) => {
              const left = tg.total - tg.found;
              return (
                <div key={tg.kind} className="things-target-chip" role="listitem" data-kind={tg.kind}>
                  <ThingBadge kind={tg.kind} tone={tg.tone} />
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
                <ThingBadge kind={f.kind} tone={f.tone} />
              </span>
            </span>
          ))}
        </>
      )}

      <div
        className={`game-stage paddle-stage things-stage is-${hud.mode}`}
        ref={wrapRef}
        onPointerDown={onStageDown}
        onPointerMove={onStageMove}
        onPointerUp={onStageUp}
        onPointerCancel={() => {
          dragRef.current.id = -1;
        }}
      >
        <canvas
          ref={canvasRef}
          className="paddle-canvas"
          style={{ width: size.width, height: size.height }}
          aria-label={t('games.things.name')}
        />
        {started && cue && !hud.stageComplete && (
          <div className="flappy-tap-cue" key={hud.stage}>
            <span>{t(`games.things.cues.${hud.mode}`)}</span>
          </div>
        )}

        {!started && (
          <GameStart
            gameId="things"
            player={player}
            recordKey={BOARD}
            hint={t('games.things.hint')}
            onStart={() => setStarted(true)}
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
            title={last ? t('games.things.roundDone') : t(`games.things.pictureNames.${hud.picture}`)}
            text={t('games.things.stageBonus', { n: 250 * hud.stage })}
            stats={[
              { label: t('games.things.pictures'), value: `${hud.stage}/${THINGS_PICTURES}` },
              { label: t('games.stats.score'), value: String(hud.score), highlight: true },
              { label: t('games.things.foundTotal'), value: String(hud.totalFound) },
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
            ]}
            record={hud.record}
            nextLabel={last ? undefined : `${t(`games.things.modes.${next}`)} →`}
            onNext={last ? undefined : nextPicture}
            onAgain={() => {
              clearTimers();
              setStarted(false);
              playSound('gameSelect');
              haptic('tap');
            }}
          />
        )}
      </div>
    </div>
  );
}
