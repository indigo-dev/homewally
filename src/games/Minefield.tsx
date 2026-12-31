import { useRound, useGameClock } from './round';
import { useLiveScore } from './live';
import { RoundButton } from './RoundButton';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { OptionGroup } from '../components/OptionGroup';
import { t } from '../i18n';
import {
  LEVELS,
  emptyField,
  isLost,
  isWon,
  laySolvable,
  neighbours,
  open,
  openAround,
  waveFrom,
  type Field,
  type Level,
} from './logic/mines';
import { MINE_THEMES, clockTime, submitResult, updateGamesThemes, useGamesThemes, useRecords, type MineTheme } from './store';
import { GameStart, GameThemePicker, Result } from './shared';

import { useSize } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import { haptic } from '../lib/haptics';

const MINE_THEME_SWATCHES: Record<MineTheme, [string, string]> = {
  classic: ['#6366f1', '#cbd5e1'],
  meadow: ['#22c55e', '#a16207'],
  ocean: ['#0284c7', '#38bdf8'],
  volcano: ['#292524', '#f97316'],
};

const HOLD_MS = 420;
/** one step of the opening wave */
const WAVE_MS = 38;

/** Minefield: tap opens, long press (or right-click) toggles a flag. Record = best time per level. */
export function Minefield({ player, initialBoard }: { player: string; initialBoard?: string }) {
  const [startedGame, setStartedGame] = useState(false);
  const [mark, setMark] = useState(false);
  const [level, setLevel] = useState<Level>(() => LEVELS.find((l) => `mines:${l.id}` === initialBoard) ?? LEVELS[0]);
  const [fields, setFields] = useState<Field[]>(() => emptyField(level.w, level.h));
  const [started, setStarted] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [end, setEnd] = useState<{ won: boolean; seconds: number; record: boolean } | null>(null);
  const hold = useRef<{ timer: number; fired: boolean; firedAt: number } | null>(null);
  const records = useRecords();
  const themes = useGamesThemes();
  const [stageRef, stage] = useSize<HTMLDivElement>();

  /** when each field opens in the wave that opened it */
  const [delays, setDelays] = useState<Map<number, number>>(new Map());
  /** closed neighbours of a number whose flags do not add up yet */
  const [nudge, setNudge] = useState<{ ids: number[]; n: number } | null>(null);
  /** won or lost, but the wave is still running */
  const closing = useRef(false);

  const clearHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
  };

  useEffect(() => () => clearHold(), []);
  /** size of the running game (fixed at the first tap, so turning the device never breaks a game) */
  const [gameDims, setGameDims] = useState({ w: level.w, h: level.h });
  // on a portrait screen a wide field is turned upright: the same fields, but much larger to tap
  const portrait = stage.height > stage.width * 1.15;
  const want = portrait && level.w > level.h ? { w: level.h, h: level.w } : { w: level.w, h: level.h };
  // before the first tap all fields are alike (same count either way), so the field may follow the screen
  const dims = started === null ? want : gameDims;
  const key = `mines:${level.id}`;
  const best = records[key]?.[player];

  const reset = (l = level, keepStarted = true) => {
    clearHold();
    hold.current = null;
    playSound('gameSelect');
    haptic('tap');
    setMark(false);
    setLevel(l);
    setFields(emptyField(l.w, l.h));
    setDelays(new Map());
    setNudge(null);
    closing.current = false;
    setStarted(null);
    setEnd(null);
    setStartedGame(keepStarted);
  };

  // the clock runs while playing
  const paused = useRound(startedGame, !!end);
  const [zoom, setZoom] = useState(false);
  const { now: nowMs, sleep } = useGameClock(paused);
  useEffect(() => {
    if (paused) {
      clearHold();
      hold.current = null;
      return;
    }
    if (started === null || end) return;
    const id = window.setInterval(() => {
      if (!closing.current) setNow(nowMs());
    }, 250);
    return () => window.clearInterval(id);
  }, [paused, nowMs, started, end]);
  const seconds = started === null ? 0 : Math.max(0, Math.floor((now - started) / 1000));
  useLiveScore(startedGame ? key : null, end?.won ? end.seconds : seconds);

  const finish = (before: Field[], opened: Field[], from: number, w: number) => {
    const lost = isLost(opened);
    const next = lost ? opened.map((f) => (f.mine ? { ...f, open: true } : f)) : opened;
    const wave = waveFrom(before, next, w, from);
    const longest = Math.max(0, ...wave.values()) * WAVE_MS;
    setDelays((cur) => new Map([...cur, ...[...wave].map(([i, d]): [number, number] => [i, d * WAVE_MS])]));
    setNudge(null);
    if (lost) {
      haptic('error');
      playSound('gameBlast');
      setFields(next);
      closing.current = true;
      void sleep(longest + 500).then(() => setEnd({ won: false, seconds, record: false }));
    } else if (isWon(next)) {
      haptic('combo');
      const s = Math.max(1, Math.round((nowMs() - (started ?? nowMs())) / 1000));
      setFields(next.map((f) => (f.mine ? { ...f, flag: true } : f)));
      const record = submitResult(key, player, s, true);
      closing.current = true;
      void sleep(longest + 350).then(() => setEnd({ won: true, seconds: s, record }));
    } else {
      // a large area opens with a rising ripple instead of a single click
      playSound(wave.size > 6 ? 'gameLine' : 'gameSelect', { pitch: wave.size > 6 ? 0.8 : 1 });
      haptic(wave.size > 6 ? 'match' : 'tap');
      setFields(next);
    }
    setNow(nowMs());
  };

  const tap = (i: number) => {
    if (!startedGame || end || closing.current) return;
    const f = fields[i];
    if (f.open) {
      const next = openAround(fields, dims.w, dims.h, i);
      if (next) return finish(fields, next, i, dims.w);
      const ids = f.n ? neighbours(i, dims.w, dims.h).filter((j) => !fields[j].open && !fields[j].flag) : [];
      if (ids.length) setNudge((cur) => ({ ids, n: (cur?.n ?? 0) + 1 }));
      return;
    }
    if (f.flag) return;
    if (started === null) {
      // the first tap is always safe: the mines are laid now, and never so that luck decides
      const laid = laySolvable(dims.w, dims.h, level.mines, i);
      setGameDims(dims);
      setStarted(nowMs());
      return finish(laid, open(laid, dims.w, dims.h, i), i, dims.w);
    }
    finish(fields, open(fields, dims.w, dims.h, i), i, dims.w);
  };

  const toggleFlag = (i: number) => {
    if (!startedGame || end || closing.current || fields[i].open || started === null) return;
    playSound('gameWall');
    haptic('hit');
    setFields((cur) => cur.map((f, j) => (j === i ? { ...f, flag: !f.flag } : f)));
  };

  const flags = fields.filter((f) => f.flag).length;
  const levelIdx = LEVELS.findIndex((l) => l.id === level.id);
  const nextLevel = levelIdx >= 0 && levelIdx < LEVELS.length - 1 ? LEVELS[levelIdx + 1] : null;

  return (
    <div className={`game mines ${startedGame ? 'is-playing' : 'is-start'}`} data-board-theme={themes.mines}>
      {startedGame && (
        <div className="game-bar">
          <span className="game-stat">💣 {level.mines - flags}</span>
          <span className="game-stat">⏱ {clockTime(seconds)}</span>
          <span className="game-spacer" />
          {best !== undefined && <span className="game-stat muted">{t('games.bestTime', { time: clockTime(best) })}</span>}
          <button
            className={mark ? 'btn primary' : 'btn'}
            disabled={started === null || !!end}
            aria-pressed={mark}
            onClick={() => setMark(!mark)}
          >
            ⚑ {t('games.mark')}
          </button>
          <button className={zoom ? 'btn primary' : 'btn'} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
            {t(zoom ? 'games.fit' : 'games.zoom')}
          </button>
          <RoundButton />
        </div>
      )}
      <div className={`game-stage ${zoom && startedGame && !end ? 'board-zoom' : ''}`} ref={stageRef}>
        <div
          className="mines-grid"
          style={{ '--w': dims.w, '--h': dims.h } as CSSProperties}
          role="grid"
          aria-label={t('games.mines.name')}
          onContextMenu={(e) => e.preventDefault()}
        >
          {fields.map((f, i) => (
            <button
              key={i}
              style={{ '--wait': `${delays.get(i) ?? 0}ms` } as CSSProperties}
              className={`mines-cell ${nudge?.ids.includes(i) ? `look look-${nudge.n % 2}` : ''} ${f.open ? 'open' : ''} ${f.open && f.mine ? 'mine' : ''} ${f.flag ? 'flag' : ''} n${f.n}`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                clearHold();
                const h = { fired: false, firedAt: 0, timer: 0 };
                h.timer = window.setTimeout(() => {
                  h.fired = true;
                  h.firedAt = nowMs();
                  toggleFlag(i);
                }, HOLD_MS);
                hold.current = h;
              }}
              onPointerUp={clearHold}
              onPointerLeave={clearHold}
              onPointerCancel={() => {
                clearHold();
                hold.current = null;
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                // Ignore synthetic touch contextmenu fired immediately after our long-press handler
                if (hold.current?.fired && nowMs() - hold.current.firedAt < 500) return;
                toggleFlag(i);
              }}
              onClick={() => {
                if (hold.current?.fired) {
                  hold.current = null;
                  return;
                }
                hold.current = null;
                if (mark && !f.open) toggleFlag(i);
                else tap(i);
              }}
              aria-label={f.open ? (f.mine ? '💣' : String(f.n)) : f.flag ? '⚑' : t('games.cell', { n: i + 1 })}
            >
              {f.open ? (f.mine ? '💣' : f.n || '') : f.flag ? '⚑' : ''}
            </button>
          ))}
        </div>
        {!startedGame && (
          <GameStart
            gameId="mines"
            player={player}
            recordKey={key}
            hint={t('games.mines.hint')}
            onStart={() => setStartedGame(true)}
            theme={
              <GameThemePicker
                value={themes.mines}
                onChange={(mines) => updateGamesThemes({ mines })}
                options={MINE_THEMES.map((id) => ({ id, label: t(`games.mines.themes.${id}`), colors: MINE_THEME_SWATCHES[id] }))}
              />
            }
            settings={
              <div className="game-start-row">
                <span>{t('games.difficulty')}</span>
                <OptionGroup
                  label={t('games.difficulty')}
                  value={level.id}
                  onChange={(id) => {
                    const next = LEVELS.find((l) => l.id === id);
                    if (next) reset(next, false);
                  }}
                  options={LEVELS.map((l) => ({ value: l.id, label: t(`games.mines.${l.id}`) }))}
                />
              </div>
            }
          />
        )}
        {end && startedGame && (
          <Result
            won={end.won}
            title={end.won ? t('games.won') : t('games.lost')}
            text={end.won ? t('games.mines.time', { time: clockTime(end.seconds) }) : t('games.mines.boom')}
            stats={(() => {
              const totalSafe = dims.w * dims.h - level.mines;
              const openedSafe = fields.filter((f) => f.open && !f.mine).length;
              const diffLabel = t(`games.mines.${level.id}`);
              if (end.won) {
                return [
                  { label: t('games.stats.time'), value: clockTime(end.seconds), highlight: true },
                  { label: t('games.stats.difficulty'), value: diffLabel },
                  { label: t('games.stats.mines'), value: String(level.mines) },
                  ...(best !== undefined ? [{ label: t('games.stats.best'), value: clockTime(best) }] : []),
                ];
              }
              return [
                { label: t('games.stats.found'), value: `${openedSafe}/${totalSafe}` },
                { label: t('games.stats.time'), value: clockTime(end.seconds) },
                { label: t('games.stats.difficulty'), value: diffLabel },
                { label: t('games.stats.mines'), value: String(level.mines) },
              ];
            })()}
            record={end.record}
            nextLabel={end.won && nextLevel ? `${t('games.nextStage')}: ${t(`games.mines.${nextLevel.id}`)}` : undefined}
            onNext={end.won && nextLevel ? () => reset(nextLevel, true) : undefined}
            onAgain={() => reset(level, false)}
          />
        )}
      </div>
    </div>
  );
}
