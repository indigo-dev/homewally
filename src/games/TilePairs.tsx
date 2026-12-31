import { useRound, useGameClock } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useEffect, useMemo, useRef, useState } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import { useSize } from '../lib/hooks';
import { Sym } from '../components/Sym';
import { TILE_LEVELS, findPair, isFree, newDeal, reshuffle, shouldIgnoreTileClick, type TileLevel } from './logic/tiles';
import { TILE_THEMES, clockTime, submitResult, updateGamesThemes, useGamesThemes, useRecords, type TileTheme } from './store';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';
import { GameStart, GameThemePicker, Result } from './shared';

const TILE_THEME_SWATCHES: Record<TileTheme, [string, string]> = {
  classic: ['#fffdf8', '#c9c1ad'],
  night: ['#0f172a', '#38bdf8'],
  nature: ['#dcfce7', '#22c55e'],
  ocean: ['#dbeafe', '#3b82f6'],
};

/** the 18 pictures (from the bundled symbol sets, so they follow the chosen symbol style) */
const PICTURES = ['🍎', '🍐', '🍋', '🍇', '🍓', '🍊', '🥕', '🌽', '🍄', '🥦', '🥑', '🍉', '🍍', '🥝', '🫐', '🐱', '🐶', '🐻'];

const TALL = 1.25; // a tile is 25 % taller than wide

interface TileBurst {
  id: number;
  positions: [number, number];
}

/** Tile pairs: take away two equal free tiles. Record = best time per board size. */
export function TilePairs({ player, initialBoard }: { player: string; initialBoard?: string }) {
  const [startedGame, setStartedGame] = useState(false);
  const [level, setLevel] = useState<TileLevel>(() => TILE_LEVELS.find((l) => l.recordKey === initialBoard) ?? TILE_LEVELS[0]);
  const [tiles, setTiles] = useState<Map<number, number>>(() => newDeal(Math.random, level.layout, level.kinds));
  const [history, setHistory] = useState<[number, number, number][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [mismatch, setMismatch] = useState<Set<number>>(new Set());
  const [bursts, setBursts] = useState<TileBurst[]>([]);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [started, setStarted] = useState(0);
  const [now, setNow] = useState(0);
  const [end, setEnd] = useState<{ seconds: number; record: boolean } | null>(null);
  const [stageRef, size] = useSize<HTMLDivElement>();
  const suppressClickUntil = useRef(0);
  const burstSeq = useRef(1);
  const mismatchTimer = useRef<number | undefined>(undefined);
  const burstTimers = useRef<Set<number>>(new Set());
  const records = useRecords();
  const themes = useGamesThemes();
  const best = records[level.recordKey]?.[player];

  const paused = useRound(startedGame, !!end);
  const seconds = Math.max(0, Math.floor(((end ? started + end.seconds * 1000 : now) - started) / 1000));
  useLiveScore(startedGame ? level.recordKey : null, seconds);
  const [zoom, setZoom] = useState(false);
  const { now: nowMs } = useGameClock(paused);
  useEffect(() => {
    if (paused) {
      return;
    }
    if (!startedGame || end) return;
    const id = window.setInterval(() => setNow(nowMs()), 1000);
    return () => window.clearInterval(id);
  }, [paused, nowMs, startedGame, end]);

  useEffect(() => {
    const timers = burstTimers.current;
    return () => {
      window.clearTimeout(mismatchTimer.current);
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  const taken = useMemo(() => new Set(tiles.keys()), [tiles]);
  const free = useMemo(() => new Set([...taken].filter((i) => isFree(i, taken, level.layout))), [taken, level.layout]);
  const stuck = tiles.size > 0 && !findPair(tiles, level.layout);

  const flashMismatch = (indices: number[]) => {
    window.clearTimeout(mismatchTimer.current);
    setMismatch(new Set(indices));
    mismatchTimer.current = window.setTimeout(() => setMismatch(new Set()), 240);
  };

  const clearTimers = () => {
    window.clearTimeout(mismatchTimer.current);
    for (const id of burstTimers.current) window.clearTimeout(id);
    burstTimers.current.clear();
  };

  const restart = (nextLevel = level, keepStarted = true) => {
    clearTimers();
    playSound('gameSelect');
    haptic('tap');
    setLevel(nextLevel);
    setTiles(newDeal(Math.random, nextLevel.layout, nextLevel.kinds));
    setHistory([]);
    setSelected(null);
    setMismatch(new Set());
    setBursts([]);
    setHint(null);
    const ts = nowMs();
    setStarted(ts);
    setNow(ts);
    setEnd(null);
    setStartedGame(keepStarted);
  };

  const tap = (i: number) => {
    if (!startedGame || end) return;
    if (!free.has(i)) {
      playSound('gameError');
      haptic('error');
      flashMismatch([i]);
      return;
    }
    setHint(null);
    if (selected === null) {
      playSound('gameSelect');
      haptic('tap');
      setSelected(i);
      return;
    }
    if (selected === i) {
      playSound('gameSelect', { pitch: 0.85 });
      haptic('tap');
      setSelected(null);
      return;
    }
    if (tiles.get(selected) !== tiles.get(i)) {
      playSound('gameError');
      haptic('error');
      flashMismatch([selected, i]);
      setSelected(i);
      return;
    }
    const a = selected;
    const kind = tiles.get(i)!;
    const next = new Map(tiles);
    next.delete(a);
    next.delete(i);
    const id = burstSeq.current++;
    setBursts((cur) => [...cur, { id, positions: [a, i] }]);
    const timer = window.setTimeout(() => {
      burstTimers.current.delete(timer);
      setBursts((cur) => cur.filter((b) => b.id !== id));
    }, 280);
    burstTimers.current.add(timer);
    setTiles(next);
    setHistory((h) => [...h, [a, i, kind]]);
    setSelected(null);
    if (next.size === 0) {
      haptic('combo');
      const s = Math.max(1, Math.round((nowMs() - started) / 1000));
      setEnd({ seconds: s, record: submitResult(level.recordKey, player, s, true) });
    } else {
      playSound('gameMatch');
      haptic('match');
    }
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    playSound('gameSelect', { pitch: 0.9 });
    haptic('tap');
    setTiles((cur) => new Map(cur).set(last[0], last[2]).set(last[1], last[2]));
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
  };

  // the board as large as the stage allows
  const u = Math.max(zoom ? 23 : 8, Math.min(size.width / (level.cols + 1), size.height / (level.rows * TALL + 1.2)));
  const depth = u * 0.16;
  const levelIdx = TILE_LEVELS.findIndex((l) => l.id === level.id);
  const nextLevel = levelIdx >= 0 && levelIdx < TILE_LEVELS.length - 1 ? TILE_LEVELS[levelIdx + 1] : null;

  return (
    <div className={`game tiles ${startedGame ? 'is-playing' : 'is-start'}`} data-board-theme={themes.tiles}>
      {startedGame && (
        <div className="game-bar">
          <button
            className="btn"
            onClick={() => {
              playSound('gameSelect');
              haptic('tap');
              setHint(findPair(tiles, level.layout));
            }}
            disabled={!!end}
          >
            💡 {t('games.tiles.hint')}
          </button>
          <button className="btn" onClick={undo} disabled={!history.length || !!end}>
            ↶ {t('games.tiles.undo')}
          </button>
          <button
            className="btn"
            onClick={() => {
              playSound('gameSelect');
              haptic('tap');
              setTiles((cur) => reshuffle(cur, Math.random, level.layout));
              setSelected(null);
            }}
            disabled={!!end}
          >
            🔀 {t('games.tiles.shuffle')}
          </button>
          <span className="game-spacer" />
          <span className="game-stat">{t('games.tiles.left', { n: tiles.size })}</span>
          <span className="game-stat">⏱ {clockTime(seconds)}</span>
          {best !== undefined && <span className="game-stat muted">{t('games.bestTime', { time: clockTime(best) })}</span>}
          <button className={zoom ? 'btn primary' : 'btn'} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            {t(zoom ? 'games.fit' : 'games.zoom')}
          </button>
          <RoundButton />
        </div>
      )}
      <div className={`game-stage ${zoom && startedGame && !end ? 'board-zoom' : ''}`} ref={stageRef}>
        <div className="tiles-board" style={{ width: level.cols * u + depth * 3, height: level.rows * TALL * u + depth * 3 }}>
          {[...tiles].map(([i, kind]) => {
            const s = level.layout[i];
            const isFreeTile = free.has(i);
            return (
              <button
                key={i}
                className={`tile ${isFreeTile ? 'free' : 'blocked'} ${selected === i ? 'on' : ''} ${
                  mismatch.has(i) ? 'mismatch' : ''
                } ${hint?.includes(i) ? 'hint' : ''}`}
                style={{
                  left: s.x * u + s.z * depth,
                  top: s.y * TALL * u - s.z * depth + depth * 2,
                  width: 2 * u,
                  height: 2 * TALL * u,
                  zIndex: s.z * 100 + s.y * 4 + Math.round(s.x / 2),
                  fontSize: u * 1.25,
                }}
                onPointerDown={(e) => {
                  if (zoom || e.button !== 0) return;
                  e.stopPropagation();
                  suppressClickUntil.current = performance.now() + 500;
                  tap(i);
                }}
                onClick={(e) => {
                  if (!zoom && shouldIgnoreTileClick(e.detail, performance.now(), suppressClickUntil.current)) return;
                  tap(i);
                }}
                aria-label={PICTURES[kind]}
                aria-pressed={selected === i}
                aria-disabled={!isFreeTile}
              >
                <Sym emoji={PICTURES[kind]} />
              </button>
            );
          })}
          {bursts.flatMap((b) =>
            b.positions.map((pos) => {
              const s = level.layout[pos];
              return (
                <span
                  key={`${b.id}-${pos}`}
                  className="tile-burst"
                  aria-hidden
                  style={{
                    left: s.x * u + s.z * depth,
                    top: s.y * TALL * u - s.z * depth + depth * 2,
                    width: 2 * u,
                    height: 2 * TALL * u,
                    zIndex: s.z * 100 + s.y * 4 + 90,
                  }}
                />
              );
            }),
          )}
        </div>
        {stuck && !end && (
          <div className="game-banner">
            <span>{t('games.tiles.stuck')}</span>
            <button
              className="btn primary"
              onClick={() => {
                playSound('gameSelect');
                haptic('tap');
                setTiles((cur) => reshuffle(cur, Math.random, level.layout));
              }}
            >
              🔀 {t('games.tiles.shuffle')}
            </button>
          </div>
        )}
        {!startedGame && (
          <GameStart
            gameId="tiles"
            player={player}
            recordKey={level.recordKey}
            hint={t('games.tiles.rule')}
            onStart={() => {
              const ts = nowMs();
              setStarted(ts);
              setNow(ts);
              setStartedGame(true);
            }}
            theme={
              <GameThemePicker
                value={themes.tiles}
                onChange={(tiles) => updateGamesThemes({ tiles })}
                options={TILE_THEMES.map((id) => ({ id, label: t(`games.tiles.themes.${id}`), colors: TILE_THEME_SWATCHES[id] }))}
              />
            }
            settings={
              <div className="game-start-row">
                <span>{t('games.difficulty')}</span>
                <OptionGroup
                  label={t('games.difficulty')}
                  value={level.id}
                  onChange={(id) => {
                    const next = TILE_LEVELS.find((l) => l.id === id);
                    if (next) restart(next, false);
                  }}
                  options={TILE_LEVELS.map((l) => ({ value: l.id, label: t(`games.mines.${l.id}`) }))}
                />
              </div>
            }
          />
        )}
        {end && startedGame && (
          <Result
            won
            title={t('games.won')}
            text={t('games.tiles.time', { time: clockTime(end.seconds) })}
            stats={[
              { label: t('games.stats.time'), value: clockTime(end.seconds), highlight: true },
              { label: t('games.stats.difficulty'), value: t(`games.mines.${level.id}`) },
              { label: t('games.stats.tiles'), value: String(level.layout.length) },
              ...(best !== undefined ? [{ label: t('games.stats.best'), value: clockTime(best) }] : []),
            ]}
            record={end.record}
            nextLabel={nextLevel ? `${t('games.nextStage')}: ${t(`games.mines.${nextLevel.id}`)}` : undefined}
            onNext={nextLevel ? () => restart(nextLevel, true) : undefined}
            onAgain={() => restart(level, false)}
          />
        )}
      </div>
    </div>
  );
}
