import { useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  BALL_R,
  BALL_SAVER_POS,
  FLIPPER_LEFT_PIVOT,
  FLIPPER_LEN,
  FLIPPER_R_BASE,
  FLIPPER_R_TIP,
  FLIPPER_RIGHT_PIVOT,
  LANE_WALL_X,
  PINBALL_H,
  PINBALL_W,
  PLUNGER_REST_Y,
  PLUNGER_X,
  SPINNER_POS,
  TABLE_WALLS,
  hasLaneBall,
  hasWaitingBall,
  launchPlunger,
  newPinballGame,
  nudgeTable,
  pullPlunger,
  stepPinball,
  type MissionKind,
  type PinballEvent,
  type PinballGame,
} from './logic/pinball';
import { PINBALL_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type PinballTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const PINBALL_THEME_SWATCHES: Record<PinballTheme, [string, string]> = {
  arcade: ['#11162b', '#f97316'],
  neon: ['#060916', '#22d3ee'],
  cosmic: ['#160b34', '#facc15'],
  sunset: ['#2b102c', '#fb7185'],
};

interface PinballVisual {
  bg: string;
  deckTop: string;
  deckBot: string;
  grid: string;
  rail: string;
  guide: string;
  slingshot: string;
  flipper: string;
  flipperTrim: string;
  ball: string;
  ballTrail: string;
  accents: readonly string[];
  saver: string;
}

const PINBALL_VISUALS: Record<PinballTheme, PinballVisual> = {
  arcade: {
    bg: '#0c1020',
    deckTop: '#162040',
    deckBot: '#0f1428',
    grid: 'rgba(255,255,255,0.045)',
    rail: '#e2e8f0',
    guide: '#60a5fa',
    slingshot: '#f97316',
    flipper: '#f97316',
    flipperTrim: '#fff7ed',
    ball: '#f8fafc',
    ballTrail: '#38bdf8',
    accents: ['#f43f5e', '#f59e0b', '#0ea5e9', '#10b981', '#a855f7'],
    saver: '#10b981',
  },
  neon: {
    bg: '#04060f',
    deckTop: '#0b1228',
    deckBot: '#050814',
    grid: 'rgba(34,211,238,0.075)',
    rail: '#22d3ee',
    guide: '#a855f7',
    slingshot: '#ec4899',
    flipper: '#22d3ee',
    flipperTrim: '#ecfeff',
    ball: '#f5f3ff',
    ballTrail: '#ec4899',
    accents: ['#ec4899', '#22d3ee', '#a855f7', '#4ade80', '#facc15'],
    saver: '#4ade80',
  },
  cosmic: {
    bg: '#0b061d',
    deckTop: '#1c1042',
    deckBot: '#0d0724',
    grid: 'rgba(196,181,253,0.06)',
    rail: '#c4b5fd',
    guide: '#38bdf8',
    slingshot: '#facc15',
    flipper: '#facc15',
    flipperTrim: '#fefce8',
    ball: '#ffffff',
    ballTrail: '#a78bfa',
    accents: ['#facc15', '#38bdf8', '#f472b6', '#34d399', '#c084fc'],
    saver: '#34d399',
  },
  sunset: {
    bg: '#1c0a1f',
    deckTop: '#361439',
    deckBot: '#1f0b24',
    grid: 'rgba(251,146,60,0.065)',
    rail: '#fde68a',
    guide: '#fb7185',
    slingshot: '#fbbf24',
    flipper: '#fb7185',
    flipperTrim: '#fff1f2',
    ball: '#fffbeb',
    ballTrail: '#fb923c',
    accents: ['#fb7185', '#fbbf24', '#f97316', '#c084fc', '#38bdf8'],
    saver: '#34d399',
  },
};

/** how far (in table units) the plunger can be drawn back */
const PULL_WAY = 26;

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

/** Arcade Pinball (Flipper) with true sub-stepped physics, 4 cabinet designs, progressive stages & Multiball! */
export function Pinball({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const gameRef = useRef<PinballGame>(newPinballGame());
  const [hud, setHud] = useState(() => ({
    level: 1,
    score: 0,
    ballsLeft: 3,
    multiplier: 1,
    combo: 0,
    ballSaver: true,
    waiting: true,
    targetsLeft: 4,
    targetsTotal: 4,
    multiball: false,
    over: false,
    record: false,
    maxCombo: 0,
    targetsCleared: 0,
    mission: 'bumper' as MissionKind,
    missionCount: 0,
    missionGoal: 1,
  }));

  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<{ sparks: Spark[]; rings: Ring[]; pops: PopText[]; banner: { text: string; color: string; age: number } | null }>({
    sparks: [],
    rings: [],
    pops: [],
    banner: null,
  });

  // Track independent multi-touch pointers and keyboard states cleanly
  const inputRef = useRef({
    keyLeft: false,
    keyRight: false,
    keyLaunch: false,
    btnLeft: false,
    btnRight: false,
    btnLaunch: false,
    touchLeftIds: new Set<number>(),
    touchRightIds: new Set<number>(),
    touchLaneId: null as number | null,
    /** where the finger took hold of the plunger, and whether it has pulled at all */
    laneY: 0,
    lanePulled: false,
    /** how far, 0..1; the spring takes it up as soon as the ball rests */
    lanePull: 0,
  });

  const themes = useGamesThemes();
  const themeRef = useRef<PinballVisual & { font: string }>({
    ...PINBALL_VISUALS[themes.pinball],
    font: 'system-ui, sans-serif',
  });
  const records = useRecords();
  const best = records.pinball?.[player];

  const paused = useRound(started, hud.over);
  useLiveScore(started ? 'pinball' : null, hud.score);
  useEffect(() => {
    const el = canvasRef.current;
    return () => releaseCanvas(el);
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    const css = c ? getComputedStyle(c) : null;
    themeRef.current = {
      ...PINBALL_VISUALS[themes.pinball],
      font: css?.fontFamily || 'system-ui, sans-serif',
    };
  }, [themes.pinball, size.width, size.height, hud.over]);

  const syncHud = useCallback((g: PinballGame, record = false) => {
    const next = {
      level: g.level,
      score: g.score,
      ballsLeft: g.ballsLeft,
      multiplier: g.multiplier,
      combo: g.combo,
      ballSaver: g.ballSaver > 0,
      waiting: hasWaitingBall(g),
      targetsLeft: g.targets.filter((tg) => !tg.hit).length,
      targetsTotal: g.targets.length,
      multiball: g.balls.length > 1,
      over: g.over,
      record,
      maxCombo: g.maxCombo,
      targetsCleared: g.targetsCleared,
      mission: g.mission.kind,
      missionCount: g.mission.count,
      missionGoal: g.mission.goal,
    };
    setHud((prev) =>
      prev.level === next.level &&
      prev.score === next.score &&
      prev.ballsLeft === next.ballsLeft &&
      prev.multiplier === next.multiplier &&
      prev.combo === next.combo &&
      prev.ballSaver === next.ballSaver &&
      prev.waiting === next.waiting &&
      prev.targetsLeft === next.targetsLeft &&
      prev.targetsTotal === next.targetsTotal &&
      prev.multiball === next.multiball &&
      prev.over === next.over &&
      prev.record === next.record &&
      prev.maxCombo === next.maxCombo &&
      prev.targetsCleared === next.targetsCleared &&
      prev.mission === next.mission &&
      prev.missionCount === next.missionCount &&
      prev.missionGoal === next.missionGoal
        ? prev
        : next,
    );
  }, []);

  const geometry = useCallback(() => {
    const padX = 12;
    const padY = 10;
    const availW = Math.max(100, size.width - padX * 2);
    const availH = Math.max(160, size.height - padY * 2);
    const s = Math.min(availW / PINBALL_W, availH / PINBALL_H);
    const ox = (size.width - PINBALL_W * s) / 2;
    const oy = (size.height - PINBALL_H * s) / 2;
    return { s, ox, oy };
  }, [size.width, size.height]);

  const spawnSparks = (x: number, y: number, color: string, count = 8) => {
    const fx = fxRef.current;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 22 + Math.random() * 44;
      fx.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, color, age: 0, dur: 0.34 + Math.random() * 0.2 });
    }
    if (fx.sparks.length > 90) fx.sparks.splice(0, fx.sparks.length - 90);
  };

  const spawnRing = (x: number, y: number, color: string, maxR = 13) => {
    fxRef.current.rings.push({ x, y, color, age: 0, dur: 0.36, maxR });
  };

  const spawnPop = (x: number, y: number, text: string, color: string, big = false) => {
    const fx = fxRef.current;
    fx.pops.push({ x, y, text, color, age: 0, dur: big ? 1.1 : 0.72, big });
    if (fx.pops.length > 16) fx.pops.shift();
  };

  const handleEvents = useCallback((events: PinballEvent[]) => {
    const vis = themeRef.current;
    for (const ev of events) {
      switch (ev.kind) {
        case 'flipper':
          playSound('gameWall', { pitch: ev.side === 'left' ? 1.15 : 1.24 });
          haptic('tap');
          break;
        case 'launch':
          playSound('gameLaser', { pitch: 1.05 });
          haptic('hit');
          break;
        case 'bumper': {
          const c = vis.accents[ev.colorIdx % vis.accents.length];
          spawnSparks(ev.x, ev.y, c, 10);
          spawnRing(ev.x, ev.y, c, 14);
          spawnPop(ev.x, ev.y - 6, `+${ev.points}`, c);
          playSound('gameHit', { pitch: Math.min(1.7, 0.96 + ev.combo * 0.08) });
          haptic('hit');
          break;
        }
        case 'slingshot':
          spawnSparks(ev.x, ev.y, vis.slingshot, 7);
          spawnPop(ev.x, ev.y - 4, `+${ev.points}`, vis.slingshot);
          playSound('gameHit', { pitch: 1.32 });
          haptic('tap');
          break;
        case 'target': {
          const c = vis.accents[ev.colorIdx % vis.accents.length];
          spawnSparks(ev.x, ev.y, c, 12);
          spawnRing(ev.x, ev.y, c, 15);
          spawnPop(ev.x, ev.y - 4, `+${ev.points}`, c, true);
          playSound('gameMatch', { pitch: 1.05 + (4 - Math.min(4, ev.remaining)) * 0.08 });
          haptic('match');
          break;
        }
        case 'rollover':
          spawnSparks(ev.x, ev.y, vis.saver, ev.allLit ? 16 : 6);
          if (ev.allLit) {
            spawnPop(45.5, 28, `${ev.mult}× · 🛡`, vis.saver, true);
            fxRef.current.banner = { text: t('games.pinball.multiplierUp', { n: ev.mult }), color: vis.saver, age: 0 };
            playSound('gamePowerup');
            haptic('match');
          } else {
            playSound('gameSelect', { pitch: 1.25 });
            haptic('tap');
          }
          break;
        case 'spinner':
          spawnSparks(ev.x, ev.y, vis.guide, 6);
          spawnPop(ev.x + 6, ev.y, `+${ev.points}`, vis.guide);
          playSound('gameOrb', { pitch: 1.2 });
          haptic('tap');
          break;
        case 'mission':
          spawnSparks(45.5, 96, '#facc15', 22);
          spawnRing(45.5, 96, '#facc15', 26);
          fxRef.current.banner = { text: t('games.pinball.missionDone', { n: ev.bonus }), color: '#facc15', age: 0 };
          playSound('gameCombo', { pitch: 1.1 });
          haptic('combo');
          break;
        case 'stageClear':
          spawnSparks(45.5, 52, '#facc15', 24);
          spawnRing(45.5, 52, '#facc15', 30);
          fxRef.current.banner = {
            text: ev.multiball ? t('games.pinball.stageMultiball', { n: ev.level }) : t('games.pinball.stageBanner', { n: ev.level }),
            color: '#facc15',
            age: 0,
          };
          spawnPop(45.5, 68, `+${ev.bonus}`, '#facc15', true);
          playSound(ev.multiball ? 'gameSplit' : 'gameCombo');
          haptic('match');
          break;
        case 'ballSaved':
          spawnSparks(ev.x, ev.y, vis.saver, 12);
          spawnRing(ev.x, ev.y, vis.saver, 16);
          spawnPop(45.5, 134, t('games.pinball.saved'), vis.saver, true);
          playSound('gamePowerup', { pitch: 0.92 });
          haptic('hit');
          break;
        case 'drain':
          playSound('gameError');
          haptic('error');
          break;
        case 'wall':
          playSound('gameWall', { pitch: 0.95 });
          break;
      }
    }
  }, []);

  const firePlunger = useCallback(
    (strength?: number) => {
      const g = gameRef.current;
      const charge = strength ?? (g.plungerCharge > 0.12 ? Math.max(0.55, g.plungerCharge) : 0.9);
      const res = launchPlunger(g, charge);
      gameRef.current = res.game;
      if (res.launched) {
        handleEvents([{ kind: 'launch' }]);
        syncHud(res.game);
      }
    },
    [handleEvents, syncHud],
  );

  const doNudge = useCallback((dir: -1 | 0 | 1 = 0) => {
    const res = nudgeTable(gameRef.current, dir);
    gameRef.current = res.game;
    if (res.nudged) {
      playSound('gameWall', { pitch: 0.72 });
      haptic('hit');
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
    const vis = themeRef.current;
    const fx = fxRef.current;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size.width, size.height);

    // Subtle cabinet shake on strong bumper hits or nudge
    const shakeX = g.shake > 0 ? (Math.random() - 0.5) * g.shake * 4 : 0;
    const shakeY = g.shake > 0 ? (Math.random() - 0.5) * g.shake * 4 : 0;

    ctx.translate(ox + shakeX, oy + shakeY);
    ctx.scale(s, s);

    // Cabinet playfield deck
    const deckGrad = ctx.createLinearGradient(0, 0, 0, PINBALL_H);
    deckGrad.addColorStop(0, vis.deckTop);
    deckGrad.addColorStop(1, vis.deckBot);
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.roundRect(1, 1.5, PINBALL_W - 2, PINBALL_H - 3, 10);
    ctx.fill();

    // Subtle playfield surface detail (grid + stage emblem)
    ctx.strokeStyle = vis.grid;
    ctx.lineWidth = 0.4;
    for (let x = 10; x < LANE_WALL_X; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, PINBALL_H - 6);
      ctx.stroke();
    }
    for (let y = 12; y < PINBALL_H - 6; y += 10) {
      ctx.beginPath();
      ctx.moveTo(3, y);
      ctx.lineTo(LANE_WALL_X, y);
      ctx.stroke();
    }

    // Center decorative stage watermark & combo ring
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.font = `800 13px ${vis.font}`;
    ctx.fillText(`S${g.level}`, 45.5, 96);
    if (g.multiplier > 1) {
      ctx.fillStyle = vis.saver;
      ctx.globalAlpha = 0.25;
      ctx.font = `800 9px ${vis.font}`;
      ctx.fillText(`${g.multiplier}×`, 45.5, 109);
    }
    ctx.restore();

    // The task of this table: lamps on the deck, and a slow glow around whatever has to be hit
    const { mission } = g;
    const open = mission.count < mission.goal;
    const lampGap = Math.min(4.4, 44 / mission.goal);
    for (let i = 0; i < mission.goal; i++) {
      ctx.beginPath();
      ctx.arc(45.5 + (i - (mission.goal - 1) / 2) * lampGap, 88.5, 1.25, 0, Math.PI * 2);
      ctx.fillStyle = i < mission.count ? '#facc15' : 'rgba(255,255,255,0.16)';
      ctx.fill();
    }
    if (open) {
      const marks: [number, number, number][] =
        mission.kind === 'bumper'
          ? g.bumpers.map((b) => [b.x, b.y, b.r + 2.2])
          : mission.kind === 'spinner'
            ? [[SPINNER_POS.x, SPINNER_POS.y, SPINNER_POS.r + 2]]
            : mission.kind === 'rollover'
              ? g.rollovers.map((r) => [r.x, r.y, r.r + 1.6])
              : [
                  [21, 112, 9],
                  [70, 112, 9],
                ];
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 0.8;
      ctx.globalAlpha = 0.4 + Math.sin(g.time * 4) * 0.25;
      for (const [x, y, r] of marks) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Shooter lane shaded background
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(LANE_WALL_X + 0.3, 35, PINBALL_W - LANE_WALL_X - 2, 117);

    // Plunger spring & plunger head
    const pullPx = g.plungerCharge * 10;
    const headY = PLUNGER_REST_Y + pullPx;
    ctx.strokeStyle = vis.rail;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const coils = 5;
    for (let i = 0; i <= coils; i++) {
      const cy = headY + 1 + ((159 - (headY + 1)) * i) / coils;
      const cx = PLUNGER_X + (i % 2 === 0 ? -1.8 : 1.8);
      if (i === 0) ctx.moveTo(PLUNGER_X, headY + 1);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.fillStyle = g.plungerCharge > 0.05 ? vis.slingshot : vis.flipper;
    ctx.beginPath();
    ctx.roundRect(PLUNGER_X - 2.6, headY - 1.2, 5.2, 2.8, 1);
    ctx.fill();

    // Top rollover lanes
    for (const rl of g.rollovers) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(rl.x, rl.y, rl.r, 0, Math.PI * 2);
      ctx.fillStyle = rl.lit ? vis.saver : 'rgba(255,255,255,0.1)';
      ctx.fill();
      ctx.strokeStyle = rl.lit ? '#ffffff' : vis.guide;
      ctx.lineWidth = 0.65;
      ctx.stroke();
      ctx.fillStyle = rl.lit ? '#051b11' : 'rgba(255,255,255,0.65)';
      ctx.font = `800 4.2px ${vis.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', rl.x, rl.y + 0.3);
      ctx.restore();
    }

    // Upper-left orbit spinner gate
    ctx.save();
    ctx.translate(SPINNER_POS.x, SPINNER_POS.y);
    const spinScale = Math.max(0.25, Math.abs(Math.cos(g.spinnerAngle)));
    ctx.strokeStyle = vis.guide;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4.5, 0);
    ctx.lineTo(4.5, 0);
    ctx.stroke();
    ctx.fillStyle = g.spinnerCooldown > 0 ? '#facc15' : vis.rail;
    ctx.fillRect(-3.6, -1.6 * spinScale, 7.2, 3.2 * spinScale);
    ctx.restore();

    // Static walls, guides & slingshots
    for (const w of TABLE_WALLS) {
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
      ctx.lineCap = 'round';
      if (w.kind === 'slingshot') {
        ctx.strokeStyle = vis.slingshot;
        ctx.lineWidth = 2.1;
      } else if (w.kind === 'guide') {
        ctx.strokeStyle = vis.guide;
        ctx.lineWidth = 1.3;
      } else {
        ctx.strokeStyle = vis.rail;
        ctx.lineWidth = 1.7;
      }
      ctx.stroke();
    }

    // Drop targets (stage objective!)
    for (const tg of g.targets) {
      const c = vis.accents[tg.colorIdx % vis.accents.length];
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(tg.x, tg.y, tg.w, tg.h, 1.3);
      if (tg.hit) {
        ctx.fillStyle = tg.flash > 0 ? '#ffffff' : 'rgba(255,255,255,0.12)';
        ctx.fill();
        ctx.strokeStyle = c;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = c;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Glowing pop bumpers
    for (const bm of g.bumpers) {
      const c = vis.accents[bm.colorIdx % vis.accents.length];
      const pulse = bm.lit * 1.15;
      ctx.save();
      if (bm.lit > 0.05) {
        ctx.beginPath();
        ctx.arc(bm.x, bm.y, bm.r + 2.8 + pulse, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.globalAlpha = bm.lit * 0.35;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(bm.x, bm.y, bm.r + pulse * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = bm.lit > 0.2 ? '#ffffff' : c;
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      // Inner cap
      ctx.beginPath();
      ctx.arc(bm.x, bm.y, bm.r * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = vis.deckBot;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 3.3px ${vis.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(bm.points), bm.x, bm.y + 0.2);
      ctx.restore();
    }

    // Center Ball-Saver Post (visible when ballSaver > 0)
    if (g.ballSaver > 0) {
      const blink = g.ballSaver < 2.2 ? (Math.sin(g.time * 18) > 0 ? 1 : 0.25) : 1;
      ctx.save();
      ctx.globalAlpha = blink;
      ctx.beginPath();
      ctx.arc(BALL_SAVER_POS.x, BALL_SAVER_POS.y, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = vis.saver;
      ctx.globalAlpha = blink * 0.25;
      ctx.fill();
      ctx.globalAlpha = blink;
      ctx.beginPath();
      ctx.arc(BALL_SAVER_POS.x, BALL_SAVER_POS.y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = vis.saver;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.fillStyle = '#042014';
      ctx.font = `800 3.2px ${vis.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡', BALL_SAVER_POS.x, BALL_SAVER_POS.y + 0.2);
      ctx.restore();
    }

    // Mechanical Flippers (tapered capsule geometry)
    const drawFlipper = (pivot: { x: number; y: number }, angle: number) => {
      ctx.save();
      ctx.translate(pivot.x, pivot.y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, -FLIPPER_R_BASE);
      ctx.lineTo(FLIPPER_LEN, -FLIPPER_R_TIP);
      ctx.arc(FLIPPER_LEN, 0, FLIPPER_R_TIP, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(0, FLIPPER_R_BASE);
      ctx.arc(0, 0, FLIPPER_R_BASE, Math.PI / 2, -Math.PI / 2);
      ctx.closePath();
      ctx.fillStyle = vis.flipper;
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = vis.flipperTrim;
      ctx.stroke();
      // Pivot bolt
      ctx.beginPath();
      ctx.arc(0, 0, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = vis.flipperTrim;
      ctx.fill();
      ctx.restore();
    };
    drawFlipper(FLIPPER_LEFT_PIVOT, g.leftFlipper.angle);
    drawFlipper(FLIPPER_RIGHT_PIVOT, g.rightFlipper.angle);

    // Shockwave rings
    for (const r of fx.rings) {
      const p = r.age / r.dur;
      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, 4 + p * r.maxR, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.lineWidth = 1.4 * (1 - p * 0.6);
      ctx.stroke();
      ctx.restore();
    }

    // Balls + glowing chrome trails
    for (const ball of g.balls) {
      // a waiting ball sits on the plunger and goes back with it
      const b = ball.inLane && Math.abs(ball.vy) < 4 && ball.y > 125 ? { ...ball, y: ball.y + g.plungerCharge * 10 } : ball;
      for (let i = b.trail.length - 1; i >= 0; i--) {
        const pt = b.trail[i];
        const alpha = ((b.trail.length - i) / (b.trail.length + 1)) * 0.38;
        const rad = BALL_R * (0.45 + 0.5 * ((b.trail.length - i) / b.trail.length));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = vis.ballTrail;
        ctx.globalAlpha = alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const grad = ctx.createRadialGradient(b.x - 0.9, b.y - 0.9, 0.3, b.x, b.y, BALL_R);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, vis.ball);
      grad.addColorStop(1, '#64748b');
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Sparks
    for (const sp of fx.sparks) {
      const p = sp.age / sp.dur;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(0.4, 1.35 * (1 - p)), 0, Math.PI * 2);
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating score popups
    for (const pop of fx.pops) {
      const p = pop.age / pop.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p * p);
      ctx.font = `800 ${pop.big ? 5.2 : 4.1}px ${vis.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(pop.text, pop.x + 0.4, pop.y - p * 8 + 0.4);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - p * 8);
      ctx.restore();
    }

    // Stage Clear / Multiplier banner
    if (fx.banner) {
      const p = fx.banner.age / 1.9;
      const alpha = p < 0.15 ? p / 0.15 : p > 0.75 ? (1 - p) / 0.25 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = 'rgba(9,13,26,0.82)';
      ctx.beginPath();
      ctx.roundRect(12, 71, 68, 14, 7);
      ctx.fill();
      ctx.strokeStyle = fx.banner.color;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = fx.banner.color;
      ctx.font = `800 4.6px ${vis.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fx.banner.text, 46, 78.3);
      ctx.restore();
    }

    ctx.restore();
  }, [geometry, size.width, size.height]);

  // Main animation loop
  useEffect(() => {
    if (paused) {
      clearInput();
      return;
    }
    draw();
    if (!started || hud.over) return;
    let raf = 0;
    let last = performance.now();
    let hudTick = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const inp = inputRef.current;
      const left = inp.keyLeft || inp.btnLeft || inp.touchLeftIds.size > 0;
      const right = inp.keyRight || inp.btnRight || inp.touchRightIds.size > 0;
      const charging = inp.keyLaunch || inp.btnLaunch;

      if (inp.touchLaneId !== null && inp.lanePulled) gameRef.current = pullPlunger(gameRef.current, inp.lanePull);
      const prev = gameRef.current;
      const { game: next, events } = stepPinball(prev, dt, { left, right, charging });
      gameRef.current = next;

      // Update FX particles
      const fx = fxRef.current;
      for (let i = fx.sparks.length - 1; i >= 0; i--) {
        const sp = fx.sparks[i];
        sp.age += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 45 * dt;
        if (sp.age >= sp.dur) fx.sparks.splice(i, 1);
      }
      for (let i = fx.rings.length - 1; i >= 0; i--) {
        fx.rings[i].age += dt;
        if (fx.rings[i].age >= fx.rings[i].dur) fx.rings.splice(i, 1);
      }
      for (let i = fx.pops.length - 1; i >= 0; i--) {
        fx.pops[i].age += dt;
        if (fx.pops[i].age >= fx.pops[i].dur) fx.pops.splice(i, 1);
      }
      if (fx.banner) {
        fx.banner.age += dt;
        if (fx.banner.age >= 1.9) fx.banner = null;
      }

      if (events.length > 0) handleEvents(events);

      hudTick += dt;
      if (next.over) {
        const isRecord = next.score > 0 ? submitResult('pinball', player, next.score, false) : false;
        syncHud(next, isRecord);
        draw();
        return;
      }
      if (events.length > 0 || hudTick >= 0.14) {
        hudTick = 0;
        syncHud(next);
      }
      draw();
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paused, started, hud.over, player, draw, handleEvents, syncHud]);

  // Keyboard controls
  useEffect(() => {
    if (paused) {
      return;
    }
    if (!started || hud.over) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLButtonElement && e.target.classList.contains('game-pause')) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ShiftLeft' || e.code === 'KeyZ' || e.code === 'KeyY') {
        e.preventDefault();
        inputRef.current.keyLeft = true;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ShiftRight' || e.code === 'Slash' || e.code === 'KeyM') {
        e.preventDefault();
        inputRef.current.keyRight = true;
      } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
        e.preventDefault();
        inputRef.current.keyLaunch = true;
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        doNudge(0);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ShiftLeft' || e.code === 'KeyZ' || e.code === 'KeyY') {
        inputRef.current.keyLeft = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ShiftRight' || e.code === 'Slash' || e.code === 'KeyM') {
        inputRef.current.keyRight = false;
      } else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'Enter') {
        if (inputRef.current.keyLaunch) {
          inputRef.current.keyLaunch = false;
          firePlunger();
        }
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [paused, started, hud.over, firePlunger, doNudge]);

  // Multi-touch directly on playfield stage (left half = left flipper, right half = right flipper, shooter chute = plunger)
  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!started || hud.over) return;
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const { s, ox } = geometry();
    const tableX = (relX - ox) / Math.max(1, s);
    e.currentTarget.setPointerCapture(e.pointerId);

    // also while the ball still rolls back: a finger on the chute never means the right flipper
    if (hasLaneBall(gameRef.current) && tableX >= LANE_WALL_X - 18 && inputRef.current.touchLaneId === null) {
      inputRef.current.touchLaneId = e.pointerId;
      inputRef.current.laneY = e.clientY;
      inputRef.current.lanePulled = false;
      inputRef.current.lanePull = 0;
      playSound('gameSelect');
      haptic('tap');
      return;
    }
    if (relX < rect.width / 2) {
      inputRef.current.touchLeftIds.add(e.pointerId);
    } else {
      inputRef.current.touchRightIds.add(e.pointerId);
    }
  };

  /** The spring goes back with the finger and creaks a little on the way. */
  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    const inp = inputRef.current;
    if (inp.touchLaneId !== e.pointerId) return;
    const pull = (e.clientY - inp.laneY) / Math.max(1, geometry().s) / PULL_WAY;
    if (pull > 0.06) inp.lanePulled = true;
    if (!inp.lanePulled) return;
    inp.lanePull = pull;
    const before = gameRef.current.plungerCharge;
    gameRef.current = pullPlunger(gameRef.current, pull);
    if (Math.floor(before * 5) < Math.floor(gameRef.current.plungerCharge * 5)) {
      playSound('gameWall', { pitch: 0.8 + pull * 0.4 });
      haptic('tap');
    }
  };

  const onStageUp = (e: RPointerEvent<HTMLDivElement>) => {
    const inp = inputRef.current;
    inp.touchLeftIds.delete(e.pointerId);
    inp.touchRightIds.delete(e.pointerId);
    if (inp.touchLaneId === e.pointerId) {
      inp.touchLaneId = null;
      const { plungerCharge } = gameRef.current;
      if (e.type === 'pointercancel' || (inp.lanePulled && plungerCharge < 0.08)) gameRef.current = pullPlunger(gameRef.current, 0);
      else firePlunger(inp.lanePulled ? plungerCharge : undefined);
    }
  };

  function clearInput() {
    const inp = inputRef.current;
    inp.keyLeft = false;
    inp.keyRight = false;
    inp.keyLaunch = false;
    inp.btnLeft = false;
    inp.btnRight = false;
    inp.btnLaunch = false;
    inp.touchLeftIds.clear();
    inp.touchRightIds.clear();
    inp.touchLaneId = null;
  }
  const restart = (keepStarted = true) => {
    clearInput();
    fxRef.current = { sparks: [], rings: [], pops: [], banner: null };
    gameRef.current = newPinballGame();
    setStarted(keepStarted);
    syncHud(gameRef.current, false);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  return (
    <div className={`game pinball ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <div className="game-bar">
          <span className="game-stat big">{t('games.bricks.level', { n: hud.level })}</span>
          <span className="game-stat">{t('games.gems.score', { n: hud.score })}</span>
          <span className="game-stat" aria-label={t('games.pinball.balls', { n: hud.ballsLeft })}>
            {'🪩'.repeat(Math.max(0, hud.ballsLeft))}
          </span>
          <span className="game-power p-wide">
            🎯 {hud.targetsTotal - hud.targetsLeft}/{hud.targetsTotal}
          </span>
          <span className={`game-power ${hud.missionCount >= hud.missionGoal ? 'p-shield' : 'p-multi'}`}>
            {hud.missionCount >= hud.missionGoal ? '✓' : '⭐'} {t(`games.pinball.mission.${hud.mission}`)} {hud.missionCount}/
            {hud.missionGoal}
          </span>
          {hud.multiplier > 1 && <span className="game-power p-pierce">{hud.multiplier}×</span>}
          {hud.multiball && <span className="game-power p-shield">✦ MULTIBALL</span>}
          {hud.ballSaver && !hud.multiball && <span className="game-power p-shield">🛡</span>}
          <span className="game-spacer" />
          {best !== undefined && <span className="game-stat muted">{t('games.bestScore', { n: best })}</span>}
          <RoundButton />
        </div>
      )}

      <div className="pinball-body">
        <div
          className="game-stage paddle-stage pinball-stage"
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
            aria-label={t('games.pinball.name')}
          />

          {!started && (
            <GameStart
              gameId="pinball"
              player={player}
              recordKey="pinball"
              hint={t('games.pinball.hint')}
              onStart={() => setStarted(true)}
              theme={
                <GameThemePicker
                  value={themes.pinball}
                  onChange={(pinball) => updateGamesThemes({ pinball })}
                  options={PINBALL_THEMES.map((id) => ({
                    id,
                    label: t(`games.pinball.themes.${id}`),
                    colors: PINBALL_THEME_SWATCHES[id],
                  }))}
                />
              }
            />
          )}

          {hud.over && started && (
            <Result
              won={hud.record || hud.level >= 2}
              title={t('games.pinball.over')}
              text={hud.record ? t('games.newBest') : t('games.gems.score', { n: hud.score })}
              stats={[
                { label: t('games.stats.level'), value: String(hud.level) },
                { label: t('games.stats.score'), value: String(hud.score), highlight: true },
                { label: t('games.pinball.maxCombo'), value: `${hud.maxCombo}×` },
                ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
              ]}
              record={hud.record}
              onAgain={() => restart(false)}
            />
          )}
        </div>

        {started && !hud.over && (
          <div className="pinball-controls" role="group" aria-label={t('games.pinball.controls')}>
            <button
              type="button"
              className="btn pinball-flip-btn"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.btnLeft = true;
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

            {hud.waiting ? (
              <button
                type="button"
                className="btn primary pinball-launch-btn"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  inputRef.current.btnLaunch = true;
                }}
                onPointerUp={() => {
                  inputRef.current.btnLaunch = false;
                  firePlunger();
                }}
                onPointerCancel={() => {
                  inputRef.current.btnLaunch = false;
                }}
              >
                🚀 {t('games.pinball.launch')}
              </button>
            ) : (
              <button type="button" className="btn pinball-nudge-btn" onClick={() => doNudge(0)}>
                ⚡ {t('games.pinball.nudge')}
              </button>
            )}

            <button
              type="button"
              className="btn pinball-flip-btn"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                inputRef.current.btnRight = true;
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
