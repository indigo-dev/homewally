import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import {
  GEM_MOVES_PER_LEVEL,
  SIZE,
  adjacent,
  collapse,
  findMatchRuns,
  findMatches,
  findMove,
  gemLevelTarget,
  kindsOf,
  newBoard,
  swapped,
  type Gem,
  type MatchRun,
} from './logic/gems';
import { GEM_THEMES, submitResult, updateGamesThemes, useGamesThemes, useRecords, type GemTheme } from './store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { Result } from './shared';

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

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

function GemShape({ kind, theme }: { kind: number; theme: GemTheme }) {
  const color = THEME_PALETTES[theme][kind];
  const shapes = theme === 'fruits' ? FRUIT_SHAPES : theme === 'space' ? SPACE_SHAPES : theme === 'pastel' ? PASTEL_SHAPES : JEWEL_SHAPES;
  return (
    <svg viewBox="0 0 40 40" className="gem-svg" style={{ color }} aria-hidden>
      <g fill={color}>{shapes[kind]}</g>
      {theme === 'jewels' && <g fill="rgba(255,255,255,0.28)">{JEWEL_HIGHLIGHTS[kind]}</g>}
      {theme === 'fruits' && kind !== 1 && <path d="M20 9c1-4 4-6 7-5-1 3-3 5-7 5Z" fill="#16a34a" />}
      {theme !== 'jewels' && <ellipse cx="15" cy="14" rx="4.2" ry="2.2" transform="rotate(-25 15 14)" fill="rgba(255,255,255,0.26)" />}
    </svg>
  );
}

interface ClearFx {
  id: number;
  runs: MatchRun[];
  cells: { idx: number; kind: number }[];
  points: number;
  chain: number;
  cx: number;
  cy: number;
}

/** Gem row: swap neighbours, three in a row vanish. Progressive levels with fast Level 1 highscore! */
export function Gems({ player }: { player: string }) {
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
  const [levelBanner, setLevelBanner] = useState<string | null>(null);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [end, setEnd] = useState<{ record: boolean } | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const swipe = useRef<{ i: number; x: number; y: number; done: boolean } | null>(null);
  /** a swipe already swapped – the click that follows it must not select */
  const swiped = useRef(false);
  const themes = useGamesThemes();
  const palette = THEME_PALETTES[themes.gems];
  const best = useRecords().gems?.[player];

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // after a quiet while: show a possible move
  useEffect(() => {
    if (end) return;
    const id = window.setTimeout(() => setHint(findMove(kindsOf(board))), 9000);
    return () => window.clearTimeout(id);
  }, [board, end]);

  const resolve = async (b: Gem[], movesLeft: number, total: number, curLevel: number) => {
    let current = b;
    let chain = 1;
    for (;;) {
      const kinds = kindsOf(current);
      const runs = findMatchRuns(kinds);
      if (!runs.length) break;
      const m = new Set<number>();
      for (const r of runs) {
        for (let pos = r.from; pos <= r.to; pos++) {
          m.add(r.axis === 'h' ? r.line * SIZE + pos : pos * SIZE + r.line);
        }
      }
      const pts = m.size * 10 * chain;
      let sumX = 0;
      let sumY = 0;
      const cells: { idx: number; kind: number }[] = [];
      for (const idx of m) {
        sumX += (idx % SIZE) + 0.5;
        sumY += Math.floor(idx / SIZE) + 0.5;
        cells.push({ idx, kind: kinds[idx] });
      }
      setCombo(chain);
      setDrops(new Map());
      setPopping(m);
      setFx({
        id: fxSeq.current++,
        runs,
        cells,
        points: pts,
        chain,
        cx: (sumX / m.size / SIZE) * 100,
        cy: (sumY / m.size / SIZE) * 100,
      });
      const pitch = Math.min(1.42, 1 + (chain - 1) * 0.09);
      if (chain > 1 || m.size >= 4) {
        playSound('gameCombo', { pitch });
        haptic('combo');
      } else {
        playSound('gameMatch', { pitch });
        haptic('match');
      }
      await sleep(270);
      if (!alive.current) return;
      total += pts;
      setScore(total);
      const next = collapse(current, m);
      current = next.board;
      setPopping(new Set());
      setFx(null);
      setDrops(next.drops);
      setBoard(current);
      const maxDrop = Math.max(0, ...next.drops.values());
      await sleep(maxDrop > 0 ? Math.min(480, 170 + maxDrop * 44) : 120);
      if (!alive.current) return;
      setDrops(new Map());
      chain++;
    }
    setCombo(0);
    // no move left on the board: a new board, points and moves stay
    if (!findMove(kindsOf(current))) {
      current = newBoard();
      setDrops(new Map(current.map((g) => [g.id, 3])));
      setBoard(current);
      await sleep(320);
      if (alive.current) setDrops(new Map());
    }
    const target = gemLevelTarget(curLevel);
    if (total >= target) {
      const bonus = movesLeft * 25;
      const nextTotal = total + bonus;
      const nextLevel = curLevel + 1;
      submitResult('gems', player, nextTotal, false);
      setScore(nextTotal);
      setLevel(nextLevel);
      setMoves(GEM_MOVES_PER_LEVEL);
      setLevelBanner(t('games.bricks.level', { n: nextLevel }));
      playSound('gameWin');
      haptic('combo');
      window.setTimeout(() => alive.current && setLevelBanner(null), 1300);
    } else if (movesLeft <= 0) {
      haptic('score');
      setEnd({ record: submitResult('gems', player, total, false) });
    }
    busy.current = false;
  };

  const trySwap = async (a: number, b: number) => {
    if (busy.current || end || !adjacent(a, b, SIZE)) return;
    busy.current = true;
    setSelected(null);
    setHint(null);
    setDrops(new Map());
    const sw = swapped(board, a, b);
    setBoard(sw);
    await sleep(260);
    if (!alive.current) return;
    if (!findMatches(kindsOf(sw)).size) {
      playSound('gameError');
      haptic('error');
      setShake(new Set([a, b]));
      setBoard(board);
      await sleep(260);
      if (alive.current) setShake(new Set());
      busy.current = false;
      return;
    }
    const left = moves - 1;
    setMoves(left);
    await resolve(sw, left, score, level);
  };

  const tap = (i: number) => {
    if (busy.current || end) return;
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

  const onDown = (i: number) => (e: RPointerEvent) => {
    swipe.current = { i, x: e.clientX, y: e.clientY, done: false };
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.done) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const cell = e.currentTarget.getBoundingClientRect().width / SIZE;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.35) return;
    s.done = true;
    swiped.current = true;
    const x = s.i % SIZE;
    const y = Math.floor(s.i / SIZE);
    const target =
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? x < SIZE - 1
            ? s.i + 1
            : -1
          : x > 0
            ? s.i - 1
            : -1
        : dy > 0
          ? y < SIZE - 1
            ? s.i + SIZE
            : -1
          : y > 0
            ? s.i - SIZE
            : -1;
    if (target >= 0) void trySwap(s.i, target);
  };

  const restart = () => {
    setBoard(newBoard());
    setLevel(1);
    setScore(0);
    setMoves(GEM_MOVES_PER_LEVEL);
    setLevelBanner(null);
    setEnd(null);
    setSelected(null);
    setDrops(new Map());
    setPopping(new Set());
    setShake(new Set());
    setFx(null);
  };

  const target = gemLevelTarget(level);

  return (
    <div className="game gems" data-board-theme={themes.gems}>
      <div className="game-bar">
        <span className="game-stat big">{t('games.gems.score', { n: score })}</span>
        <span className="game-stat muted">
          {t('games.bricks.level', { n: level })} · {t('games.gems.target', { n: target })}
        </span>
        <span className={`game-stat ${moves <= 4 ? 'warn' : ''}`}>{t('games.gems.moves', { n: moves })}</span>
        {combo > 1 && <span className="game-combo">×{combo}</span>}
        <select
          className="game-theme-select"
          aria-label={t('games.theme')}
          value={themes.gems}
          onChange={(e) => updateGamesThemes({ gems: e.target.value as GemTheme })}
        >
          {GEM_THEMES.map((id) => (
            <option key={id} value={id}>
              {t(`games.gems.themes.${id}`)}
            </option>
          ))}
        </select>
        <span className="game-spacer" />
        {best !== undefined && <span className="game-stat muted">{t('games.bestScore', { n: best })}</span>}
        <button className="btn" onClick={restart}>
          {t('games.newGame')}
        </button>
      </div>
      <div className="game-stage">
        <div
          className={`gems-board ${fx && fx.chain > 1 ? 'combo-flash' : ''}`}
          onPointerMove={onMove}
          onPointerUp={() => (swipe.current = null)}
          onPointerCancel={() => (swipe.current = null)}
          role="grid"
          aria-label={t('games.gems.name')}
        >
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
                } ${hint?.includes(i) ? 'hint' : ''}`}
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
                <GemShape kind={g.kind} theme={themes.gems} />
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
              </svg>
              <div className="gem-pop-score" style={{ left: `${fx.cx}%`, top: `${fx.cy}%` }}>
                +{fx.points}
                {fx.chain > 1 ? ` ×${fx.chain}` : ''}
              </div>
            </div>
          )}
          {levelBanner && (
            <div className="game-banner" aria-live="polite">
              <span>✨ {levelBanner}</span>
            </div>
          )}
        </div>
        {end && (
          <Result won title={t('games.gems.over')} text={t('games.gems.score', { n: score })} record={end.record} onAgain={restart} />
        )}
      </div>
      <p className="game-hint">{t('games.gems.hint')}</p>
    </div>
  );
}
