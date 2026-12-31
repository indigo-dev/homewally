import { litColor, useDuelColors, useDuelNames, useRound } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { AimControls } from './AimControls';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { personSegmentColors } from '../lib/colors';
import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import {
  DEFAULT_AMMO,
  GRAVITY,
  MAX_PULL,
  ROCKET_H,
  ROCKET_W,
  START_HP,
  aiAimRocket,
  fireRocket,
  groundYAt,
  newRocketMatch,
  playerPos,
  pullToVelocity,
  rocketStageSpec,
  rocketWinner,
  stepRocket,
  type AmmoType,
  type RocketMatch,
  type Turn,
} from './logic/rockets';
import { ROCKET_THEMES, submitWin, updateGamesThemes, useGamesThemes, useRecords, type RocketTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';
import { canvasScale, releaseCanvas } from './canvas';

const ROCKET_THEME_SWATCHES: Record<RocketTheme, [string, string]> = {
  night: ['#0f172a', '#38bdf8'],
  desert: ['#7c2d12', '#fbbf24'],
  arctic: ['#0c4a6e', '#e0f2fe'],
  cyber: ['#070a18', '#ec4899'],
};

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
  damage: number;
  sparks: { vx: number; vy: number; color: string }[];
}

interface Puff {
  x: number;
  y: number;
  age: number;
  r: number;
}

interface Path {
  points: { x: number; y: number }[];
  pull?: { x: number; y: number };
}
const noPath = (): Path => ({ points: [] });
/** beside both launchers, out of the line of fire */
const FLAG_X = [6, ROCKET_W - 6];

const STARS = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 37 + 11) % 154) + 3,
  y: ((i * 23 + 7) % 42) + 4,
  r: i % 3 === 0 ? 0.55 : 0.35,
  a: 0.25 + (i % 4) * 0.14,
}));

/** Artillery rocket duel with slingshot aim directly from the active character. */
export function RocketDuel({ player, initialBoard }: { player: string; initialBoard?: string }) {
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>(initialBoard && initialBoard !== 'duo' ? 'solo' : 'duo');
  const [stage, setStage] = useState(1);
  const [selectedAmmo, setSelectedAmmo] = useState<AmmoType>('standard');
  const [over, setOver] = useState<{ winner: Turn; record: boolean } | null>(null);
  const [hud, setHud] = useState(() => ({
    hp: [START_HP, START_HP] as [number, number],
    turn: 'left' as Turn,
    wind: 0,
    flying: false,
    ammo: [{ ...DEFAULT_AMMO }, { ...DEFAULT_AMMO }] as [Record<AmmoType, number>, Record<AmmoType, number>],
  }));
  const [wrapRef, size] = useSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const matchRef = useRef<RocketMatch>(newRocketMatch());
  const dragRef = useRef<{ pointerId: number; anchorX: number; anchorY: number; x: number; y: number; rect: DOMRect } | null>(null);
  const fxRef = useRef<{ puffs: Puff[]; explosions: Explosion[]; shake: number }>({
    puffs: [],
    explosions: [],
    shake: 0,
  });
  const aimRef = useRef<{ x: number; y: number } | null>(null);
  /** the way of the last shot of each side, to correct the next one by */
  const pathsRef = useRef<{ left: Path; right: Path }>({ left: noPath(), right: noPath() });
  const clockRef = useRef(0);
  const aiTimerRef = useRef<number | undefined>(undefined);
  const themes = useGamesThemes();
  const themeRef = useRef<RocketTheme>(themes.rockets);
  const fontRef = useRef('system-ui, sans-serif');
  const wins = useRecords().rockets?.[player] ?? 0;

  const paused = useRound(started, !!over);
  const names = useDuelNames();
  const [leftMember = '#fb923c', rightMember = '#0ea5e9'] = useDuelColors(mode === 'solo');
  const sky = BATTLEGROUND_THEMES[themes.rockets].sky[1];
  const leftColor = litColor(leftMember, sky);
  const rightColor = litColor(rightMember, sky);
  const chip = personSegmentColors(hud.turn === 'left' ? leftMember : rightMember);
  // every hit is a part of the next win
  const hits = over ? 0 : 1 - Math.max(0, hud.hp[1]) / rocketStageSpec(stage).enemyHp;
  useLiveScore(started && mode === 'solo' ? 'rockets' : null, wins + Math.max(0, hits));
  useEffect(() => {
    themeRef.current = themes.rockets;
    if (canvasRef.current) {
      fontRef.current = getComputedStyle(canvasRef.current).fontFamily || 'system-ui, sans-serif';
    }
  }, [themes.rockets]);

  const syncHud = (m: RocketMatch) => {
    const ammo = m.ammo ?? [{ ...DEFAULT_AMMO }, { ...DEFAULT_AMMO }];
    const flying = Boolean(m.rocket || (m.bomblets && m.bomblets.length > 0));
    setHud((prev) =>
      prev.hp[0] === m.hp[0] &&
      prev.hp[1] === m.hp[1] &&
      prev.turn === m.turn &&
      prev.wind === m.wind &&
      prev.flying === flying &&
      prev.ammo[0].cluster === ammo[0].cluster &&
      prev.ammo[0].heavy === ammo[0].heavy &&
      prev.ammo[1].cluster === ammo[1].cluster &&
      prev.ammo[1].heavy === ammo[1].heavy
        ? prev
        : { hp: m.hp, turn: m.turn, wind: m.wind, flying, ammo },
    );
  };

  useEffect(() => {
    syncHud(matchRef.current);
    return () => window.clearTimeout(aiTimerRef.current);
  }, []);

  useEffect(() => {
    const element = canvasRef.current;
    return () => releaseCanvas(element);
  }, []);

  const geometry = () => {
    const s = Math.min(size.width / ROCKET_W, size.height / ROCKET_H);
    return { s, ox: (size.width - ROCKET_W * s) / 2, oy: (size.height - ROCKET_H * s) / 2 };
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

    const { s, ox, oy } = geometry();
    const m = matchRef.current;
    const fx = fxRef.current;
    const aim = aimRef.current;
    const from = playerPos(m.terrain, m.turn);
    const drag = dragRef.current ?? (aim && { anchorX: from.x, anchorY: from.y, x: from.x + aim.x, y: from.y + aim.y });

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

    // Top ridge accent (Neon wireframe glow in Cyber mode)
    if (bgTheme.grid) {
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.25)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      for (let x = 0; x < ROCKET_W; x++) {
        const gy = groundYAt(m.terrain, x);
        if (x === 0) ctx.moveTo(x, gy);
        else ctx.lineTo(x, gy);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = bgTheme.ridge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x < ROCKET_W; x++) {
      const gy = groundYAt(m.terrain, x);
      if (x === 0) ctx.moveTo(x, gy);
      else ctx.lineTo(x, gy);
    }
    ctx.stroke();

    // Flags tell the wind: limp when calm, flat out and fluttering in a storm
    const wind = m.wind;
    const blow = Math.min(1, Math.abs(wind) / 11);
    const way = wind < 0 ? -1 : 1;
    for (const fx0 of FLAG_X) {
      const gy = groundYAt(m.terrain, fx0);
      const top = gy - 15;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 0.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx0, gy + 1);
      ctx.lineTo(fx0, top);
      ctx.stroke();
      const hang = (1 - blow) * 1.35;
      const cloth = (offset: number) =>
        Array.from({ length: 6 }, (_, i) => {
          const u = i / 5;
          const wave = Math.sin(clockRef.current * (4 + blow * 9) - u * 5) * u * (0.35 + blow * 0.8);
          return [fx0 + way * Math.cos(hang) * u * 9.5, top + offset * (1 - u * 0.25) + Math.sin(hang) * u * 8 + wave] as const;
        });
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      cloth(0).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      cloth(4.6)
        .reverse()
        .forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fill();
    }

    // The way of the last shot, as a string of beads, and where the hand let go
    for (const side of ['left', 'right'] as const) {
      const path = pathsRef.current[side];
      if (path.points.length < 2) continue;
      const mine = m.turn === side && !m.rocket && !m.bomblets?.length;
      ctx.fillStyle = side === 'left' ? leftColor : rightColor;
      ctx.globalAlpha = mine ? 0.85 : 0.25;
      ctx.beginPath();
      path.points.forEach((q, i) => {
        if (i % 2) return;
        ctx.moveTo(q.x + 0.6, q.y);
        ctx.arc(q.x, q.y, 0.6, 0, Math.PI * 2);
      });
      ctx.fill();
      if (mine && path.pull) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(path.pull.x, path.pull.y, 2.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Active turn indicator + aim preview
    const leftP = playerPos(m.terrain, 'left');
    const rightP = playerPos(m.terrain, 'right');
    const aimShot = drag ? pullToVelocity(drag.anchorX, drag.anchorY, drag.x, drag.y) : null;
    const hasFlying = Boolean(m.rocket || (m.bomblets && m.bomblets.length > 0));

    if (!hasFlying && !over && started) {
      const act = m.turn === 'left' ? leftP : rightP;
      const actColor = m.turn === 'left' ? leftColor : rightColor;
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

      ctx.fillStyle = m.turn === 'left' ? leftColor : rightColor;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (aimShot.valid) {
        // Only the beginning of the way: the rest is up to the eye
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
        ctx.font = `700 3.1px ${fontRef.current}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${aimShot.angleDeg}° · ${aimShot.power}%`, drag.anchorX, drag.anchorY - 11.7);
      }
    }

    // Draw both launcher characters
    const drawPlayer = (pos: { x: number; y: number }, side: Turn, hp: number) => {
      const color = side === 'left' ? leftColor : rightColor;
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
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 0.4;
      ctx.stroke();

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

    // Projectiles (active main rocket or split cluster bomblets)
    const flyingList = m.rocket ? [m.rocket] : (m.bomblets ?? []);
    for (const r of flyingList) {
      const angle = Math.atan2(r.vy, r.vx);
      const isCluster = r.ammo === 'cluster';
      const isHeavy = r.ammo === 'heavy';
      const scale = r.submunition ? 0.72 : isHeavy ? 1.38 : 1;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      // Flame
      ctx.fillStyle = isHeavy ? '#38bdf8' : isCluster ? '#facc15' : '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-2.5, -1);
      ctx.lineTo(-5.8, 0);
      ctx.lineTo(-2.5, 1);
      ctx.closePath();
      ctx.fill();
      // Rocket body
      ctx.fillStyle = isHeavy ? '#e0f2fe' : isCluster ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-2.6, -1.2, 4.4, 2.4, 1);
      ctx.fill();
      // Nose cone
      ctx.fillStyle = isHeavy ? '#e879f9' : isCluster ? '#eab308' : r.owner === 'left' ? leftColor : rightColor;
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
        ctx.font = `800 5.2px ${fontRef.current}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`-${ex.damage} ❤️`, ex.x, ex.y - 6 - p * 8);
      }
      ctx.globalAlpha = 1;
    }
  };

  // Physics loop (only advances active projectiles & explosion effects)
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

        if (!reduced) clockRef.current += dt;
        const cur = matchRef.current;
        // a cluster shot goes on with its middle part
        const lead = cur.rocket ?? (cur.bomblets?.length === 5 ? cur.bomblets[2] : undefined);
        if (lead) {
          const { points } = pathsRef.current[lead.owner];
          const tip = points[points.length - 1];
          if (!tip || Math.hypot(tip.x - lead.x, tip.y - lead.y) > 1.7) points.push({ x: lead.x, y: lead.y });
        }
        const activeCount = (cur.rocket ? 1 : 0) + (cur.bomblets?.length ?? 0);
        if (activeCount > 0) {
          puffAccum += dt;
          if (!reduced && puffAccum >= 0.032) {
            puffAccum = 0;
            const list = cur.rocket ? [cur.rocket] : (cur.bomblets ?? []);
            for (const item of list) {
              fx.puffs.push({ x: item.x, y: item.y, age: 0, r: item.submunition ? 0.45 : item.ammo === 'heavy' ? 1.05 : 0.7 });
            }
          }
          const maxWind = mode === 'solo' ? rocketStageSpec(stage).maxWind : 11;
          const res = stepRocket(cur, dt, Math.random, maxWind);
          matchRef.current = res.match;
          const evList = res.events ?? (res.event ? [res.event] : []);
          if (evList.length > 0) {
            const w = rocketWinner(res.match.hp);
            let playedSplit = false;
            let playedHit = false;
            let playedMiss = false;
            let playedOut = false;
            for (const ev of evList) {
              if (!ev) continue;
              if (ev.type === 'split') {
                if (!playedSplit) {
                  playedSplit = true;
                  playSound('gameSplit');
                  haptic('match');
                }
                if (!reduced) {
                  fx.explosions.push({ x: ev.x, y: ev.y, age: 0, dur: 0.3, hit: null, damage: 0, sparks: [] });
                }
              } else if (ev.type === 'impact') {
                const hit = ev.hit;
                const blastScale = ev.ammo === 'heavy' ? 1.45 : 1;
                if (!reduced) {
                  const sparks = Array.from({ length: ev.ammo === 'heavy' ? 14 : 10 }, (_, idx) => {
                    const a = (idx / (ev.ammo === 'heavy' ? 14 : 10)) * Math.PI * 2;
                    const speed = (8 + (idx % 3) * 5) * blastScale;
                    return {
                      vx: Math.cos(a) * speed,
                      vy: Math.sin(a) * speed,
                      color: hit ? '#fde047' : ev.ammo === 'heavy' ? '#e879f9' : idx % 2 === 0 ? '#fb923c' : '#94a3b8',
                    };
                  });
                  fx.explosions.push({ x: ev.x, y: ev.y, age: 0, dur: 0.48, hit, damage: ev.damage ?? 1, sparks });
                }
                if (hit) {
                  fx.shake = 1;
                  if (!w && !playedHit) {
                    playedHit = true;
                    playSound('gameBlast', { pitch: ev.ammo === 'heavy' ? 0.85 : 1.05 });
                    haptic('combo');
                  }
                } else if (!w && !playedHit && !playedMiss) {
                  playedMiss = true;
                  playSound(ev.ammo === 'heavy' ? 'gameBlast' : 'gameWall', { pitch: ev.ammo === 'heavy' ? 0.8 : 0.9 });
                  haptic('hit');
                }
              } else if (ev.type === 'out') {
                if (!playedOut && !playedHit && !playedMiss) {
                  playedOut = true;
                  playSound('gameError');
                  haptic('tap');
                }
              }
            }
            syncHud(res.match);
            if (!res.match.rocket && !(res.match.bomblets && res.match.bomblets.length > 0)) {
              setSelectedAmmo('standard');
            }
            if (w) {
              const rec = mode === 'solo' && w === 'left' ? submitWin('rockets', player) : false;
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
  }, [paused, mode, stage, size.width, size.height, player, wins, over, started, themes.rockets]);

  // Solo AI turn trigger
  useEffect(() => {
    if (paused) {
      return;
    }
    window.clearTimeout(aiTimerRef.current);
    if (!started || mode !== 'solo' || over || hud.turn !== 'right' || matchRef.current.rocket || matchRef.current.bomblets?.length) return;
    aiTimerRef.current = window.setTimeout(() => {
      const m = matchRef.current;
      if (m.turn !== 'right' || m.rocket || m.bomblets?.length) return;
      const from = playerPos(m.terrain, 'right');
      const { vx, vy } = aiAimRocket(m, Math.random, rocketStageSpec(stage).aiSpread);
      const aiCluster = stage >= 2 && (m.ammo?.[1].cluster ?? 0) > 0 && Math.random() < 0.35;
      pathsRef.current.right = noPath();
      matchRef.current = fireRocket(m, from.x, from.y, vx, vy, aiCluster ? 'cluster' : 'standard');
      syncHud(matchRef.current);
      playSound('gameHit', { pitch: 0.85 });
      haptic('tap');
    }, 650);
    return () => window.clearTimeout(aiTimerRef.current);
  }, [paused, started, mode, stage, hud.turn, over, hud.hp]);

  const toField = (clientX: number, clientY: number, rect: DOMRect) => {
    const { s, ox, oy } = geometry();
    return s > 0 ? { x: (clientX - rect.left - ox) / s, y: (clientY - rect.top - oy) / s } : { x: 0, y: 0 };
  };

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    const m = matchRef.current;
    if (!started || over || m.rocket || m.bomblets?.length) return;
    if (mode === 'solo' && m.turn === 'right') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const p = toField(e.clientX, e.clientY, rect);
    const anchor = playerPos(m.terrain, m.turn);
    // Generous grab area around active character (and its side of the terrain) for comfortable tablet play
    const nearChar = Math.hypot(p.x - anchor.x, p.y - anchor.y) <= 34;
    if (!nearChar) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, anchorX: anchor.x, anchorY: anchor.y, x: p.x, y: p.y, rect };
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
    shoot(drag);
  };
  const shoot = (drag: { anchorX: number; anchorY: number; x: number; y: number }) => {
    const m = matchRef.current;
    const shot = pullToVelocity(drag.anchorX, drag.anchorY, drag.x, drag.y);
    if (!shot.valid || m.rocket || m.bomblets?.length || over) return;
    const pulled = Math.hypot(drag.x - drag.anchorX, drag.y - drag.anchorY);
    const reach = Math.min(1, MAX_PULL / pulled);
    pathsRef.current[m.turn] = {
      points: [],
      pull: { x: drag.anchorX + (drag.x - drag.anchorX) * reach, y: drag.anchorY + (drag.y - drag.anchorY) * reach },
    };
    matchRef.current = fireRocket(m, drag.anchorX, drag.anchorY, shot.vx, shot.vy, selectedAmmo);
    syncHud(matchRef.current);
    playSound('gameHit', { pitch: selectedAmmo === 'heavy' ? 0.8 : 1.1 });
    haptic('hit');
  };

  const restart = (nextMode = mode, nextStage = nextMode === 'solo' ? (nextMode !== mode ? 1 : stage) : 1, keepStarted = true) => {
    window.clearTimeout(aiTimerRef.current);
    dragRef.current = null;
    fxRef.current = { puffs: [], explosions: [], shake: 0 };
    pathsRef.current = { left: noPath(), right: noPath() };
    matchRef.current = nextMode === 'solo' ? newRocketMatch(Math.random, nextStage) : newRocketMatch();
    setMode(nextMode);
    setStage(nextStage);
    setSelectedAmmo('standard');
    setOver(null);
    setStarted(keepStarted);
    syncHud(matchRef.current);
    playSound('gameSelect');
    haptic('tap');
    draw();
  };

  const resultTitle =
    over === null ? '' : mode === 'duo' ? undefined : over.winner === 'left' ? t('games.paddle.youWin') : t('games.paddle.tabletWins');

  const windDir = Math.abs(hud.wind) < 1 ? '·' : hud.wind > 0 ? '→' : '←';
  const windStr = Math.abs(hud.wind).toFixed(1);

  const turnIdx = hud.turn === 'left' ? 0 : 1;
  const activeAmmoCounts = hud.ammo[turnIdx];
  const canPickAmmo = started && !over && !hud.flying && !(mode === 'solo' && hud.turn === 'right');

  return (
    <div className={`game rockets ${started ? 'is-playing' : 'is-start'}`}>
      {started && (
        <div className="game-bar">
          {mode === 'solo' && <span className="game-stat big">{t('games.bricks.level', { n: stage })}</span>}
          <span className="game-stat">
            {t('games.rockets.wind')}: {windDir} {windStr}
          </span>
          <span className="game-turn" style={{ background: chip.bg, color: chip.fg }}>
            {hud.turn === 'left'
              ? t('games.duel.turn', { name: names[0] })
              : mode === 'solo'
                ? t('games.rockets.turnTablet')
                : t('games.duel.turn', { name: names[1] })}
          </span>
          {canPickAmmo && (
            <div className="game-ammo" role="radiogroup" aria-label={t('games.rockets.ammoLabel')}>
              {(['standard', 'cluster', 'heavy'] as AmmoType[]).map((a) => {
                const count = activeAmmoCounts[a] ?? 0;
                return (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={selectedAmmo === a}
                    className={selectedAmmo === a ? 'active' : ''}
                    disabled={a !== 'standard' && count <= 0}
                    onClick={() => {
                      playSound('gameSelect', { pitch: 1.05 });
                      haptic('tap');
                      setSelectedAmmo(a);
                    }}
                  >
                    <span>{a === 'standard' ? '🚀' : a === 'cluster' ? '💥' : '💣'}</span>
                    <span>{t(`games.rockets.ammo.${a}`)}</span>
                    {a !== 'standard' && <small>×{count}</small>}
                  </button>
                );
              })}
            </div>
          )}
          <span className="game-spacer" />
          {mode === 'solo' && <span className="game-stat muted">{t('games.paddle.wins', { n: wins })}</span>}
          {canPickAmmo && (
            <AimControls
              key={hud.turn}
              angle={hud.turn === 'left' ? 45 : 135}
              maxPull={MAX_PULL}
              onAim={(pull) => {
                aimRef.current = pull;
              }}
              onShoot={(dx, dy) => {
                const m = matchRef.current;
                const a = playerPos(m.terrain, m.turn);
                shoot({ anchorX: a.x, anchorY: a.y, x: a.x + dx, y: a.y + dy });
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
          aria-label={t('games.rockets.name')}
        />
        {!started && (
          <GameStart
            gameId="rockets"
            player={player}
            recordKey={mode === 'solo' ? 'rockets' : null}
            hint={t('games.rockets.hint')}
            onStart={() => setStarted(true)}
            theme={
              <GameThemePicker
                value={themes.rockets}
                onChange={(rockets) => updateGamesThemes({ rockets })}
                options={ROCKET_THEMES.map((id) => ({ id, label: t(`games.rockets.themes.${id}`), colors: ROCKET_THEME_SWATCHES[id] }))}
              />
            }
            settings={
              <div className="game-start-row">
                <span>{t('games.start.mode')}</span>
                <OptionGroup<'duo' | 'solo'>
                  label={t('games.start.mode')}
                  value={mode}
                  onChange={(m) => restart(m, 1, false)}
                  options={(['duo', 'solo'] as const).map((m) => ({ value: m, label: t(`games.paddle.${m}`) }))}
                />
              </div>
            }
          />
        )}
        {over && started && (
          <Result
            won={mode === 'duo' || over.winner === 'left'}
            title={resultTitle}
            duel={mode === 'duo' ? over.winner : undefined}
            text={`${'❤️'.repeat(Math.max(0, hud.hp[0])) || '💥'} : ${'❤️'.repeat(Math.max(0, hud.hp[1])) || '💥'}`}
            stats={[
              ...(mode === 'solo' ? [{ label: t('games.stats.level'), value: String(stage) }] : []),
              {
                label: t('games.stats.hp'),
                value: `${Math.max(0, hud.hp[0])} : ${Math.max(0, hud.hp[1])}`,
                highlight: true,
              },
              ...(mode === 'solo' ? [{ label: t('games.stats.wins'), value: String(wins) }] : []),
            ]}
            record={over.record}
            nextLabel={mode === 'solo' && over.winner === 'left' ? t('games.rockets.nextLevel') : undefined}
            onNext={mode === 'solo' && over.winner === 'left' ? () => restart('solo', stage + 1, true) : undefined}
            onAgain={() => restart(mode, 1, false)}
          />
        )}
      </div>
    </div>
  );
}
