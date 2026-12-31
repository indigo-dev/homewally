import { useRound, useGameClock } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import {
  GEM_MOVES_PER_LEVEL,
  SIZE,
  adjacent,
  collapse,
  findMatchRuns,
  findMatches,
  findMove,
  gemGoal,
  kindsOf,
  newBoard,
  resolveGemStep,
  swapped,
  towardsGoal,
  type Gem,
  type GemGoal,
  type GemRayFx,
  type GemSpecial,
  type MatchRun,
} from './logic/gems';
import { GEM_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type GemTheme } from './store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { GameStart, GameThemePicker, Result } from './shared';

const BOARD = 'gems2';
/** from this share of a field on, letting go swaps the two gems */
const SWAP_AT = 0.35;

const GEM_THEME_SWATCHES: Record<GemTheme, [string, string]> = {
  jewels: ['#f43f5e', '#0ea5e9'],
  fruits: ['#ef4444', '#22c55e'],
  space: ['#1e1b4b', '#38bdf8'],
  pastel: ['#fda4af', '#93c5fd'],
};

const THEME_PALETTES: Record<GemTheme, readonly string[]> = {
  jewels: ['#f43f5e', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#ec4899'],
  fruits: ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#fb923c'],
  space: ['#fb7185', '#fde047', '#34d399', '#38bdf8', '#a78bfa', '#f472b6'],
  pastel: ['#fda4af', '#fcd34d', '#6ee7b7', '#93c5fd', '#c4b5fd', '#f9a8d4'],
};

const JEWEL_SHAPES: ReactNode[] = [
  <circle key="0" cx="20" cy="20" r="14" />,
  <path key="1" d="M20 4 L35 20 L20 36 L5 20 Z" />,
  <path key="2" d="M20 5 L36 33 L4 33 Z" />,
  <rect key="3" x="6" y="6" width="28" height="28" rx="6" />,
  <path key="4" d="M20 3l4.9 10.6 11.6 1.3-8.6 7.9 2.4 11.4L20 28.4 9.7 34.2l2.4-11.4-8.6-7.9 11.6-1.3z" />,
  <path key="5" d="M20 4 L34 12 L34 28 L20 36 L6 28 L6 12 Z" />,
];
const JEWEL_HIGHLIGHTS: ReactNode[] = [
  <ellipse key="0" cx="15" cy="13" rx="6" ry="3.5" transform="rotate(-25 15 13)" />,
  <path key="1" d="M20 6 L29 15 L20 18 L11 15 Z" />,
  <path key="2" d="M20 9 L26 20 L14 20 Z" />,
  <rect key="3" x="9" y="9" width="22" height="9" rx="4" />,
  <path key="4" d="M20 6 L23.4 13.5 L30.5 14.5 L20 18 L11.5 14.5 L16.6 13.5 Z" />,
  <path key="5" d="M20 6 L31 12.5 L26 17 L14 17 L9 12.5 Z" />,
];

const FRUIT_SHAPES: ReactNode[] = [
  // Apple
  <path key="0" d="M20 11c-5-2-12 2-12 10 0 8 5 14 10 14 1.5 0 2-.8 2-.8s.5.8 2 .8c5 0 10-6 10-14 0-8-7-12-12-10Z" />,
  // Lemon
  <ellipse key="1" cx="20" cy="20" rx="14" ry="10.5" transform="rotate(-25 20 20)" />,
  // Pear / Leaf
  <path key="2" d="M20 6c5 0 7 6 9 11 2 5 2 16-9 16s-11-11-9-16c2-5 4-11 9-11Z" />,
  // Berry cluster
  <g key="3">
    <circle cx="15" cy="18" r="7.5" />
    <circle cx="25" cy="18" r="7.5" />
    <circle cx="20" cy="26" r="7.5" />
  </g>,
  // Plum / Heart
  <path key="4" d="M20 33C11 27 6 21 6 14.5A7.5 7.5 0 0 1 20 11a7.5 7.5 0 0 1 14 3.5C34 21 29 27 20 33Z" />,
  // Citrus slice
  <circle key="5" cx="20" cy="20" r="14" />,
];

const SPACE_SHAPES: ReactNode[] = [
  <circle key="0" cx="20" cy="20" r="13" />,
  <path key="1" d="M25 6a14 14 0 1 0 9 23A11 11 0 0 1 25 6Z" />,
  <path key="2" d="M20 4l4 11 12 5-12 5-4 11-4-11-12-5 12-5z" />,
  <g key="3">
    <circle cx="20" cy="20" r="9.5" />
    <ellipse cx="20" cy="20" rx="16.5" ry="5" fill="none" stroke="currentColor" strokeWidth="2.8" transform="rotate(-22 20 20)" />
  </g>,
  <path key="4" d="M20 4l3.5 9.5L33 15l-9.5 3.5L20 28l-3.5-9.5L7 15l9.5-1.5z" />,
  <path key="5" d="M20 5l11 15-11 15L9 20z" />,
];

const PASTEL_SHAPES: ReactNode[] = [
  <rect key="0" x="7" y="7" width="26" height="26" rx="13" />,
  <path key="1" d="M20 6c7.5 0 14 6.5 14 14s-6.5 14-14 14S6 27.5 6 20 12.5 6 20 6Z" />,
  <path key="2" d="M20 5 L34 20 L20 35 L6 20 Z" />,
  <rect key="3" x="7" y="7" width="26" height="26" rx="8" />,
  <path key="4" d="M20 5c4 0 6 4 10 4s5 5 5 11-5 15-15 15S5 26 5 20s1-11 5-11 6-4 10-4Z" />,
  <path key="5" d="M13 6h14l7 7v14l-7 7H13l-7-7V13z" />,
];

function boltPath(r: MatchRun, size = SIZE): string {
  const cell = 100 / size;
  const jag = cell * 0.22;
  if (r.axis === 'h') {
    const y = (r.line + 0.5) * cell;
    const x1 = (r.from + 0.25) * cell;
    const x2 = (r.to + 0.75) * cell;
    const steps = Math.max(4, (r.to - r.from + 1) * 2);
    const pts = [`M${x1.toFixed(1)},${y.toFixed(1)}`];
    for (let s = 1; s < steps; s++) {
      const px = x1 + ((x2 - x1) * s) / steps;
      const py = y + (s % 2 === 1 ? -jag : jag);
      pts.push(`L${px.toFixed(1)},${py.toFixed(1)}`);
    }
    pts.push(`L${x2.toFixed(1)},${y.toFixed(1)}`);
    return pts.join(' ');
  }
  const x = (r.line + 0.5) * cell;
  const y1 = (r.from + 0.25) * cell;
  const y2 = (r.to + 0.75) * cell;
  const steps = Math.max(4, (r.to - r.from + 1) * 2);
  const pts = [`M${x.toFixed(1)},${y1.toFixed(1)}`];
  for (let s = 1; s < steps; s++) {
    const py = y1 + ((y2 - y1) * s) / steps;
    const px = x + (s % 2 === 1 ? -jag : jag);
    pts.push(`L${px.toFixed(1)},${py.toFixed(1)}`);
  }
  pts.push(`L${x.toFixed(1)},${y2.toFixed(1)}`);
  return pts.join(' ');
}

function GemShape({ kind, theme, special }: { kind: number; theme: GemTheme; special?: GemSpecial }) {
  const gradId = useId();
  const color = THEME_PALETTES[theme][kind];
  const shapes = theme === 'fruits' ? FRUIT_SHAPES : theme === 'space' ? SPACE_SHAPES : theme === 'pastel' ? PASTEL_SHAPES : JEWEL_SHAPES;

  if (special === 'orb') {
    return (
      <svg viewBox="0 0 40 40" className="gem-svg is-orb" style={{ color }} aria-hidden>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f43f5e" />
            <stop offset="33%" stopColor="#facc15" />
            <stop offset="66%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="15" fill={`url(#${gradId})`} />
        <circle cx="20" cy="20" r="12" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" strokeDasharray="3 2" />
        <path d="M20 8 L22.8 17.2 L32 20 L22.8 22.8 L20 32 L17.2 22.8 L8 20 L17.2 17.2 Z" fill="rgba(255,255,255,0.9)" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 40 40" className={`gem-svg ${special ? `sp-${special}` : ''}`} style={{ color }} aria-hidden>
      {theme === 'space' && (
        <g fill="none" stroke={color} strokeOpacity="0.32" strokeWidth="4.2">
          {shapes[kind]}
        </g>
      )}
      <g fill={color} fillOpacity={theme === 'space' ? 0.3 : 1}>
        {shapes[kind]}
      </g>
      {theme === 'jewels' && <g fill="rgba(255,255,255,0.28)">{JEWEL_HIGHLIGHTS[kind]}</g>}
      {theme === 'space' && (
        <g fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5">
          {shapes[kind]}
        </g>
      )}
      {theme === 'fruits' && kind !== 1 && <path d="M20 9c1-4 4-6 7-5-1 3-3 5-7 5Z" fill="#16a34a" />}
      {theme !== 'jewels' && <ellipse cx="15" cy="14" rx="4.2" ry="2.2" transform="rotate(-25 15 14)" fill="rgba(255,255,255,0.26)" />}
      {special === 'row' && (
        <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <line x1="7" y1="20" x2="33" y2="20" />
          <polyline points="11,15 6,20 11,25" />
          <polyline points="29,15 34,20 29,25" />
        </g>
      )}
      {special === 'col' && (
        <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <line x1="20" y1="7" x2="20" y2="33" />
          <polyline points="15,11 20,6 25,11" />
          <polyline points="15,29 20,34 25,29" />
        </g>
      )}
      {special === 'laser' && (
        <g stroke="#ffffff" strokeWidth="2" strokeLinecap="round">
          <line x1="20" y1="7" x2="20" y2="33" />
          <line x1="7" y1="20" x2="33" y2="20" />
          <line x1="11" y1="11" x2="29" y2="29" />
          <line x1="29" y1="11" x2="11" y2="29" />
          <circle cx="20" cy="20" r="4" fill="#fef08a" stroke="none" />
        </g>
      )}
    </svg>
  );
}

interface ClearFx {
  id: number;
  runs: MatchRun[];
  rays: GemRayFx[];
  cells: { idx: number; kind: number }[];
  points: number;
  chain: number;
  cx: number;
  cy: number;
}

/** Picture and number of what the level still asks for. */
function GoalChip({ goal, theme }: { goal: GemGoal; theme: GemTheme }) {
  return (
    <>
      <span className={`gem-goal-pic is-${goal.kind}`} aria-hidden>
        {goal.kind === 'collect' && <GemShape kind={goal.gem} theme={theme} />}
        {goal.kind === 'blast' && <GemShape kind={1} theme={theme} special="row" />}
      </span>
      <b key={goal.left}>{goal.left || '✓'}</b>
    </>
  );
}
const goalText = (goal: GemGoal) => t(`games.gems.goal.${goal.kind}`, { n: goal.left });

/** Gem row: swap neighbours, match 3+ or trigger 4/5/L/T power-up gems (line blast, wild laser, multicolor orb). */
export function Gems({ player }: { player: string }) {
  const [started, setStarted] = useState(false);
  const [board, setBoard] = useState<Gem[]>(() => newBoard());
  const [selected, setSelected] = useState<number | null>(null);
  const [popping, setPopping] = useState<Set<number>>(new Set());
  const [drops, setDrops] = useState<Map<number, number>>(new Map());
  const [shake, setShake] = useState<Set<number>>(new Set());
  const [fx, setFx] = useState<ClearFx | null>(null);
  const fxSeq = useRef(1);
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(GEM_MOVES_PER_LEVEL);
  const [combo, setCombo] = useState(0);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [stageClear, setStageClear] = useState<{
    clearedLevel: number;
    nextLevel: number;
    score: number;
    bonus: number;
    record: boolean;
  } | null>(null);
  const [end, setEnd] = useState<{ record: boolean; score: number; level: number; goal: GemGoal } | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const runIdRef = useRef(0);
  const [goal, setGoal] = useState<GemGoal>(() => gemGoal(1));
  /** the gem under the finger, and the neighbour it is pushed against (`at` in fields, −1 to 1) */
  const swipe = useRef<{
    i: number;
    x: number;
    y: number;
    cell: number;
    self: HTMLElement;
    other: HTMLElement | null;
    target: number;
    at: number;
  } | null>(null);
  /** a swipe already swapped – the click that follows it must not select */
  const swiped = useRef(false);
  const themes = useGamesThemes();
  const palette = THEME_PALETTES[themes.gems];
  const best = useRecords()[BOARD]?.[player];

  const paused = useRound(started, !!end || !!stageClear);
  useLiveScore(started ? BOARD : null, score);
  const [zoom, setZoom] = useState(false);
  const { sleep } = useGameClock(paused);
  /** lets both gems go; the styles then glide them to where they belong */
  const letGo = () => {
    const s = swipe.current;
    swipe.current = null;
    for (const el of [s?.self, s?.other]) {
      el?.classList.remove('held', 'pushed');
      el?.style.removeProperty('--dx');
      el?.style.removeProperty('--dy');
    }
    return s;
  };
  useEffect(() => {
    alive.current = true;
    const runs = runIdRef;
    return () => {
      alive.current = false;
      runs.current++;
    };
  }, []);

  // after a quiet while: show a possible move
  useEffect(() => {
    if (paused) {
      letGo();
      swiped.current = false;
      return;
    }
    if (!started || end || stageClear) return;
    const id = window.setTimeout(() => setHint(findMove(kindsOf(board), SIZE, board)), 9000);
    return () => window.clearTimeout(id);
  }, [paused, board, started, end, stageClear]);

  const resolve = async (
    myRun: number,
    b: Gem[],
    movesLeft: number,
    total: number,
    curLevel: number,
    curGoal: GemGoal,
    swapOpts?: { pivots?: number[]; directOrb?: { orbIdx: number; targetKind: number; pairIdx?: number } },
  ) => {
    const cancelled = () => !alive.current || runIdRef.current !== myRun;
    let current = b;
    let open = curGoal;
    let chain = 1;
    let firstPass = true;
    for (;;) {
      if (cancelled()) return;
      const kinds = kindsOf(current);
      const runs = findMatchRuns(kinds);
      const orbDirect = firstPass ? swapOpts?.directOrb : undefined;
      const pivots = firstPass ? swapOpts?.pivots : undefined;
      firstPass = false;
      if (!runs.length && !orbDirect) break;

      const resolved = resolveGemStep(current, runs, { pivots, directOrb: orbDirect });
      const m = resolved.removed;
      const bonusSpecialPts = resolved.rays.length * 40;
      const pts = m.size * 10 * chain + bonusSpecialPts;
      let sumX = 0;
      let sumY = 0;
      const cells: { idx: number; kind: number }[] = [];
      for (const idx of m) {
        sumX += (idx % SIZE) + 0.5;
        sumY += Math.floor(idx / SIZE) + 0.5;
        cells.push({ idx, kind: kinds[idx] });
      }
      const denom = Math.max(1, m.size);
      setCombo(chain);
      setDrops(new Map());
      setPopping(m);
      open = towardsGoal(open, kinds, m, resolved.rays.length);
      setGoal(open);
      setFx({
        id: fxSeq.current++,
        runs,
        rays: resolved.rays,
        cells,
        points: pts,
        chain,
        cx: (sumX / denom / SIZE) * 100,
        cy: (sumY / denom / SIZE) * 100,
      });
      const pitch = Math.min(1.42, 1 + (chain - 1) * 0.09);
      const hasOrb = resolved.rays.some((r) => r.type === 'orb');
      const hasLaser = resolved.rays.some((r) => r.type === 'laser');
      const hasLine = resolved.rays.some((r) => r.type === 'line-h' || r.type === 'line-v');
      if (hasOrb) {
        playSound('gameOrb');
        haptic('combo');
      } else if (hasLaser) {
        playSound('gameLaser');
        haptic('combo');
      } else if (hasLine) {
        playSound('gameLine', { pitch });
        haptic('combo');
      } else if (resolved.spawned.size > 0) {
        playSound('gamePowerup', { pitch });
        haptic('combo');
      } else if (chain > 1 || m.size >= 4) {
        playSound('gameCombo', { pitch });
        haptic('combo');
      } else {
        playSound('gameMatch', { pitch });
        haptic('match');
      }
      await sleep(resolved.hadSpecial ? 320 : 270);
      if (cancelled()) return;
      total += pts;
      setScore(total);
      const next = collapse(current, m, Math.random, SIZE, resolved.spawned);
      current = next.board;
      setPopping(new Set());
      setFx(null);
      setDrops(next.drops);
      setBoard(current);
      const maxDrop = Math.max(0, ...next.drops.values());
      await sleep(maxDrop > 0 ? Math.min(480, 170 + maxDrop * 44) : 120);
      if (cancelled()) return;
      setDrops(new Map());
      chain++;
    }
    setCombo(0);
    // no move left on the board: a new board, points and moves stay
    if (!findMove(kindsOf(current), SIZE, current)) {
      current = newBoard();
      setDrops(new Map(current.map((g) => [g.id, 3])));
      setBoard(current);
      await sleep(320);
      if (cancelled()) return;
      setDrops(new Map());
    }
    if (open.left <= 0) {
      const bonus = movesLeft * 25;
      const nextTotal = total + bonus;
      const nextLevel = curLevel + 1;
      const rec = submitResult(BOARD, player, nextTotal, false);
      setScore(nextTotal);
      setLevel(nextLevel);
      setGoal(gemGoal(nextLevel));
      setMoves(GEM_MOVES_PER_LEVEL);
      haptic('combo');
      setStageClear({ clearedLevel: curLevel, nextLevel, score: nextTotal, bonus, record: rec });
    } else if (movesLeft <= 0) {
      haptic('error');
      setEnd({ record: submitResult(BOARD, player, total, false), score: total, level: curLevel, goal: open });
    }
    busy.current = false;
  };

  const trySwap = async (a: number, b: number) => {
    if (busy.current || !started || end || stageClear || !adjacent(a, b, SIZE)) return;
    const myRun = runIdRef.current;
    busy.current = true;
    setSelected(null);
    setHint(null);
    setDrops(new Map());
    const sw = swapped(board, a, b);
    setBoard(sw);
    await sleep(240);
    if (!alive.current || runIdRef.current !== myRun) return;
    const orbSwap =
      sw[a]?.special === 'orb'
        ? { orbIdx: a, targetKind: sw[b].kind, pairIdx: b }
        : sw[b]?.special === 'orb'
          ? { orbIdx: b, targetKind: sw[a].kind, pairIdx: a }
          : undefined;
    if (!orbSwap && !findMatches(kindsOf(sw)).size) {
      playSound('gameError');
      haptic('error');
      setShake(new Set([a, b]));
      setBoard(board);
      await sleep(240);
      if (!alive.current || runIdRef.current !== myRun) return;
      setShake(new Set());
      busy.current = false;
      return;
    }
    const left = moves - 1;
    setMoves(left);
    await resolve(myRun, sw, left, score, level, goal, { pivots: [a, b], directOrb: orbSwap });
  };

  const tap = (i: number) => {
    if (busy.current || !started || end || stageClear) return;
    if (selected === null) {
      playSound('gameSelect');
      haptic('tap');
      return setSelected(i);
    }
    if (selected === i) {
      playSound('gameSelect', { pitch: 0.85 });
      haptic('tap');
      return setSelected(null);
    }
    if (adjacent(selected, i, SIZE)) void trySwap(selected, i);
    else {
      playSound('gameSelect');
      haptic('tap');
      setSelected(i);
    }
  };

  const onDown = (i: number) => (e: RPointerEvent<HTMLElement>) => {
    letGo();
    swiped.current = false;
    if (zoom || busy.current || !started || end || stageClear || e.button !== 0) return;
    const boardEl = e.currentTarget.parentElement;
    const cell = (boardEl ? boardEl.getBoundingClientRect().width : 320) / SIZE;
    swipe.current = { i, x: e.clientX, y: e.clientY, cell, self: e.currentTarget, other: null, target: -1, at: 0 };
  };
  /** the gem follows the finger along one axis, its neighbour makes room the other way */
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s) return;
    const dx = (e.clientX - s.x) / s.cell;
    const dy = (e.clientY - s.y) / s.cell;
    if (!swiped.current && Math.max(Math.abs(dx), Math.abs(dy)) < 0.1) return;
    swiped.current = true;
    const flat = Math.abs(dx) > Math.abs(dy);
    const way = flat ? dx : dy;
    const at = Math.max(-1, Math.min(1, way));
    const line = flat ? s.i % SIZE : Math.floor(s.i / SIZE);
    const next = line + Math.sign(at);
    const target = next < 0 || next >= SIZE ? -1 : s.i + Math.sign(at) * (flat ? 1 : SIZE);
    if (target !== s.target) {
      s.other?.classList.remove('pushed');
      s.other?.style.removeProperty('--dx');
      s.other?.style.removeProperty('--dy');
      s.other = target < 0 ? null : (e.currentTarget.querySelectorAll<HTMLElement>('.gem')[target] ?? null);
      s.other?.classList.add('pushed');
      s.target = target;
    }
    // at the edge there is nobody to swap with: it gives a little and holds
    s.at = target < 0 ? at * 0.12 : at;
    s.self.classList.add('held');
    s.self.style.setProperty('--dx', String(flat ? s.at : 0));
    s.self.style.setProperty('--dy', String(flat ? 0 : s.at));
    s.other?.style.setProperty('--dx', String(flat ? -s.at : 0));
    s.other?.style.setProperty('--dy', String(flat ? 0 : -s.at));
    if (target >= 0 && Math.abs(way) >= 0.95) onUp();
  };
  const onUp = () => {
    const s = letGo();
    if (s && s.target >= 0 && Math.abs(s.at) >= SWAP_AT) void trySwap(s.i, s.target);
  };

  const resetState = () => {
    runIdRef.current++;
    busy.current = false;
    setBoard(newBoard());
    setLevel(1);
    setScore(0);
    setGoal(gemGoal(1));
    setMoves(GEM_MOVES_PER_LEVEL);
    setCombo(0);
    setHint(null);
    setStageClear(null);
    setEnd(null);
    setSelected(null);
    setDrops(new Map());
    setPopping(new Set());
    setShake(new Set());
    setFx(null);
  };

  const openSetup = () => {
    playSound('gameSelect');
    haptic('tap');
    resetState();
    setStarted(false);
  };

  return (
    <div className={`game gems ${started ? 'is-playing' : 'is-start'}`} data-board-theme={themes.gems}>
      {started && (
        <div className="game-bar">
          <span className="game-stat big">{t('games.gems.score', { n: score })}</span>
          <span className="game-stat muted">{t('games.bricks.level', { n: level })}</span>
          <span className="game-stat gem-goal" role="img" aria-label={goalText(goal)}>
            <GoalChip goal={goal} theme={themes.gems} />
          </span>
          <span className={`game-stat ${moves <= 4 ? 'warn' : ''}`}>{t('games.gems.moves', { n: moves })}</span>
          {combo > 1 && <span className="game-combo">×{combo}</span>}
          <span className="game-spacer" />
          {best !== undefined && <span className="game-stat muted">{t('games.bestScore', { n: best })}</span>}
          <button className={zoom ? 'btn primary' : 'btn'} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            {t(zoom ? 'games.fit' : 'games.zoom')}
          </button>
          <RoundButton />
        </div>
      )}
      <div className={`game-stage ${zoom && started && !(!!end || !!stageClear) ? 'board-zoom' : ''}`}>
        <div
          className={`gems-board ${fx && fx.chain > 1 ? 'combo-flash' : ''}`}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
          onPointerCancel={letGo}
          role="grid"
          aria-label={t('games.gems.name')}
        >
          {started &&
            goal.kind === 'marks' &&
            goal.cells.map((c) => (
              <span
                key={`mark-${c}`}
                className="gem-mark"
                style={{ '--x': c % SIZE, '--y': Math.floor(c / SIZE) } as CSSProperties}
                aria-hidden
              />
            ))}
          {board.map((g, i) => {
            const drop = drops.get(g.id) ?? 0;
            const style = {
              '--x': i % SIZE,
              '--y': Math.floor(i / SIZE),
              ...(drop > 0 ? { '--drop': drop, '--fall-dur': `${Math.min(460, 165 + drop * 42)}ms` } : {}),
            } as CSSProperties;
            return (
              <button
                key={g.id}
                className={`gem ${selected === i ? 'on' : ''} ${popping.has(i) ? 'pop' : ''} ${drop > 0 ? 'falling' : ''} ${
                  shake.has(i) ? 'shake' : ''
                } ${hint?.includes(i) ? 'hint' : ''} ${g.special ? `is-special special-${g.special}` : ''}`}
                style={style}
                onPointerDown={onDown(i)}
                onClick={() => {
                  if (swiped.current) {
                    swiped.current = false;
                    return;
                  }
                  tap(i);
                }}
                aria-label={`${(i % SIZE) + 1}/${Math.floor(i / SIZE) + 1}`}
              >
                <GemShape kind={g.kind} theme={themes.gems} special={g.special} />
              </button>
            );
          })}
          {fx && (
            <div key={fx.id} className="gems-fx" aria-hidden>
              {fx.cells.map(({ idx, kind }) => (
                <span
                  key={idx}
                  className="gem-burst"
                  style={
                    {
                      left: `${((idx % SIZE) + 0.5) * (100 / SIZE)}%`,
                      top: `${(Math.floor(idx / SIZE) + 0.5) * (100 / SIZE)}%`,
                      '--fx-col': palette[kind],
                    } as CSSProperties
                  }
                />
              ))}
              <svg className="gem-bolts" viewBox="0 0 100 100" preserveAspectRatio="none">
                {fx.runs.map((r, idx) => {
                  const d = boltPath(r);
                  return (
                    <g key={idx} style={{ color: palette[r.kind] }}>
                      <path className="gem-bolt-glow" d={d} />
                      <path className="gem-bolt-core" d={d} />
                    </g>
                  );
                })}
                {fx.rays.map((ray, rIdx) => {
                  const cell = 100 / SIZE;
                  const fx0 = ((ray.fromIdx % SIZE) + 0.5) * cell;
                  const fy0 = (Math.floor(ray.fromIdx / SIZE) + 0.5) * cell;
                  if (ray.type === 'line-h') {
                    return (
                      <g key={`ray-${rIdx}`} style={{ color: palette[ray.colorKind] }}>
                        <line x1="2" y1={fy0} x2="98" y2={fy0} className="gem-bolt-glow gem-sweep" />
                        <line x1="2" y1={fy0} x2="98" y2={fy0} className="gem-bolt-core" />
                      </g>
                    );
                  }
                  if (ray.type === 'line-v') {
                    return (
                      <g key={`ray-${rIdx}`} style={{ color: palette[ray.colorKind] }}>
                        <line x1={fx0} y1="2" x2={fx0} y2="98" className="gem-bolt-glow gem-sweep" />
                        <line x1={fx0} y1="2" x2={fx0} y2="98" className="gem-bolt-core" />
                      </g>
                    );
                  }
                  return (
                    <g key={`ray-${rIdx}`} style={{ color: ray.type === 'orb' ? '#facc15' : '#38bdf8' }}>
                      {ray.toIndices.map((ti) => {
                        const tx = ((ti % SIZE) + 0.5) * cell;
                        const ty = (Math.floor(ti / SIZE) + 0.5) * cell;
                        const d = `M${fx0.toFixed(1)},${fy0.toFixed(1)} L${tx.toFixed(1)},${ty.toFixed(1)}`;
                        return (
                          <g key={ti}>
                            <path className="gem-bolt-glow" d={d} />
                            <path className="gem-bolt-core" d={d} />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
              <div className="gem-pop-score" style={{ left: `${fx.cx}%`, top: `${fx.cy}%` }}>
                +{fx.points}
                {fx.chain > 1 ? ` ×${fx.chain}` : ''}
              </div>
            </div>
          )}
        </div>
        {started && !end && !stageClear && (
          <div key={level} className="gem-goal-intro" role="status">
            <GoalChip goal={goal} theme={themes.gems} />
            <span>{goalText(goal)}</span>
          </div>
        )}
        {!started && (
          <GameStart
            gameId="gems"
            player={player}
            recordKey={BOARD}
            hint={t('games.gems.hint')}
            onStart={() => setStarted(true)}
            theme={
              <GameThemePicker
                value={themes.gems}
                onChange={(gems) => updateGamesThemes({ gems })}
                options={GEM_THEMES.map((id) => ({ id, label: t(`games.gems.themes.${id}`), colors: GEM_THEME_SWATCHES[id] }))}
              />
            }
          />
        )}
        {stageClear && !end && started && (
          <Result
            won
            interim
            title={t('games.levelCleared', { n: stageClear.clearedLevel })}
            text={stageClear.bonus > 0 ? t('games.gems.bonusMoves', { n: stageClear.bonus }) : t('games.gems.goalDone')}
            stats={[
              { label: t('games.stats.score'), value: String(stageClear.score), highlight: true },
              ...(stageClear.bonus > 0 ? [{ label: t('games.stats.bonus'), value: `+${stageClear.bonus}` }] : []),
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
            ]}
            record={stageClear.record}
            nextLabel={t('games.nextLevelN', { n: stageClear.nextLevel })}
            onNext={() => {
              playSound('gameSelect');
              haptic('tap');
              setStageClear(null);
            }}
            onAgain={openSetup}
          />
        )}
        {end && started && (
          <Result
            won={false}
            title={t('games.gems.over')}
            text={t('games.gems.missedGoal', { goal: goalText(end.goal) })}
            stats={[
              { label: t('games.stats.level'), value: String(end.level) },
              { label: t('games.stats.score'), value: String(end.score), highlight: true },
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: String(best) }] : []),
            ]}
            record={end.record}
            onAgain={openSetup}
          />
        )}
      </div>
    </div>
  );
}
